import type {
  NewTask,
  Task,
  TaskChange,
  TaskDetails,
  TaskEvent,
} from '@office/shared';
import { instructionsFor, withReminders } from '../agents/instructions.ts';
import type { Roster } from '../agents/roster.ts';
import type { Ai } from '../ai/ai.ts';
import { AiError, type AiMessage } from '../ai/provider.ts';
import type { Live } from '../live/live.ts';
import type { Memories } from '../memories/memories.ts';
import { withMemories } from '../memories/prompt.ts';
import type { Storage } from '../storage/database.ts';
import { createTaskStore, type Attempt, type TaskStore } from './taskStore.ts';

/** The most that the AI allows, for a complete text. */
const RESULT_TOKENS = 1024;
/**
 * An employee only writes a text, which is saved in the office. Tools that
 * act outside must use false, so that a restart never repeats what they did.
 */
const ONLY_WRITES = true;

interface TasksOptions {
  storage: Storage;
  ai: Pick<Ai, 'generate' | 'queue' | 'onQueueChange'>;
  roster: Pick<Roster, 'find'>;
  live: Pick<Live, 'publish' | 'add'>;
  /** What the employees remember. Nothing without it. */
  memories?: Pick<Memories, 'recall'> | undefined;
  isPaused: () => boolean;
  now?: (() => number) | undefined;
  onProblem?: ((problem: string) => void) | undefined;
}

/** What was given to the AI. */
interface Active {
  taskId: string;
  controller: AbortController;
  /** Missing while it only waits for its turn. */
  attempt?: Attempt;
  /** It could not be started, so trying again at once is no use. */
  refused?: boolean;
}

export type TaskRefusal =
  'not_found' | 'outdated' | 'office_paused' | 'too_many_tasks';

/**
 * The CEO's tasks. They are saved, and given to the AI one after the other,
 * so that a conversation can come in between. The result is only a text: it
 * never reaches the gateway or a tool.
 */
