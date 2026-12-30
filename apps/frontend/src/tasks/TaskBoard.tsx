import { Portrait } from '../people/Portrait.tsx';
import { findPerson } from '../people/roster.ts';
import {
  arrangeTasks,
  TASK_STATES,
  type Priority,
  type Task,
} from './board.ts';

const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
};

interface TaskBoardProps {
  tasks: readonly Task[];
  /** Marks every card, because these tasks are not real. */
  demo: boolean;
  assigneeId?: string | undefined;
}

export function TaskBoard({ tasks, demo, assigneeId }: TaskBoardProps) {
  return (
    <div className="board">
      {arrangeTasks(tasks, assigneeId).map(({ id, title, empty, tasks }) => (
        <section key={id} className="column" aria-labelledby={`column-${id}`}>
          <h2 id={`column-${id}`}>
            {title}
            <span className="count">
              {tasks.length}
              <span className="visually-hidden">
                {demo ? ' demo tasks' : ' tasks'}
              </span>
            </span>
          </h2>
          {tasks.length === 0 ? (
            <p className="empty">{empty}</p>
          ) : (
            <ul>
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskCard task={task} demo={demo} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function TaskCard({ task, demo }: { task: Task; demo: boolean }) {
  const { title, description, assigneeId, priority, state } = task;
  const assignee = findPerson(assigneeId);
  return (
    <article className="task" data-state={state}>
      <p className="task-tags">
        {demo && <span className="demo-tag">Demo</span>}
        <span className="task-state">{TASK_STATES[state]}</span>
      </p>
      <h3>{title}</h3>
      <p className="secondary">{description}</p>
      <div className="task-footer">
        {assignee && (
          <span className="assignee">
            <Portrait avatarId={assignee.avatarId} size="small" />
            {assignee.name}
          </span>
        )}
        <span className="secondary">{PRIORITY_LABELS[priority]}</span>
      </div>
    </article>
  );
}
