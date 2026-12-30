/** The states of the specification, section 8. */
export const TASK_STATES = {
  draft: 'Draft',
  queued: 'Queued',
  running: 'Running',
  waiting_dependency: 'Waiting for another task',
  waiting_input: 'Waiting for information',
  awaiting_approval: 'Awaiting your approval',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
} as const;

export type TaskState = keyof typeof TASK_STATES;

export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface Task {
  id: string;
  title: string;
  description: string;
  assigneeId: string;
  priority: Priority;
  state: TaskState;
}

export interface Column {
  id: string;
  title: string;
  states: readonly TaskState[];
  /** Shown when the column has no tasks. */
  empty: string;
}

/** Failed work has its own column, so it never looks completed. */
export const COLUMNS: readonly Column[] = [
  {
    id: 'planned',
    title: 'To do',
    states: ['draft', 'queued'],
    empty: 'Nothing to do',
  },
  {
    id: 'running',
    title: 'In progress',
    states: ['running'],
    empty: 'Nothing in progress',
  },
  {
    id: 'waiting',
    title: 'Waiting',
    states: ['waiting_dependency', 'waiting_input', 'awaiting_approval'],
    empty: 'Nothing is waiting',
  },
  {
    id: 'completed',
    title: 'Completed',
    states: ['completed'],
    empty: 'Nothing completed',
  },
  {
    id: 'stopped',
    title: 'Failed or cancelled',
    states: ['failed', 'cancelled'],
    empty: 'Nothing failed or cancelled',
  },
];

/** The tasks of each column, the most important first. */
export function arrangeTasks(
  tasks: readonly Task[],
  assigneeId?: string,
): (Column & { tasks: readonly Task[] })[] {
  return COLUMNS.map((column) => ({
    ...column,
    tasks: tasks
      .filter(
        (task) =>
          column.states.includes(task.state) &&
          (!assigneeId || task.assigneeId === assigneeId),
      )
      .toSorted(
        (a, b) =>
          PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority),
      ),
  }));
}
