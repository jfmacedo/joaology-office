import { randomUUID } from 'node:crypto';
import {
  isSameModel,
  canBecome,
  canEdit,
  canStart,
  combinationOf,
  goesOn,
  isClosed,
  INITIAL_TEAM,
  isFinished,
  isTask,
  isTaskDetails,
  type ChatLanguage,
  type UsedFile,
  type ExecutionKind,
  type ExecutionState,
  type NewTask,
  type PlanAcceptance,
  type AgentMessage,
  type PlanPart,
  type ReportRequest,
  type Task,
  type TaskChange,
  type TaskDetails,
  type TaskEvent,
  type TaskExecution,
  type TaskList,
  type TaskProblem,
  type TaskState,
} from '@office/shared';
import type { Origin } from '../ai/provider.ts';
import { canBeOrdered } from '../missions/dependencies.ts';
import { needsOf, type PlanContent } from '../missions/planning.ts';
import type { Autonomy } from '../missions/rules.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { messagePlace, resultPlace, taskPlace } from '../storage/migrations.ts';
import { createPlans } from './plans.ts';
import { createReports, type ReportBasis } from './reports.ts';

/** Few enough to read. Finished ones don't count. */
const MOST_OPEN = 200;
/** Finished tasks that are listed at once. Older ones follow on request. */
const MOST_FINISHED = 500;
const FINISHED = "('completed', 'failed', 'cancelled')";
/** Its final report is based on less than all parts. */
const IS_PARTIAL = `EXISTS (SELECT 1 FROM task_executions
  JOIN task_reports ON execution_id = task_executions.id
  WHERE task_id = tasks.id AND partial = 1
    AND task_executions.status = 'completed')`;
/** With what became of the latest plan, and what it needs. */
const TASKS = `SELECT tasks.*, (SELECT status FROM task_plans
    WHERE task_id = tasks.id AND status <> 'replaced'
    ORDER BY rowid DESC LIMIT 1) AS plan,
  (SELECT json_group_array(depends_on_id) FROM task_dependencies
    WHERE task_id = tasks.id) AS needs,
  (SELECT meeting_id FROM meeting_tasks
    WHERE task_id = tasks.id) AS meeting,
  (SELECT json_group_array(file_id ORDER BY position) FROM task_attachments
    WHERE task_id = tasks.id) AS attached,
  ${IS_PARTIAL} AS partial FROM tasks`;
/** Something that this task needs is not completed. */
const NEEDS_MORE = `EXISTS (SELECT 1 FROM task_dependencies
  JOIN tasks AS needed ON needed.id = depends_on_id
  WHERE task_id = tasks.id AND needed.status <> 'completed')`;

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
  kind: ExecutionKind;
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

/** A file whose words can be in a text. */
export type FileBehind = UsedFile & { version: number };

/** Each file once. The one that somebody has read comes before the same one
 * through a colleague. */
export const filesBehind = (
  read: readonly { id: string; version: number; shortened: boolean }[],
  texts: readonly { files: readonly FileBehind[] }[],
): FileBehind[] => {
  const all = [
    ...read.map(({ id, version, shortened }) => ({
      id,
      version,
      ...(shortened && { shortened }),
    })),
    ...texts.flatMap(({ files }) =>
      files.map((one) => ({ ...one, indirect: true })),
    ),
  ];
  return all.filter(
    ({ id }, at) => all.findIndex((other) => other.id === id) === at,
  );
};

/** What a completed part offers to those that need it. */
export interface Contribution {
  task: Task;
  executionId: string;
  /** Who wrote it, also if the part belongs to somebody else now. */
  agentId: string;
  /** With everyone whose text has gone into it, also through others. */
  authors: readonly string[];
  result: string;
  memories: readonly UsedMemory[];
  files: readonly FileBehind[];
}

/** A part of a divided task, with its finished text if there is one. */
export interface PartOutcome {
  task: Task;
  finished?: Omit<Contribution, 'task' | 'result'> & {
    /** Missing if it is damaged. */
    result?: string;
  };
}

