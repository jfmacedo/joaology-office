import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from '../people/Portrait.tsx';
import { findPerson } from '../people/roster.ts';
import { arrangeTasks, type Task } from './board.ts';

interface TaskBoardProps {
  tasks: readonly Task[];
  /** Marks every card, because these tasks are not real. */
  demo: boolean;
  assigneeId?: string | undefined;
}

export function TaskBoard({ tasks, demo, assigneeId }: TaskBoardProps) {
  const { t, format } = useI18n();
  return (
    <div className="board">
      {arrangeTasks(tasks, assigneeId).map(({ id, tasks }) => (
        <section key={id} className="column" aria-labelledby={`column-${id}`}>
          <h2 id={`column-${id}`}>
            {t.tasks.columns[id].title}
            <span className="count">
              {format.number(tasks.length)}
              <span className="visually-hidden">
                {' '}
                {demo ? t.tasks.demoCount : t.tasks.count}
              </span>
            </span>
          </h2>
          {tasks.length === 0 ? (
            <p className="empty">{t.tasks.columns[id].empty}</p>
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
  const { t, locale } = useI18n();
  const { title, description, assigneeId, priority, state } = task;
  const assignee = findPerson(assigneeId, locale);
  return (
    <article className="task" data-state={state}>
      <p className="task-tags">
        {demo && <span className="demo-tag">{t.demo}</span>}
        <span className="task-state">{t.tasks.states[state]}</span>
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
        <span className="secondary">{t.tasks.priorities[priority]}</span>
      </div>
    </article>
  );
}
