/** The states of the specification, section 8. Their names are translated. */
export const TASK_STATES = [
  'draft',
  'queued',
  'running',
  'waiting_dependency',
  'waiting_input',
  'awaiting_approval',
  'completed',
  'failed',
  'cancelled',
] as const;

export type TaskState = (typeof TASK_STATES)[number];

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
  id: 'planned' | 'running' | 'waiting' | 'completed' | 'stopped';
  states: readonly TaskState[];
}

/** Failed work has its own column, so it never looks completed. */
export const COLUMNS: readonly Column[] = [
  {
    id: 'planned',
    states: ['draft', 'queued'],
  },
  {
    id: 'running',
    states: ['running'],
  },
  {
    id: 'waiting',
    states: ['waiting_dependency', 'waiting_input', 'awaiting_approval'],
  },
  {
    id: 'completed',
    states: ['completed'],
  },
  {
    id: 'stopped',
    states: ['failed', 'cancelled'],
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