/** What an attempt is given. It is saved together with its start. */
export interface Given {
  kind: ExecutionKind;
  memories: readonly UsedMemory[];
  files: readonly FileBehind[];
  /** Only for a final report. */
  report?: ReportBasis;
  messages: readonly {
    executionId: string;
    authors: readonly string[];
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
  const reports = createReports({ database });
  const select = {
    one: database.prepare(`${TASKS} WHERE id = ?`),
    parts: database.prepare(
      `${TASKS} WHERE parent_id = ? ORDER BY plan_position`,
    ),
    partStates: database.prepare(
      `SELECT status, ${IS_PARTIAL} AS partial FROM tasks WHERE parent_id = ?`,
    ),
    approvedAt: database.prepare(
      `SELECT partial_approved_at AS at, partial_without AS without
       FROM tasks WHERE id = ?`,
    ),
    completed: database.prepare(
      `SELECT id, agent_id, result FROM task_executions
       WHERE task_id = ? AND status = 'completed' AND kind <> 'plan'`,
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
    finishedBefore: database.prepare(
      `${TASKS} WHERE status IN ${FINISHED}
         AND (updated_at, rowid) <
           (SELECT updated_at, rowid FROM tasks WHERE id = ?)
       ORDER BY updated_at DESC, rowid DESC LIMIT ${String(MOST_FINISHED)}`,
    ),
    hasOlder: database.prepare(
      `SELECT 1 FROM tasks WHERE status IN ${FINISHED}
         AND (updated_at, rowid) <
           (SELECT updated_at, rowid FROM tasks WHERE id = ?) LIMIT 1`,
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
    /** Every one that waits for the CEO's approval, or may have to. */
    toPrepare: database.prepare(
      `${TASKS} WHERE status = 'awaiting_approval'
         OR (status = 'queued' AND NOT ${NEEDS_MORE}
           AND EXISTS (SELECT 1 FROM task_attachments
             WHERE task_id = tasks.id))
       ORDER BY queued_at, rowid`,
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
    needsOthers: database.prepare(
      'SELECT 1 FROM task_dependencies WHERE task_id = ? LIMIT 1',
    ),
    /** The completed texts that a task builds on, and never a plan. */
    contributions: database.prepare(
      `SELECT task_executions.id, task_executions.task_id, agent_id, result
       FROM task_dependencies
         JOIN tasks ON tasks.id = depends_on_id
         JOIN task_executions ON task_executions.task_id = tasks.id
       WHERE task_dependencies.task_id = ?
         AND task_executions.status = 'completed'
         AND task_executions.kind <> 'plan'
       ORDER BY plan_position`,
    ),
    /** Whoever wrote something that has gone into an attempt, or wrote it. */
    authors: database.prepare(
      `WITH RECURSIVE sources (id) AS (
         SELECT ?
         UNION
         SELECT from_execution_id
         FROM agent_messages JOIN sources ON to_execution_id = sources.id)
       SELECT DISTINCT agent_id FROM task_executions JOIN sources USING (id)`,
    ),
    usedMemories: database.prepare(
      `SELECT memory_id AS id, version FROM execution_memories
       WHERE execution_id = ?`,
    ),
    usedFiles: database.prepare(
      'SELECT * FROM execution_files WHERE execution_id = ? ORDER BY position',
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
       language, priority, status, due_at, queued_at, coordinate,
       model_provider, model_name, parent_id, mission_id, depth, plan_id,
       plan_position, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  );
  const addNeed = database.prepare(
    'INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?, ?)',
  );
  const addUsedMemory = database.prepare(
    `INSERT INTO execution_memories (execution_id, memory_id, version)
     VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
  );
  const addUsedFile = database.prepare(
    `INSERT INTO execution_files (execution_id, position, file_id, version,
       direct, shortened) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const detachAll = database.prepare(
    'DELETE FROM task_attachments WHERE task_id = ?',
  );
  const attach = database.prepare(
    'INSERT INTO task_attachments (task_id, position, file_id) VALUES (?, ?, ?)',
  );
  const addMessage = database.prepare(
    `INSERT INTO agent_messages (id, from_execution_id, to_execution_id, kind,
       content, shortened, created_at)
     VALUES (?, ?, ?, 'result', ?, ?, ?)`,
  );
  const updateContent = database.prepare(
    `UPDATE tasks SET assigned_agent_id = ?, title = ?, description = ?,
       priority = ?, due_at = ?, coordinate = ?, model_provider = ?,
       model_name = ?, version = version + 1, updated_at = ?
     WHERE id = ?`,
  );
  const updateState = database.prepare(
    `UPDATE tasks SET status = ?, problem = ?,
       queued_at = coalesce(?, queued_at), version = version + 1,
       updated_at = ?, ended_at = ?,
       partial_approved_at = iif(?, partial_approved_at, NULL),
       partial_without = iif(?, partial_without, NULL)
     WHERE id = ? AND status = ?`,
  );
  const approvePartial = database.prepare(
    `UPDATE tasks SET partial_approved_at = ?, partial_without = ?
     WHERE id = ? AND status = 'queued'`,
  );
  const addExecution = database.prepare(
    `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
       repeatable, kind, provider, model, simulated, started_at)
     SELECT ?, id, assigned_agent_id,
       (SELECT coalesce(max(attempt), 0) + 1 FROM task_executions
        WHERE task_id = tasks.id),
       'running', ?, ?, ?, ?, ?, ?
     FROM tasks WHERE id = ?`,
  );
  const endExecution = database.prepare(
    `UPDATE task_executions SET status = ?, ended_at = ?, problem = ?,
       result = ?, model = coalesce(?, model),
       simulated = coalesce(?, simulated)
     WHERE id = ? AND status = 'running'`,
  );
  const findRunning = database.prepare(
    `SELECT id FROM task_executions WHERE task_id = ? AND status = 'running'`,
  );

  function read(row: Row): Task {
    const id = String(row.id);
    const needs = JSON.parse(String(row.needs)) as string[];
    const files = JSON.parse(String(row.attached)) as (string | null)[];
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
      ...(row.model_name !== null && {
        model: { provider: row.model_provider, model: row.model_name },
      }),
      ...(files.length > 0 && { files }),
      ...(row.plan !== null && { plan: row.plan }),
      ...(row.partial === 1 && row.status === 'completed' && { partial: true }),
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

  /** The state stays, but not the reason, and pages must notice it. */
  function mark(id: string, state: TaskState, problem?: TaskProblem): void {
    updateState.run(state, problem ?? null, null, now(), null, 1, 1, id, state);
  }

  const partsOf = (id: string) =>
    select.partStates.all(id).map(({ status, partial }) => ({
      state: status as TaskState,
      partial: partial === 1,
    }));

  /**
   * A divided task waits for its parts while one of them goes on. When all of
   * them are completed, its final report is next, and otherwise the CEO
   * decides. Part of the same transaction as the part.
   */
  function follow(id: string): void {
    const status = select.one.get(id)?.status;
    // After a failed report, a part can be started again. A cancelled task
    // stays cancelled, because the CEO has ended all of it.
    if (
      status !== 'waiting_dependency' &&
      status !== 'waiting_input' &&
      status !== 'failed'
    ) {
      return;
    }
    const parts = partsOf(id);
    const ended = parts.every(({ state }) => isFinished(state));
    if (parts.some(({ state }) => goesOn(state))) {
      if (status === 'waiting_dependency') return;
      move(id, status, 'waiting_dependency');
      touched.set(id, undefined);
    } else if (status === 'waiting_dependency') {
      // A report ends whatever is open below it, so it starts by itself only
      // if there is nothing to end.
      const isComplete =
        parts.every(
          ({ state, partial }) => state === 'completed' && !partial,
        ) && unfinishedBelow(id).length === 0;
      if (isComplete) move(id, status, 'queued', undefined, now());
      else move(id, status, 'waiting_input');
      touched.set(
        id,
        isComplete
          ? 'task-report-queued'
          : ended
            ? 'task-parts-ended'
            : undefined,
      );
    } else if (status === 'waiting_input' && ended) {
      // It waited already, but now for another reason.
      mark(id, status);
      touched.set(id, 'task-parts-ended');
    }
  }

  /** Where a task stands because of what it needs. */
  function readiness(id: string): 'queued' | 'waiting_dependency' | undefined {
    const states = select.needStates.all(id).map((row) => row.status);
    const open = states.filter((state) => state !== 'completed');
    if (open.length === 0) return 'queued';
    return open.every((state) => goesOn(state as TaskState))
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
      // An approval counts for this one report, also if it is repeated.
      ...Array<number>(2).fill(Number(to === 'queued' || to === 'running')),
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
      for (const from of [
        'running',
        'queued',
        'waiting_dependency',
        'awaiting_approval',
      ] as const) {
        for (const id of idsOf(from)) {
          if (from === 'running') endRunning(id, 'cancelled', 'paused');
          move(id, from, 'waiting_input', 'paused');
          held.push(id);
        }
      }
      // Otherwise they would go on when what they need is started again.
      for (const { id } of select.blocked.all()) {
        mark(String(id), 'waiting_input', 'paused');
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

  function setFiles(id: string, files: Task['files'] = []): void {
    detachAll.run(id);
    for (const [position, file] of files.entries()) {
      attach.run(id, position, file);
    }
  }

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
    | 'model'
    | 'files'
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
      task.model?.provider ?? null,
      task.model?.model ?? null,
      parent?.id ?? null,
      parent ? missionOf(parent) : null,
      parent ? (parent.part?.depth ?? 0) + 1 : 0,
      from?.planId ?? null,
      from?.position ?? null,
      at,
      at,
    );
    setFiles(id, task.files);
    const added = find(id);
    if (!added) throw new Error('The task was not saved');
    return added;
  }

  /** The state stays, but pages must notice the change. */
  function touch({ id, state, problem }: Task): void {
    mark(id, state, problem);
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

  const listed = (files: readonly FileBehind[]) =>
    files.length > 0 ? { files } : {};

  /** The report above it is being written or finished. */
  const isClosedPart = (task: Task) =>
    isClosed(task, (id) => {
      const row = select.one.get(id);
      return row && read(row);
    });

  const memoriesOf = (executionId: string): UsedMemory[] =>
    select.usedMemories.all(executionId).map((one) => ({
      id: String(one.id),
      version: Number(one.version),
    }));

  const filesOf = (executionId: string): FileBehind[] =>
    select.usedFiles.all(executionId).map((one) => ({
      id: one.file_id === null ? null : String(one.file_id),
      version: Number(one.version),
      ...(one.shortened === 1 && { shortened: true }),
      ...(one.direct === 0 && { indirect: true }),
    }));

  const authorsOf = (executionId: string): string[] =>
    select.authors.all(executionId).map((row) => String(row.agent_id));

  const unfinishedBelow = (id: string): string[] =>
    select.below
      .all(id)
      .filter(({ status }) => !isFinished(status as TaskState))
      .map((row) => String(row.id));

  /**
   * Ends everything below a finished report that was still open. The CEO has
   * agreed to exactly these parts, and nothing below can start meanwhile.
   */
  function closeBelow(id: string): void {
    for (const row of select.below.all(id)) {
      const part = { id: String(row.id), state: row.status as TaskState };
      if (isFinished(part.state)) continue;
      endRunning(part.id, 'cancelled', 'cancelled');
      setState(part.id, part.state, 'cancelled', 'cancelled');
      touched.set(part.id, 'task-cancelled');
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

    /** One page for the Task Manager. The first also has every open task. */
    page(before?: string): TaskList {
      const open = before === undefined ? select.open.all() : [];
      const rows =
        before === undefined
          ? select.finished.all()
          : select.finishedBefore.all(before);
      // From the row, because the last task can be damaged.
      const last = rows.at(-1)?.id;
      return {
        tasks: readAll([...open, ...rows]),
        next:
          typeof last === 'string' && select.hasOlder.get(last) ? last : null,
      };
    },

    details(id: string): TaskDetails | undefined {
      const task = find(id);
      if (!task) return undefined;
      const executions = select.executions.all(id).map((row) => ({
        ...listed(filesOf(String(row.id))),
        attempt: row.attempt,
        agentId: row.agent_id,
        state: row.status,
        startedAt: row.started_at,
        ...(row.ended_at !== null && { endedAt: row.ended_at }),
        ...(row.problem !== null && { problem: row.problem }),
        ...(row.result !== null && {
          result: cipher.open(resultPlace(String(row.id)), row.result),
        }),
        ...(row.provider !== null && { provider: row.provider }),
        ...(row.model !== null && { model: row.model }),
        ...(row.simulated !== null && { simulated: row.simulated === 1 }),
        ...(row.kind !== 'text' && { kind: row.kind }),
        ...(row.kind === 'report' && {
          report: planOf(
            () =>
              reports.find(String(row.id), (part) => find(part)?.title ?? ''),
            'report',
          ),
        }),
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
            (known.coordinate ?? false) === (task.coordinate ?? false) &&
            isSameModel(known.model, task.model) &&
            JSON.stringify(known.files ?? []) ===
              JSON.stringify(task.files ?? []);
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
    ): Task | 'not_found' | 'outdated' | 'mission_closed' {
      return inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (isClosedPart(before)) return 'mission_closed';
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
          after.model?.provider ?? null,
          after.model?.model ?? null,
          now(),
          id,
        );
        if (changes.files) setFiles(id, changes.files);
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
    ): Task | 'not_found' | 'outdated' | 'dependency_open' | 'mission_closed' {
      return inTransaction(database, () => {
        const task = find(id);
        if (!task) return 'not_found';
        if (isClosedPart(task)) return 'mission_closed';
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

    /**
     * Puts a divided task in the queue for its final report. The approval of
     * the CEO counts for exactly what the page has shown, and only for this
     * report: after a pause, a failure or a new part, a new one is needed.
     */
    combine(
      id: string,
      { version, partial, without, cancels }: ReportRequest,
    ):
      | { task: Task; partial: boolean }
      | 'not_found'
      | 'outdated'
      | 'needs_approval'
      | 'mission_closed' {
      return inTransaction(database, () => {
        const task = find(id);
        if (!task) return 'not_found';
        if (isClosedPart(task)) return 'mission_closed';
        const kind = combinationOf(task, partsOf(id));
        if (task.version !== version || !kind) return 'outdated';
        const open = unfinishedBelow(id);
        if (open.length > 0 && cancels.length === 0) return 'needs_approval';
        if (
          open.length !== cancels.length ||
          !open.every((one) => cancels.includes(one))
        ) {
          return 'outdated';
        }
        const hasGaps = kind === 'partial' || without.length > 0;
        if (hasGaps && !partial) return 'needs_approval';
        move(id, task.state, 'queued', undefined, now());
        if (hasGaps) approvePartial.run(now(), JSON.stringify(without), id);
        return { task: find(id) ?? task, partial: hasGaps };
      });
    },

    /**
     * Which finished parts the CEO agreed to do without, if there is an
     * approval of a report with something missing.
     */
    approvedWithout(id: string): readonly string[] | undefined {
      const row = select.approvedAt.get(id);
      return typeof row?.at === 'number'
        ? (JSON.parse(String(row.without)) as string[])
        : undefined;
    },

    /** Parts on all levels that would end with a final report. */
    unfinished: (id: string): Task[] => readIds(unfinishedBelow(id)),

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

    /** Tasks with files that are about to start, and those that wait. */
    toPrepare: (): Task[] => readAll(select.toPrepare.all()),

    /** To or from waiting for an approval. It keeps its place in the queue. */
    setWaiting(id: string, waits: boolean): Task | undefined {
      const [from, to] = waits
        ? (['queued', 'awaiting_approval'] as const)
        : (['awaiting_approval', 'queued'] as const);
      return inTransaction(database, () => {
        if (select.one.get(id)?.status !== from) return undefined;
        move(id, from, to);
        return find(id);
      });
    },

    /** The next one for somebody who is free. `except` can't start yet. */
    next(
      busy: ReadonlySet<string>,
      except: ReadonlySet<string> = new Set(),
    ): Task | undefined {
      const rows = select.queued
        .all()
        .filter(
          (row) =>
            !busy.has(String(row.assigned_agent_id)) &&
            !except.has(String(row.id)),
        );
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
     * the employee was given is saved with it. It can be part of the
     * transaction that uses an approval.
     */
    begin(
      id: string,
      repeatable: boolean,
      { kind, memories, files, messages, report }: Given = {
        kind: 'text',
        memories: [],
        files: [],
        messages: [],
      },
      origin?: Origin,
    ): Attempt | undefined {
      const start = (): Attempt | undefined => {
        if (find(id)?.state !== 'queued') return undefined;
        if (readiness(id) !== 'queued') return undefined;
        const executionId = randomUUID();
        addExecution.run(
          executionId,
          Number(repeatable),
          kind,
          origin?.provider ?? null,
          origin?.model ?? null,
          origin ? Number(origin.simulated) : null,
          now(),
          id,
        );
        if (report) {
          const at = select.approvedAt.get(id)?.at;
          const by = INITIAL_TEAM.ceo.id;
          reports.add(
            executionId,
            report,
            typeof at === 'number' ? { by, at } : undefined,
          );
        }
        for (const memory of memories) {
          addUsedMemory.run(executionId, memory.id, memory.version);
        }
        for (const [position, file] of files.entries()) {
          addUsedFile.run(
            executionId,
            position,
            file.id,
            file.version,
            Number(!file.indirect),
            Number(file.shortened === true),
          );
        }
        for (const { executionId: from, text, shortened } of messages) {
          const messageId = randomUUID();
          const content = cipher.seal(messagePlace(messageId), text);
          const isShort = Number(shortened);
          addMessage.run(messageId, from, executionId, content, isShort, now());
        }
        move(id, 'queued', 'running');
        const task = find(id);
        return task && { executionId, kind, task };
      };
      return database.isTransaction ? start() : inTransaction(database, start);
    },

    /** Whether it is given texts of other parts. */
    needsOthers: (id: string) => select.needsOthers.get(id) !== undefined,

    /** Every part of a divided task, with what it has brought. */
    outcomesOf: (id: string): PartOutcome[] =>
      select.parts.all(id).map((row) => {
        const task = read(row);
        const last =
          task.state === 'completed'
            ? select.completed.get(task.id)
            : undefined;
        if (!last) return { task };
        const executionId = String(last.id);
        const result = planOf(
          () => cipher.open(resultPlace(executionId), last.result),
          'result',
        );
        return {
          task,
          finished: {
            executionId,
            agentId: String(last.agent_id),
            authors: authorsOf(executionId),
            memories: memoriesOf(executionId),
            files: filesOf(executionId),
            ...(result !== undefined && { result }),
          },
        };
      }),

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
          authors: authorsOf(executionId),
          result: cipher.open(resultPlace(executionId), row.result),
          memories: memoriesOf(executionId),
          files: filesOf(executionId),
        };
      }),

    /** It can't start, and the CEO has to decide. */
    block(id: string, problem: TaskProblem): Task | undefined {
      return inTransaction(database, () => {
        const from = select.one.get(id)?.status;
        if (from !== 'queued' && from !== 'awaiting_approval') {
          return undefined;
        }
        move(id, from, 'waiting_input', problem);
        return find(id);
      });
    },

    /**
     * Ends a running attempt because something that it was given, or the
     * permission for it, was taken away. What it has written is not kept. Only
     * the CEO starts it again. Undefined if it had already ended.
     */
    revoke(
      { executionId, task: { id } }: Attempt,
      problem: TaskProblem,
    ): Task | undefined {
      return inTransaction(database, () => {
        if (!end(executionId, 'cancelled', { problem })) return undefined;
        move(id, 'running', 'waiting_input', problem);
        return find(id);
      });
    },

    /**
     * Undefined if this attempt had already ended, which then counts. With a
     * complete final report, nothing below it goes on any more.
     */
    finish(
      { executionId, kind, task: { id } }: Attempt,
      state: 'completed' | 'failed',
      outcome: Outcome,
    ): Task | undefined {
      return inTransaction(database, () => {
        if (!end(executionId, state, outcome)) return undefined;
        if (kind === 'report' && state === 'completed') closeBelow(id);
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
      | 'mission_closed'
      | 'too_many_tasks' {
      return inTransaction(database, () => {
        const task = find(id);
        const plan = task && planOf(() => plans.find(planId, id));
        if (!task || !plan) return 'not_found';
        if (isClosedPart(task)) return 'mission_closed';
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
