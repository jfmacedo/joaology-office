import { randomUUID } from 'node:crypto';
import {
  canBecome,
  canEdit,
  canStart,
  INITIAL_TEAM,
  isFinished,
  isTask,
  isTaskDetails,
  type ChatLanguage,
  type ExecutionState,
  type NewTask,
  type PlanAcceptance,
  type AgentMessage,
  type PlanPart,
  type Task,
  type TaskChange,
  type TaskDetails,
  type TaskEvent,
  type TaskExecution,
  type TaskProblem,
  type TaskState,
} from '@office/shared';
import { canBeOrdered } from '../missions/dependencies.ts';
import { needsOf, type PlanContent } from '../missions/planning.ts';
import type { Autonomy } from '../missions/rules.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { messagePlace, resultPlace, taskPlace } from '../storage/migrations.ts';
import { createPlans } from './plans.ts';

/** Few enough to read. Finished ones don't count. */
const MOST_OPEN = 200;
/** Finished tasks that are listed. Older ones stay stored. */
const MOST_FINISHED = 500;
const FINISHED = "('completed', 'failed', 'cancelled')";
/** With what became of the latest plan, and what it needs. */
const TASKS = `SELECT tasks.*, (SELECT status FROM task_plans
    WHERE task_id = tasks.id AND status <> 'replaced'
    ORDER BY rowid DESC LIMIT 1) AS plan,
  (SELECT json_group_array(depends_on_id) FROM task_dependencies
    WHERE task_id = tasks.id) AS needs,
  (SELECT meeting_id FROM meeting_tasks
    WHERE task_id = tasks.id) AS meeting FROM tasks`;
/** Something that this task needs is not completed. */
const NEEDS_MORE = `EXISTS (SELECT 1 FROM task_dependencies
  JOIN tasks AS needed ON needed.id = depends_on_id
  WHERE task_id = tasks.id AND needed.status <> 'completed')`;
/** These go on without the CEO. */
const GOES_ON: readonly unknown[] = ['queued', 'running', 'waiting_dependency'];

type Row = Record<string, unknown>;

/** What an attempt left behind. */
export interface Outcome {
  problem?: TaskProblem | undefined;
  result?: string | undefined;
  model?: string | undefined;
  simulated?: boolean | undefined;
}

/** What a restart did with a task that was not finished. */
export interface Recovered {
  task: Task;
  event: 'task-recovered' | 'task-interrupted' | 'task-held';
}

export interface Attempt {
  executionId: string;
  task: Task;
}

/** A task that has changed because of another one. */
export interface Touched {
  task: Task;
  event: TaskEvent | undefined;
}

/** A memory that has gone into a text, by itself or with another text. */
export interface UsedMemory {
  id: string;
  version: number;
}

/** What a completed part offers to those that need it. */
export interface Contribution {
  task: Task;
  executionId: string;
  /** Who wrote it, also if the part belongs to somebody else now. */
  agentId: string;
  result: string;
  memories: readonly UsedMemory[];
}

/** What an attempt is given. It is saved together with its start. */
export interface Given {
  memories: readonly UsedMemory[];
  messages: readonly {
    executionId: string;
    text: string;
    shortened: boolean;
  }[];
}

interface TaskStoreOptions {
  now: () => number;
  onProblem: (problem: string) => void;
}

/**
 * The tasks and every attempt to carry them out. All changes of state are
 * made here, each in one transaction, so a crash leaves the state before or
 * after it and nothing in between.
 */
