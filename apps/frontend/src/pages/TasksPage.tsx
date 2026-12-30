import { useState } from 'react';
import { GROUPS } from '../people/roster.ts';
import { DEMO_TASKS } from '../tasks/demoTasks.ts';
import { TaskBoard } from '../tasks/TaskBoard.tsx';

const EMPLOYEES = GROUPS.flatMap(({ people }) => people).filter(
  ({ isCeo }) => !isCeo,
);

/** The board with examples, until real tasks exist (P14). */
export function TasksPage() {
  const [demo, setDemo] = useState(true);
  const [assigneeId, setAssigneeId] = useState('');
  return (
    <div className="page-content tasks-page">
      <div className="demo-notice" role="note">
        {demo ? (
          <p>
            <strong>Demo data.</strong> These tasks are invented. Nobody is
            working on them, and they are not counted anywhere else.
          </p>
        ) : (
          <p>
            <strong>No tasks yet.</strong> Creating and running real tasks is
            planned.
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
          Show demo tasks
        </label>
        <label>
          Employee
          <select
            value={assigneeId}
            onChange={({ target }) => {
              setAssigneeId(target.value);
            }}
          >
            <option value="">Everyone</option>
            {EMPLOYEES.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-disabled="true">
          New task (planned)
        </button>
      </div>
      <TaskBoard
        tasks={demo ? DEMO_TASKS : []}
        demo={demo}
        assigneeId={assigneeId || undefined}
      />
    </div>
  );
}
