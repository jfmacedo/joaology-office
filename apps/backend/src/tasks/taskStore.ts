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
  type Task,
  type TaskChange,
  type TaskDetails,
  type TaskExecution,
  type TaskProblem,
  type TaskState,
} from '@office/shared';
import { inTransaction, type Storage } from '../storage/database.ts';
import { resultPlace, taskPlace } from '../storage/migrations.ts';

/** Few enough to read. Finished ones don't count. */
const MOST_OPEN = 200;
/** Finished tasks that are listed. Older ones stay stored. */
const MOST_FINISHED = 500;
const FINISHED = "('completed', 'failed', 'cancelled')";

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
  const select = {
    one: database.prepare('SELECT * FROM tasks WHERE id = ?'),
    open: database.prepare(
      `SELECT * FROM tasks WHERE status NOT IN ${FINISHED}
       ORDER BY created_at, rowid`,
    ),
    finished: database.prepare(
      `SELECT * FROM tasks WHERE status IN ${FINISHED}
       ORDER BY updated_at DESC, rowid DESC LIMIT ${String(MOST_FINISHED)}`,
    ),
    openCount: database.prepare(
      `SELECT count(*) AS count FROM tasks WHERE status NOT IN ${FINISHED}`,
    ),
    /** The important ones first, and then first come, first served. */
    queued: database.prepare(
      `SELECT * FROM tasks WHERE status = 'queued'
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
    lastAttempts: database.prepare(
      `SELECT status, repeatable FROM task_executions WHERE task_id = ?
       ORDER BY attempt DESC LIMIT 2`,
    ),
  };
  const addTask = database.prepare(
    `INSERT INTO tasks (id, created_by, assigned_agent_id, title, description,
       language, priority, status, due_at, queued_at, version, created_at,
       updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  );
  const updateContent = database.prepare(
    `UPDATE tasks SET assigned_agent_id = ?, title = ?, description = ?,
       priority = ?, due_at = ?, version = version + 1, updated_at = ?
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

  /** Only for a change of state that is allowed. */
  function move(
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

  function holdAll(): string[] {
    const ids = [...idsOf('running'), ...idsOf('queued')];
    for (const id of idsOf('running')) {
      endRunning(id, 'cancelled', 'paused');
      move(id, 'running', 'waiting_input', 'paused');
    }
    for (const id of idsOf('queued')) {
      move(id, 'queued', 'waiting_input', 'paused');
    }
    return ids;
  }

  /** Read again, because a change can only be shown once it is saved. */
  const readIds = (ids: readonly string[]) =>
    readAll(
      ids.map((id) => select.one.get(id)).filter((row) => row !== undefined),
    );

  return {
    find,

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
      const details = { task, executions: executions as TaskExecution[] };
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
      const { id, title, description, start } = task;
      return inTransaction(database, () => {
        const known = find(id);
        if (known) {
          const isSame =
            known.title === title &&
            known.description === description &&
            known.assigneeId === task.assigneeId &&
            known.priority === task.priority &&
            known.dueAt === task.dueAt;
          return isSame ? { task: known, added: false } : 'outdated';
        }
        if (Number(select.openCount.get()?.count) >= MOST_OPEN) {
          return 'too_many_tasks';
        }
        const at = now();
        addTask.run(
          id,
          INITIAL_TEAM.ceo.id,
          task.assigneeId,
          cipher.seal(taskPlace(id, 'title'), title),
          cipher.seal(taskPlace(id, 'description'), description),
          task.language,
          task.priority,
          start ? 'queued' : 'draft',
          task.dueAt,
          start ? at : null,
          at,
          at,
        );
        const added = find(id);
        if (!added) throw new Error('The task was not saved');
        return { task: added, added: true };
      });
    },

    change(
      id: string,
      { version, ...changes }: TaskChange,
    ): Task | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (before.version !== version || !canEdit(before.state)) {
          return 'outdated';
        }
        const { assigneeId, title, description, priority, dueAt } = {
          ...before,
          ...changes,
        };
        updateContent.run(
          assigneeId,
          cipher.seal(taskPlace(id, 'title'), title),
          cipher.seal(taskPlace(id, 'description'), description),
          priority,
          dueAt,
          now(),
          id,
        );
        return find(id) ?? 'not_found';
      });
    },

    /**
     * Puts it in the queue, for the first time or again. Needs the version
     * that the CEO has seen, so two windows can't start it twice.
     */
    enqueue(id: string, version: number): Task | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const task = find(id);
        if (!task) return 'not_found';
        if (task.version !== version || !canStart(task.state)) {
          return 'outdated';
        }
        move(id, task.state, 'queued', undefined, now());
        return find(id) ?? 'not_found';
      });
    },

    cancel(id: string): Task | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const task = find(id);
        if (!task) return 'not_found';
        if (!canBecome(task.state, 'cancelled')) return 'outdated';
        endRunning(id, 'cancelled', 'cancelled');
        move(id, task.state, 'cancelled', 'cancelled');
        return find(id) ?? 'not_found';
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
     * must be false for work that can have an effect outside the office.
     */
    begin(id: string, repeatable: boolean): Attempt | undefined {
      return inTransaction(database, () => {
        if (find(id)?.state !== 'queued') return undefined;
        const executionId = randomUUID();
        addExecution.run(executionId, Number(repeatable), now(), id);
        move(id, 'queued', 'running');
        const task = find(id);
        return task && { executionId, task };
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