export function createTaskStore(
  { database, cipher }: Storage,
  { now, onProblem }: TaskStoreOptions,
) {
  const plans = createPlans({ database, cipher });
  const select = {
    one: database.prepare(`${TASKS} WHERE id = ?`),
    parts: database.prepare(
      `${TASKS} WHERE parent_id = ? ORDER BY plan_position`,
    ),
    partStates: database.prepare(
      'SELECT status FROM tasks WHERE parent_id = ?',
    ),
    mission: database.prepare(
      `${TASKS} WHERE id = :id OR mission_id = :id ORDER BY depth, rowid`,
    ),
    /** Everything below a task, from the top. */
    below: database.prepare(
      `WITH RECURSIVE below (id, status, level) AS (
         SELECT id, status, 1 FROM tasks WHERE parent_id = ?
         UNION
         SELECT tasks.id, tasks.status, level + 1
         FROM tasks JOIN below ON tasks.parent_id = below.id)
       SELECT id, status FROM below ORDER BY level`,
    ),
    open: database.prepare(
      `${TASKS} WHERE status NOT IN ${FINISHED}
       ORDER BY created_at, rowid`,
    ),
    finished: database.prepare(
      `${TASKS} WHERE status IN ${FINISHED}
       ORDER BY updated_at DESC, rowid DESC LIMIT ${String(MOST_FINISHED)}`,
    ),
    openCount: database.prepare(
      `SELECT count(*) AS count FROM tasks WHERE status NOT IN ${FINISHED}`,
    ),
    /** The important ones first, and then first come, first served. */
    queued: database.prepare(
      `${TASKS} WHERE status = 'queued' AND NOT ${NEEDS_MORE}
       ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2
         END, queued_at, rowid`,
    ),
    queuedOf: database.prepare(
      `SELECT 1 FROM tasks WHERE status = 'queued' AND assigned_agent_id = ?
       LIMIT 1`,
    ),
    byStatus: database.prepare('SELECT id FROM tasks WHERE status = ?'),
    executions: database.prepare(
      `SELECT * FROM task_executions WHERE task_id = ?
       ORDER BY attempt DESC LIMIT 20`,
    ),
    needStates: database.prepare(
      `SELECT status FROM tasks JOIN task_dependencies
         ON depends_on_id = tasks.id WHERE task_id = ?`,
    ),
    /** Parts of a plan that wait for others, or have done so. */
    dependents: database.prepare(
      `SELECT id, status FROM tasks WHERE plan_id = ?
         AND (status = 'waiting_dependency'
           OR (status = 'waiting_input' AND problem = 'dependency'))
         AND EXISTS (SELECT 1 FROM task_dependencies WHERE task_id = tasks.id)
       ORDER BY plan_position`,
    ),
    blocked: database.prepare(
      `SELECT id FROM tasks
       WHERE status = 'waiting_input' AND problem = 'dependency'`,
    ),
    isLinked: database.prepare(
      `SELECT 1 FROM task_dependencies
       WHERE task_id = :id OR depends_on_id = :id LIMIT 1`,
    ),
    /** The completed attempts that a task builds on. */
    contributions: database.prepare(
      `SELECT task_executions.id, task_executions.task_id, agent_id, result
       FROM task_dependencies
         JOIN tasks ON tasks.id = depends_on_id
         JOIN task_executions ON task_executions.task_id = tasks.id
       WHERE task_dependencies.task_id = ?
         AND task_executions.status = 'completed'
       ORDER BY plan_position`,
    ),
    usedMemories: database.prepare(
      `SELECT memory_id AS id, version FROM execution_memories
       WHERE execution_id = ?`,
    ),
    meetingMemories: database.prepare(
      `SELECT memory_id AS id, max(version) AS version FROM meeting_tasks
         JOIN meeting_executions USING (meeting_id)
         JOIN meeting_memories ON execution_id = meeting_executions.id
       WHERE meeting_tasks.task_id = ? AND status = 'completed'
       GROUP BY memory_id`,
    ),
    messages: database.prepare(
      `SELECT agent_messages.*, sender.task_id, sender.agent_id, sender.model,
         sender.simulated
       FROM agent_messages
         JOIN task_executions AS sender ON sender.id = from_execution_id
       WHERE to_execution_id = (SELECT id FROM task_executions
         WHERE task_id = ? ORDER BY attempt DESC LIMIT 1)
       ORDER BY agent_messages.rowid`,
    ),
    lastAttempts: database.prepare(
      `SELECT status, repeatable FROM task_executions WHERE task_id = ?
       ORDER BY attempt DESC LIMIT 2`,
    ),
  };
  const addTask = database.prepare(
    `INSERT INTO tasks (id, created_by, assigned_agent_id, title, description,
       language, priority, status, due_at, queued_at, coordinate, parent_id,
       mission_id, depth, plan_id, plan_position, version, created_at,
       updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  );
  const addNeed = database.prepare(
    'INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?, ?)',
  );
  const addUsedMemory = database.prepare(
    `INSERT INTO execution_memories (execution_id, memory_id, version)
     VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
  );
  const addMessage = database.prepare(
    `INSERT INTO agent_messages (id, from_execution_id, to_execution_id, kind,
       content, shortened, created_at)
     VALUES (?, ?, ?, 'result', ?, ?, ?)`,
  );
  const updateContent = database.prepare(
    `UPDATE tasks SET assigned_agent_id = ?, title = ?, description = ?,
       priority = ?, due_at = ?, coordinate = ?, version = version + 1,
       updated_at = ?
     WHERE id = ?`,
  );
  const updateState = database.prepare(
    `UPDATE tasks SET status = ?, problem = ?,
       queued_at = coalesce(?, queued_at), version = version + 1,
       updated_at = ?, ended_at = ?
     WHERE id = ? AND status = ?`,
  );
  const addExecution = database.prepare(
    `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
       repeatable, started_at)
     SELECT ?, id, assigned_agent_id,
       (SELECT coalesce(max(attempt), 0) + 1 FROM task_executions
        WHERE task_id = tasks.id),
       'running', ?, ?
     FROM tasks WHERE id = ?`,
  );
  const endExecution = database.prepare(
    `UPDATE task_executions SET status = ?, ended_at = ?, problem = ?,
       result = ?, model = ?, simulated = ?
     WHERE id = ? AND status = 'running'`,
  );
  const findRunning = database.prepare(
    `SELECT id FROM task_executions WHERE task_id = ? AND status = 'running'`,
  );

  function read(row: Row): Task {
    const id = String(row.id);
    const needs = JSON.parse(String(row.needs)) as string[];
    const task: unknown = {
      id,
      title: cipher.open(taskPlace(id, 'title'), row.title),
      description: cipher.open(taskPlace(id, 'description'), row.description),
      assigneeId: row.assigned_agent_id,
      priority: row.priority,
      dueAt: row.due_at,
      state: row.status,
      version: row.version,
      ...(row.problem !== null && { problem: row.problem }),
      ...(row.coordinate === 1 && { coordinate: true }),
      ...(row.plan !== null && { plan: row.plan }),
      ...(row.parent_id !== null && {
        part: {
          parentId: row.parent_id,
          missionId: row.mission_id,
          depth: row.depth,
          ...(needs.length > 0 && { needs }),
        },
      }),
      ...(row.meeting !== null && { meetingId: row.meeting }),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    if (!isTask(task)) throw new Error('Stored task data is invalid');
    return task;
  }

  let reported = false;
  /** One damaged task must not hide all the others. */
  function readAll(rows: readonly Row[]): Task[] {
    const tasks = rows.flatMap((row) => {
      try {
        return [read(row)];
      } catch {
        return [];
      }
    });
    if (tasks.length < rows.length && !reported) {
      reported = true;
      onProblem(
        `${String(rows.length - tasks.length)} stored tasks can't be read and are not shown`,
      );
    }
    return tasks;
  }

  const find = (id: string) => {
    const row = select.one.get(id);
    return row && read(row);
  };

  /** Tasks that have followed others, for `takeTouched`. */
  const touched = new Map<string, TaskEvent | undefined>();
  /** During the emergency pause, nothing waits for anything else. */
  let following = true;

  /**
   * A divided task waits for its parts while one of them goes on, and
   * otherwise for the CEO. Part of the same transaction as the part.
   */
  function follow(id: string): void {
    const status = select.one.get(id)?.status;
    if (status !== 'waiting_dependency' && status !== 'waiting_input') return;
    const states = select.partStates.all(id).map((row) => row.status);
    const ended = states.every((state) => isFinished(state as TaskState));
    if (states.some((state) => GOES_ON.includes(state))) {
      if (status === 'waiting_dependency') return;
      move(id, status, 'waiting_dependency');
    } else if (status === 'waiting_dependency') {
      move(id, status, 'waiting_input');
    } else if (ended) {
      // It waited already, but now for another reason.
      updateState.run(status, null, null, now(), null, id, status);
    } else return;
    touched.set(id, ended ? 'task-parts-ended' : undefined);
  }

  /** Where a task stands because of what it needs. */
  function readiness(id: string): 'queued' | 'waiting_dependency' | undefined {
    const states = select.needStates.all(id).map((row) => row.status);
    const open = states.filter((state) => state !== 'completed');
    if (open.length === 0) return 'queued';
    return open.every((state) => GOES_ON.includes(state))
      ? 'waiting_dependency'
      : undefined;
  }

  /**
   * Lets the parts of a plan follow the ones that they need: into the queue
   * when everything is completed, and to the CEO when something has stopped.
   * If that goes on, they wait for it again. Nothing else starts them, and
   * whatever the pause has stopped stays with the CEO.
   */
  function settle(planId: string): void {
    // One can depend on another, so until nothing changes any more.
    for (let changed = true; changed;) {
      changed = false;
      for (const row of select.dependents.all(planId)) {
        const id = String(row.id);
        const from = row.status as TaskState;
        const to = readiness(id) ?? 'waiting_input';
        if (to === from) continue;
        if (to === 'waiting_input') setState(id, from, to, 'dependency');
        else setState(id, from, to, undefined, now());
        touched.set(
          id,
          to === 'queued'
            ? 'task-ready'
            : to === 'waiting_input'
              ? 'task-blocked'
              : undefined,
        );
        changed = true;
      }
    }
  }

  /** Whatever waits for this task goes on or stops with it. */
  function tellOthers(id: string): void {
    const row = select.one.get(id);
    if (typeof row?.plan_id === 'string') settle(row.plan_id);
    if (typeof row?.parent_id === 'string') follow(row.parent_id);
  }

  /** Only for a change of state that is allowed. */
  function setState(
    id: string,
    from: TaskState,
    to: TaskState,
    problem?: TaskProblem,
    queuedAt?: number,
  ): void {
    if (!canBecome(from, to)) throw new Error(`No way from ${from} to ${to}`);
    const at = now();
    const { changes } = updateState.run(
      to,
      problem ?? null,
      queuedAt ?? null,
      at,
      isFinished(to) ? at : null,
      id,
      from,
    );
    if (Number(changes) !== 1) throw new Error('The task has changed');
  }

  /** The same, with everything that follows from it. */
  function move(...change: Parameters<typeof setState>): void {
    setState(...change);
    if (following) tellOthers(change[0]);
  }

  function end(
    executionId: string,
    state: ExecutionState,
    { problem, result, model, simulated }: Outcome,
  ): boolean {
    const { changes } = endExecution.run(
      state,
      now(),
      problem ?? null,
      result ? cipher.seal(resultPlace(executionId), result) : null,
      model ?? null,
      simulated === undefined ? null : Number(simulated),
      executionId,
    );
    return Number(changes) === 1;
  }

  /** Ends whatever runs for this task, however it came to that. */
  function endRunning(id: string, state: ExecutionState, problem: TaskProblem) {
    const running = findRunning.get(id);
    if (running) end(String(running.id), state, { problem });
  }

  const idsOf = (state: TaskState) =>
    select.byStatus.all(state).map(({ id }) => String(id));

  /** Several changes as one, so that nothing follows a half of them. */
  function together<Result>(work: () => Result): Result {
    following = false;
    try {
      return work();
    } finally {
      following = true;
    }
  }

  function holdAll(): string[] {
    const held: string[] = [];
    together(() => {
      // The last ones too, or they would go on by themselves afterwards.
      for (const from of ['running', 'queued', 'waiting_dependency'] as const) {
        for (const id of idsOf(from)) {
          if (from === 'running') endRunning(id, 'cancelled', 'paused');
          move(id, from, 'waiting_input', 'paused');
          held.push(id);
        }
      }
      // Otherwise they would go on when what they need is started again.
      for (const { id } of select.blocked.all()) {
        const at = now();
        const state = 'waiting_input';
        updateState.run(state, 'paused', null, at, null, String(id), state);
        held.push(String(id));
      }
    });
    return held;
  }

  /** Read again, because a change can only be shown once it is saved. */
  const readIds = (ids: readonly string[]) =>
    readAll(
      ids.map((id) => select.one.get(id)).filter((row) => row !== undefined),
    );

  type AddOptions = Pick<
    NewTask,
    | 'id'
    | 'title'
    | 'description'
    | 'assigneeId'
    | 'priority'
    | 'dueAt'
    | 'language'
    | 'start'
    | 'coordinate'
  > & {
    createdBy: string;
    from?: {
      parent: Task;
      planId: string;
      position: number;
      /** Other parts have to be completed first. */
      waits: boolean;
    };
  };
  function insert({ id, from, ...task }: AddOptions): Task {
    const at = now();
    const parent = from?.parent;
    addTask.run(
      id,
      task.createdBy,
      task.assigneeId,
      cipher.seal(taskPlace(id, 'title'), task.title),
      cipher.seal(taskPlace(id, 'description'), task.description),
      task.language,
      task.priority,
      from?.waits ? 'waiting_dependency' : task.start ? 'queued' : 'draft',
      task.dueAt,
      task.start ? at : null,
      Number(task.coordinate === true),
      parent?.id ?? null,
      parent ? missionOf(parent) : null,
      parent ? (parent.part?.depth ?? 0) + 1 : 0,
      from?.planId ?? null,
      from?.position ?? null,
      at,
      at,
    );
    const added = find(id);
    if (!added) throw new Error('The task was not saved');
    return added;
  }

  /** The state stays, but pages must notice the change. */
  function touch({ id, state, problem }: Task): void {
    updateState.run(state, problem ?? null, null, now(), null, id, state);
  }

  /** A damaged text can't be shown or used. The task stays usable. */
  function planOf<Found>(look: () => Found, what = 'plan'): Found | undefined {
    try {
      return look();
    } catch {
      onProblem(`A stored ${what} can't be read and is not shown`);
      return undefined;
    }
  }

  const missionOf = ({ id, part }: Pick<Task, 'id' | 'part'>) =>
    part?.missionId ?? id;

  return {
    find,

    /** The task with which it began, and every part on every level. */
    mission: (task: Task): Task[] =>
      readAll(select.mission.all({ id: missionOf(task) })),

    /**
     * Memories behind the words of a task that was made in a meeting, or of a
     * part of it.
     */
    meetingMemories: (task: Task): UsedMemory[] =>
      select.meetingMemories.all(missionOf(task)).map((row) => ({
        id: String(row.id),
        version: Number(row.version),
      })),

    /** Tasks that have followed another one since the last call. */
    takeTouched(): Touched[] {
      const all = [...touched];
      touched.clear();
      return all.flatMap(([id, event]) =>
        readIds([id]).map((task) => ({ task, event })),
      );
    },

    list: (): Task[] => [
      ...readAll(select.open.all()),
      ...readAll(select.finished.all()),
    ],

    details(id: string): TaskDetails | undefined {
      const task = find(id);
      if (!task) return undefined;
      const executions = select.executions.all(id).map((row) => ({
        attempt: row.attempt,
        agentId: row.agent_id,
        state: row.status,
        startedAt: row.started_at,
        ...(row.ended_at !== null && { endedAt: row.ended_at }),
        ...(row.problem !== null && { problem: row.problem }),
        ...(row.result !== null && {
          result: cipher.open(resultPlace(String(row.id)), row.result),
        }),
        ...(row.model !== null && { model: row.model }),
        ...(row.simulated !== null && { simulated: row.simulated === 1 }),
      }));
      const plan = planOf(() => plans.latest(id));
      const parts = readAll(select.parts.all(id));
      const messages = select.messages.all(id).flatMap((row) => {
        const place = messagePlace(String(row.id));
        const text = planOf(() => cipher.open(place, row.content), 'message');
        if (text === undefined) return [];
        return [
          {
            fromTaskId: row.task_id,
            fromAgentId: row.agent_id,
            text,
            ...(row.shortened === 1 && { shortened: true }),
            ...(row.model !== null && { model: row.model }),
            ...(row.simulated !== null && { simulated: row.simulated === 1 }),
            at: row.created_at,
          } as AgentMessage,
        ];
      });
      const details = {
        task,
        executions: executions as TaskExecution[],
        ...(plan && { plan }),
        ...(parts.length > 0 && { parts }),
        ...(messages.length > 0 && { messages }),
      };
      if (!isTaskDetails(details)) {
        throw new Error('Stored task data is invalid');
      }
      return details;
    },

    /**
     * The same task again adds nothing, so a repeated request is harmless.
     * With another content it is refused, because the first one counts.
     */
    add(
      task: NewTask,
    ): { task: Task; added: boolean } | 'outdated' | 'too_many_tasks' {
      const { id, title, description } = task;
      return inTransaction(database, () => {
        const known = find(id);
        if (known) {
          const isSame =
            known.title === title &&
            known.description === description &&
            known.assigneeId === task.assigneeId &&
            known.priority === task.priority &&
            known.dueAt === task.dueAt &&
            (known.coordinate ?? false) === (task.coordinate ?? false);
          return isSame ? { task: known, added: false } : 'outdated';
        }
        if (Number(select.openCount.get()?.count) >= MOST_OPEN) {
          return 'too_many_tasks';
        }
        const added = insert({ ...task, createdBy: INITIAL_TEAM.ceo.id });
        return { task: added, added: true };
      });
    },

    /**
     * Tasks that the CEO has chosen from the words of an employee, all or none.
     * `record` belongs to the same transaction and says where they come from.
     */
    addAll(
      tasks: readonly NewTask[],
      createdBy: string,
      record: () => void,
    ): Task[] | 'too_many_tasks' {
      const ids = inTransaction(database, () => {
        const open = Number(select.openCount.get()?.count);
        if (open + tasks.length > MOST_OPEN) return 'too_many_tasks';
        for (const task of tasks) insert({ ...task, createdBy });
        record();
        return tasks.map(({ id }) => id);
      });
      return typeof ids === 'string' ? ids : readIds(ids);
    },

    change(
      id: string,
      { version, ...changes }: TaskChange,
    ): Task | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (before.version !== version || !canEdit(before)) {
          return 'outdated';
        }
        const after = { ...before, ...changes };
        const { assigneeId, title, description, priority, dueAt } = after;
        const coordinate = after.coordinate === true;
        // A plan belongs to exactly what the employee was asked.
        if (
          title !== before.title ||
          description !== before.description ||
          assigneeId !== before.assigneeId ||
          coordinate !== (before.coordinate ?? false)
        ) {
          plans.replaceOpen(id);
        }
        updateContent.run(
          assigneeId,
          cipher.seal(taskPlace(id, 'title'), title),
          cipher.seal(taskPlace(id, 'description'), description),
          priority,
          dueAt,
          Number(coordinate),
          now(),
          id,
        );
        return find(id) ?? 'not_found';
      });
    },

    /**
     * Puts it in the queue, for the first time or again. Needs the version
     * that the CEO has seen, so two windows can't start it twice. If something
     * that it needs still goes on, it waits for that instead, and if that has
     * stopped, it isn't started at all.
     */
    enqueue(
      id: string,
      version: number,
    ): Task | 'not_found' | 'outdated' | 'dependency_open' {
      return inTransaction(database, () => {
        const task = find(id);
        if (!task) return 'not_found';
        if (task.version !== version || !canStart(task)) {
          return 'outdated';
        }
        const to = readiness(id);
        if (!to) return 'dependency_open';
        plans.replaceOpen(id);
        move(id, task.state, to, undefined, now());
        return find(id) ?? 'not_found';
      });
    },

    /** With everything below it. The task itself comes first. */
    cancel(id: string): Task[] | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const task = find(id);
        if (!task) return 'not_found';
        if (!canBecome(task.state, 'cancelled')) return 'outdated';
        const all = [{ id, status: task.state }, ...select.below.all(id)].map(
          (row) => ({ id: String(row.id), state: row.status as TaskState }),
        );
        const open = all.filter(({ state }) => !isFinished(state));
        together(() => {
          for (const one of open) {
            endRunning(one.id, 'cancelled', 'cancelled');
            setState(one.id, one.state, 'cancelled', 'cancelled');
          }
        });
        tellOthers(id);
        return readIds(open.map((one) => one.id));
      });
    },

    /** The next one for somebody who is free. */
    next(busy: ReadonlySet<string>): Task | undefined {
      const rows = select.queued
        .all()
        .filter((row) => !busy.has(String(row.assigned_agent_id)));
      for (const row of rows) {
        const [task] = readAll([row]);
        if (task) return task;
      }
      return undefined;
    },

    languageOf: (id: string) =>
      select.one.get(id)?.language as ChatLanguage | undefined,

    hasQueued: (agentId: string) => select.queuedOf.get(agentId) !== undefined,

    /**
     * Takes a task out of the queue and starts an attempt. Only one caller
     * can, because the state and the attempt change together. `repeatable`
     * must be false for work that can have an effect outside the office. What
     * the employee was given is saved with it.
     */
    begin(
      id: string,
      repeatable: boolean,
      { memories, messages }: Given = { memories: [], messages: [] },
    ): Attempt | undefined {
      return inTransaction(database, () => {
        if (find(id)?.state !== 'queued') return undefined;
        if (readiness(id) !== 'queued') return undefined;
        const executionId = randomUUID();
        addExecution.run(executionId, Number(repeatable), now(), id);
        for (const memory of memories) {
          addUsedMemory.run(executionId, memory.id, memory.version);
        }
        for (const { executionId: from, text, shortened } of messages) {
          const messageId = randomUUID();
          const content = cipher.seal(messagePlace(messageId), text);
          const isShort = Number(shortened);
          addMessage.run(messageId, from, executionId, content, isShort, now());
        }
        move(id, 'queued', 'running');
        const task = find(id);
        return task && { executionId, task };
      });
    },

    /** Whether other parts need this one, or it needs them. */
    isLinked: (id: string) => select.isLinked.get({ id }) !== undefined,

    /** The results that this task needs. Throws if one can't be read. */
    contributionsTo: (id: string): Contribution[] =>
      select.contributions.all(id).map((row) => {
        const executionId = String(row.id);
        const task = find(String(row.task_id));
        if (!task) throw new Error('A needed task is missing');
        return {
          task,
          executionId,
          agentId: String(row.agent_id),
          result: cipher.open(resultPlace(executionId), row.result),
          memories: select.usedMemories.all(executionId).map((one) => ({
            id: String(one.id),
            version: Number(one.version),
          })),
        };
      }),

    /** It can't start, and the CEO has to decide. */
    block(id: string, problem: TaskProblem): Task | undefined {
      return inTransaction(database, () => {
        if (select.one.get(id)?.status !== 'queued') return undefined;
        move(id, 'queued', 'waiting_input', problem);
        return find(id);
      });
    },

    /** Undefined if this attempt had already ended, which then counts. */
    finish(
      { executionId, task: { id } }: Attempt,
      state: 'completed' | 'failed',
      outcome: Outcome,
    ): Task | undefined {
      return inTransaction(database, () => {
        if (!end(executionId, state, outcome)) return undefined;
        move(id, 'running', state, outcome.problem);
        return find(id);
      });
    },

    /**
     * Keeps a plan that was checked. It starts nothing: the task waits for the
     * CEO. Undefined if the attempt had already ended.
     */
    finishPlan(
      { executionId, task: { id } }: Attempt,
      content: PlanContent,
      autonomy: Autonomy,
      outcome: Outcome & { result: string },
    ): Task | undefined {
      return inTransaction(database, () => {
        if (!end(executionId, 'completed', outcome)) return undefined;
        plans.add({ taskId: id, executionId }, content, autonomy, now());
        move(id, 'running', 'waiting_input');
        return find(id);
      });
    },

    /**
     * Makes tasks of the parts that the CEO has chosen, all or none. Exactly
     * the same again changes nothing, so a repeated request is harmless.
     * `isAllowed` decides with the permissions and limits of this moment.
     */
    acceptPlan(
      id: string,
      { planId, parts: positions }: PlanAcceptance,
      isAllowed: (task: Task, parts: readonly PlanPart[]) => boolean,
    ):
      | { task: Task; parts: Task[]; added: boolean }
      | 'not_found'
      | 'outdated'
      | 'not_available'
      | 'too_many_tasks' {
      return inTransaction(database, () => {
        const task = find(id);
        const plan = task && planOf(() => plans.find(planId, id));
        if (!task || !plan) return 'not_found';
        const chosen = plan.parts.filter(({ position }) =>
          positions.includes(position),
        );
        if (chosen.length !== positions.length) return 'outdated';
        // Nothing may wait for a part that was left out, or in a circle.
        const needs = needsOf(chosen);
        if (!canBeOrdered(needs)) return 'not_available';
        if (plan.state === 'accepted') {
          const rows = select.parts.all(id);
          const isSame =
            rows.length === chosen.length &&
            rows.every((row) => positions.includes(Number(row.plan_position)));
          return isSame ? { task, parts: [], added: false } : 'outdated';
        }
        if (plan.state !== 'proposed' || task.state !== 'waiting_input') {
          return 'outdated';
        }
        if (!isAllowed(task, chosen)) return 'not_available';
        const open = Number(select.openCount.get()?.count);
        if (open + chosen.length > MOST_OPEN) return 'too_many_tasks';
        const { priority, dueAt } = task;
        const language = select.one.get(id)?.language as ChatLanguage;
        const ids = new Map(chosen.map((one) => [one.position, randomUUID()]));
        for (const { position, assigneeId, title, description } of chosen) {
          insert({
            assigneeId,
            title,
            description,
            id: ids.get(position) ?? randomUUID(),
            priority,
            dueAt,
            language,
            start: true,
            createdBy: task.assigneeId,
            from: {
              parent: task,
              planId,
              position,
              waits: (needs.get(position) ?? []).length > 0,
            },
          });
        }
        for (const [position, needed] of needs) {
          for (const one of needed) {
            addNeed.run(ids.get(position) ?? null, ids.get(one) ?? null);
          }
        }
        const parts = readIds([...ids.values()]);
        plans.decide(planId, 'accepted', INITIAL_TEAM.ceo.id, now());
        move(id, 'waiting_input', 'waiting_dependency');
        return { task: find(id) ?? task, parts, added: true };
      });
    },

    /** Nothing comes of it. The task can be changed and planned again. */
    rejectPlan(
      id: string,
      planId: string,
    ): { task: Task; changed: boolean } | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const task = find(id);
        const plan = task && planOf(() => plans.find(planId, id));
        if (!task || !plan) return 'not_found';
        if (plan.state === 'rejected') return { task, changed: false };
        if (plan.state !== 'proposed' && plan.state !== 'incomplete') {
          return 'outdated';
        }
        plans.decide(planId, 'rejected', INITIAL_TEAM.ceo.id, now());
        touch(task);
        return { task: find(id) ?? task, changed: true };
      });
    },

    /** For the emergency pause. Only the CEO starts them again. */
    hold: (): Task[] => readIds(inTransaction(database, holdAll)),

    /**
     * Puts right what the end of the backend has left. An attempt that was
     * running counts as interrupted and never as completed. It is repeated
     * by itself once at most, and only if it can have had no effect outside.
     * Tasks that were only waiting stay in the queue.
     */
    recover(paused: boolean): Recovered[] {
      const events = new Map<string, Recovered['event']>();
      inTransaction(database, () => {
        for (const id of idsOf('running')) {
          endRunning(id, 'interrupted', 'interrupted');
          const [last, before] = select.lastAttempts.all(id);
          const again =
            !paused &&
            last?.status === 'interrupted' &&
            last.repeatable === 1 &&
            before?.status !== 'interrupted';
          move(
            id,
            'running',
            again ? 'queued' : 'waiting_input',
            'interrupted',
          );
          events.set(id, again ? 'task-recovered' : 'task-interrupted');
        }
        // The pause was saved, but there was no time left for the tasks.
        if (paused) for (const id of holdAll()) events.set(id, 'task-held');
      });
      return readIds([...events.keys()]).map((task) => ({
        task,
        event: events.get(task.id) ?? 'task-interrupted',
      }));
    },
  };
}

export type TaskStore = ReturnType<typeof createTaskStore>;