export function createTasks({
  storage,
  ai,
  roster,
  live,
  memories,
  isPaused,
  now = Date.now,
  onProblem = () => {},
}: TasksOptions) {
  const store: TaskStore = createTaskStore(storage, { now, onProblem });
  let active: Active | undefined;
  /** Nothing runs before `start`, and nothing is saved after `stop`. */
  let open = false;
  let planned = false;

  const report = (task: Task, event?: TaskEvent, problem?: Task['problem']) => {
    live.publish({ type: 'task', task });
    if (!event) return;
    const { id: taskId, assigneeId: agentId } = task;
    live.add({ agentId, taskId, event, ...(problem && { problem }) });
  };

  /** Started by the queue at the moment when the model is asked. */
  function begin(own: Active): void {
    try {
      const attempt = store.begin(own.taskId, ONLY_WRITES);
      if (attempt) {
        own.attempt = attempt;
        report(attempt.task, 'task-started');
        return;
      }
    } catch {
      onProblem('A task could not be started');
    }
    own.refused = true;
    own.controller.abort();
  }

  function fail(attempt: Attempt, outcome: Parameters<TaskStore['finish']>[2]) {
    const task = store.finish(attempt, 'failed', outcome);
    if (task) report(task, 'task-failed', task.problem);
  }

  function messagesFor(task: Task): AiMessage[] {
    const employee = roster.find(task.assigneeId);
    if (!employee) throw new AiError('failed');
    const { preferredLanguage } = employee;
    const language =
      preferredLanguage === 'auto'
        ? store.languageOf(task.id)
        : preferredLanguage;
    const text = [task.title, task.description].filter(Boolean).join('\n\n');
    const { content, usual } = withReminders(
      text,
      employee,
      language === 'pt-BR' ? 'pt' : 'en',
    );
    return [
      { role: 'system', content: instructionsFor(employee) },
      {
        role: 'user',
        content: withMemories(
          content,
          memories?.recall(employee.id, text) ?? [],
          usual,
        ),
      },
    ];
  }

  async function work(task: Task, own: Active): Promise<void> {
    try {
      const { text, complete, model, simulated } = await ai.generate({
        agentId: task.assigneeId,
        taskId: task.id,
        messages: messagesFor(task),
        maxTokens: RESULT_TOKENS,
        signal: own.controller.signal,
        onStart: () => {
          begin(own);
        },
      });
      const { attempt } = own;
      if (!open || !attempt) return;
      const result = text.trim();
      const outcome = { result, model, simulated };
      if (!result) fail(attempt, { problem: 'failed', model, simulated });
      else if (!complete) fail(attempt, { ...outcome, problem: 'cut_off' });
      else {
        const done = store.finish(attempt, 'completed', outcome);
        if (done) report(done, 'task-completed');
      }
    } catch (error) {
      // Cancelled by the CEO, or changed while it waited. That is saved.
      if (!open || own.controller.signal.aborted) return;
      const problem = error instanceof AiError ? error.problem : 'failed';
      if (problem === 'paused') {
        hold();
        return;
      }
      if (!own.attempt) {
        // It keeps its place, and is tried when the queue has moved on.
        if (problem === 'busy' || problem === 'queue_full') {
          own.refused = true;
          return;
        }
        begin(own);
      }
      if (own.attempt) fail(own.attempt, { problem });
    }
  }

  /** Gives the next task to the AI, if there is one for a free employee. */
  function advance(): void {
    if (!open || active || isPaused()) return;
    const task = store.next(new Set(ai.queue().map(({ agentId }) => agentId)));
    if (!task) return;
    const own: Active = { taskId: task.id, controller: new AbortController() };
    active = own;
    void work(task, own)
      .catch(() => {
        // It counts as interrupted at the next start.
        onProblem('The end of a task could not be saved');
      })
      .finally(() => {
        active = undefined;
        if (!own.refused) plan();
      });
  }

  /** A moment later, after everything that belongs to the change. */
  function plan(): void {
    if (planned) return;
    planned = true;
    setImmediate(() => {
      planned = false;
      try {
        advance();
      } catch {
        onProblem('The next task could not be read');
      }
    });
  }

  ai.onQueueChange(plan);

  /** Takes it back from the AI, whether it waits there or runs. */
  const withdraw = (taskId: string) => {
    if (active?.taskId === taskId) active.controller.abort();
  };

  /** Never throws, because nothing may delay the emergency pause. */
  function hold(): void {
    if (!open) return;
    try {
      for (const task of store.hold()) report(task, 'task-held');
    } catch {
      onProblem('The tasks could not be saved as paused');
    }
  }

  function cancel(id: string): Task | TaskRefusal {
    const task = store.cancel(id);
    if (typeof task === 'string') return task;
    withdraw(id);
    report(task, 'task-cancelled');
    plan();
    return task;
  }

  return {
    list: () => store.list(),
    details: (id: string): TaskDetails | undefined => store.details(id),

    /** What the CEO has written for a task of this employee. */
    wordsOf(id: string, agentId: string): readonly string[] | undefined {
      const task = store.details(id)?.task;
      return task?.assigneeId === agentId
        ? [task.title, task.description].filter(Boolean)
        : undefined;
    },

    hasQueued: (agentId: string) => open && store.hasQueued(agentId),

    add(task: NewTask): Task | TaskRefusal {
      if (task.start && isPaused()) return 'office_paused';
      if (!roster.find(task.assigneeId)) return 'not_found';
      const result = store.add(task);
      if (typeof result === 'string') return result;
      if (result.added) {
        report(result.task, task.start ? 'task-queued' : 'task-created');
        plan();
      }
      return result.task;
    },

    change(id: string, change: TaskChange): Task | TaskRefusal {
      if (change.assigneeId !== undefined && !roster.find(change.assigneeId)) {
        return 'not_found';
      }
      const task = store.change(id, change);
      if (typeof task === 'string') return task;
      // The AI may still hold the earlier text.
      withdraw(id);
      report(task);
      plan();
      return task;
    },

    enqueue(id: string, version: number): Task | TaskRefusal {
      if (isPaused()) return 'office_paused';
      const task = store.enqueue(id, version);
      if (typeof task === 'string') return task;
      report(task, 'task-queued');
      plan();
      return task;
    },

    cancel,

    /** Everything that runs or waits for the AI, but no drafts. */
    cancelAll() {
      for (const { id, state } of store.list()) {
        if (state === 'running' || state === 'queued') cancel(id);
      }
    },

    /** For the emergency pause. Resuming starts none of them again. */
    hold,

    /**
     * Puts right what the last end has left, and then goes on. Only once this
     * is certainly the only backend, or a second one would repeat the tasks
     * of the first.
     */
    start() {
      if (open) return;
      try {
        const recovered = store.recover(isPaused());
        open = true;
        for (const { task, event } of recovered) report(task, event);
      } catch {
        // The rest of the office works without them.
        onProblem('They could not be recovered, so none is started');
        return;
      }
      plan();
    },

    /** Tasks that run now count as interrupted, and are found by `start`. */
    stop() {
      open = false;
      active?.controller.abort();
    },
  };
}

export type Tasks = ReturnType<typeof createTasks>;
