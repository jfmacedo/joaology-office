import { PRIORITIES, type Task, type TaskState } from '@office/shared';

/** What a card shows. Demo tasks have no more than this. */
export type CardTask = Pick<
  Task,
  'id' | 'title' | 'description' | 'assigneeId' | 'priority' | 'state'
> &
  Partial<Task>;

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

const isFinished = ({ state }: CardTask) =>
  state === 'completed' || state === 'failed' || state === 'cancelled';

/**
 * The tasks of each column. The most important ones come first, and of the
 * finished ones the latest.
 */
export function arrangeTasks(
  tasks: readonly CardTask[],
  assigneeId?: string,
): (Column & { tasks: readonly CardTask[] })[] {
  return COLUMNS.map((column) => ({
    ...column,
    tasks: tasks
      .filter(
        (task) =>
          column.states.includes(task.state) &&
          (!assigneeId || task.assigneeId === assigneeId),
      )
      .toSorted((a, b) =>
        isFinished(a) && isFinished(b)
          ? (b.updatedAt ?? 0) - (a.updatedAt ?? 0)
          : PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
            (a.createdAt ?? 0) - (b.createdAt ?? 0),
      ),
  }));
}
