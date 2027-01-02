import type { Task } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { hrefOf } from '../app/navigation.ts';
import { loadTasks, type TaskFailure } from '../services/tasks.ts';

/** What is open above the board. */
type OpenDialog = { kind: 'new' } | { kind: 'task' | 'edit'; id: string };

interface TaskView {
  /** Only the tasks of this employee, or everyone's. */
  assigneeId: string;
  /** Invented examples in place of the real tasks. */
  demo: boolean;
  dialog?: OpenDialog | undefined;
}

export interface TaskStoreState {
  /** Missing until the backend has answered. */
  tasks?: ReadonlyMap<string, Task> | undefined;
  /** Where older finished tasks begin. Missing if there are none. */
  older?: string | undefined;
  /** False while the tasks may have changed without being reported. */
  current: boolean;
  view: TaskView;
}

const NEW: TaskStoreState = {
  current: false,
  view: { assigneeId: '', demo: false },
};

/**
 * The CEO's tasks as the backend reports them, and what the Task Manager
 * shows of them. Nothing is saved in the browser.
 */
export function createTaskStore() {
  let state = NEW;
  /** Changes when the connection is lost or the CEO signs out. */
  let connection = 0;
  /** Known from before the connection was lost. */
  let unsure: readonly string[] = [];
  const listeners = new Set<() => void>();

  const update = (change: Partial<TaskStoreState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  /** Older news about a task changes nothing. */
  const merge = (reported: readonly Task[]) => {
    const tasks = new Map(state.tasks);
    for (const task of reported) {
      const known = tasks.get(task.id);
      if (!known || known.version < task.version) tasks.set(task.id, task);
    }
    return tasks;
  };

  const show = (view: Partial<TaskView>) => {
    update({ view: { ...state.view, ...view } });
  };

  /** After connecting, because changes may have been missed. */
  async function load(): Promise<TaskFailure | undefined> {
    const before = connection;
    const answer = await loadTasks();
    if (before !== connection) return undefined;
    if (typeof answer === 'string') return answer;
    const tasks = merge(answer.tasks);
    // Whatever was deleted while nobody told this page is no longer listed.
    for (const id of unsure) {
      if (!answer.tasks.some((one) => one.id === id)) tasks.delete(id);
    }
    unsure = [];
    update({
      tasks,
      older: answer.next ?? undefined,
      current: true,
    });
    return undefined;
  }

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    load,

    /** One more page of finished tasks. */
    async loadOlder(): Promise<TaskFailure | undefined> {
      const before = connection;
      const answer = await loadTasks(state.older);
      if (before !== connection) return undefined;
      if (typeof answer === 'string') return answer;
      update({
        tasks: merge(answer.tasks),
        older: answer.next ?? undefined,
      });
      return undefined;
    },

    /** From a live event, or from the answer to a change. */
    apply: (task: Task) => {
      update({ tasks: merge([task]) });
    },

    /** Deleted for good, here or in another window. */
    remove: (ids: readonly string[]) => {
      if (ids.length === 0) return;
      const tasks = new Map(state.tasks);
      for (const id of ids) tasks.delete(id);
      update({ tasks });
      // Older ones would begin after one that is gone.
      if (state.older !== undefined && ids.includes(state.older)) void load();
    },

    /** What was shown stays, but may be out of date. */
    disconnect: () => {
      connection++;
      unsure = [...(state.tasks?.keys() ?? [])];
      update({ current: false });
    },

    show,

    /** For signing out. */
    reset: () => {
      connection++;
      unsure = [];
      update({ ...NEW, tasks: undefined, older: undefined });
    },
  };
}

export const taskStore = createTaskStore();

/** Opens the Task Manager from another page. */
export function openTasks(view: Partial<TaskView>) {
  taskStore.show({ demo: false, dialog: undefined, ...view });
  window.location.hash = hrefOf('tasks');
}

export function useTaskState(): TaskStoreState {
  return useSyncExternalStore(
    taskStore.subscribe,
    taskStore.getState,
    taskStore.getState,
  );
}

/** Undefined while it isn't known what is true now. */
export function useCurrentTasks(): readonly Task[] | undefined {
  const { tasks, current } = useTaskState();
  return tasks && current ? [...tasks.values()] : undefined;
}
