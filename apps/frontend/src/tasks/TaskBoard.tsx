import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from '../people/Portrait.tsx';
import { findPerson } from '../people/roster.ts';
import { arrangeTasks, type CardTask } from './board.ts';
import { Deadline, planNote, taskProblemText, useNow } from './TaskParts.tsx';

interface TaskBoardProps {
  tasks: readonly CardTask[];
  /** Marks every card, because these tasks are not real. */
  demo: boolean;
  assigneeId?: string | undefined;
  onOpen?: ((id: string) => void) | undefined;
}

export function TaskBoard({ tasks, demo, assigneeId, onOpen }: TaskBoardProps) {
  const { t, format } = useI18n();
  const titles = new Map(tasks.map(({ id, title }) => [id, title]));
  const now = useNow();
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
                  <TaskCard
                    task={task}
                    whole={task.part && titles.get(task.part.parentId)}
                    demo={demo}
                    now={now}
                    onOpen={onOpen}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

interface TaskCardProps extends Pick<TaskBoardProps, 'demo' | 'onOpen'> {
  task: CardTask;
  /** The title of the task that this is a part of. */
  whole?: string | undefined;
  now: number;
}

function TaskCard({ task, whole, demo, now, onOpen }: TaskCardProps) {
  const { t, locale } = useI18n();
  const { id, title, description, assigneeId, priority, state, dueAt } = task;
  const reason = taskProblemText(t, task) ?? planNote(t, task);
  const assignee = findPerson(assigneeId, locale);
  return (
    <article className="task" data-state={state}>
      <p className="task-tags">
        {demo && <span className="demo-tag">{t.demo}</span>}
        <span className="task-state">{t.tasks.states[state]}</span>
      </p>
      <h3>
        {demo ? (
          title
        ) : (
          <button
            type="button"
            className="task-title"
            aria-haspopup="dialog"
            onClick={() => {
              onOpen?.(id);
            }}
          >
            {title}
          </button>
        )}
      </h3>
      {whole && (
        <p className="secondary task-description">
          {t.tasks.plan.partOf(whole)}
        </p>
      )}
      {description && (
        <p className="secondary task-description">{description}</p>
      )}
      {reason && <p>{reason}</p>}
      {dueAt !== undefined && <Deadline task={{ state, dueAt }} now={now} />}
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
