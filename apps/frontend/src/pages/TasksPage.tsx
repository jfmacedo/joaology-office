import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { GROUPS } from '../people/roster.ts';
import { demoTasks } from '../tasks/demoTasks.ts';
import { TaskBoard } from '../tasks/TaskBoard.tsx';

/** The board with examples, until real tasks exist (P14). */
export function TasksPage() {
  const { t, locale } = useI18n();
  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);
  const [demo, setDemo] = useState(true);
  const [assigneeId, setAssigneeId] = useState('');
  return (
    <div className="page-content tasks-page">
      <div className="demo-notice" role="note">
        {demo ? (
          <p>
            <strong>{t.tasks.demoTitle}</strong> {t.tasks.demoText}
          </p>
        ) : (
          <p>
            <strong>{t.tasks.noneTitle}</strong> {t.tasks.noneText}
          </p>
        )}
      </div>
      <div className="task-controls">
        <label>
          <input
            type="checkbox"
            checked={demo}
            onChange={({ target }) => {
              setDemo(target.checked);
            }}
          />
          {t.tasks.showDemo}
        </label>
        <label>
          {t.tasks.employee}
          <select
            value={assigneeId}
            onChange={({ target }) => {
              setAssigneeId(target.value);
            }}
          >
            <option value="">{t.tasks.everyone}</option>
            {employees.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-disabled="true">
          {t.tasks.create}
        </button>
      </div>
      <TaskBoard
        tasks={demo ? demoTasks(t) : []}
        demo={demo}
        assigneeId={assigneeId || undefined}
      />
    </div>
  );
}
