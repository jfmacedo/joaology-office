import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { GROUPS } from '../people/roster.ts';
import { demoTasks } from '../tasks/demoTasks.ts';
import { TaskBoard } from '../tasks/TaskBoard.tsx';
import { TaskDetail } from '../tasks/TaskDetail.tsx';
import { TaskForm } from '../tasks/TaskForm.tsx';
import { taskStore, useTaskState } from '../tasks/taskStore.ts';

const close = () => {
  taskStore.show({ dialog: undefined });
};

/** The CEO's tasks, or labelled examples in their place. Never both. */
export function TasksPage() {
  const { t, locale } = useI18n();
  const { tasks, older, current, view } = useTaskState();
  const { demo, assigneeId, dialog } = view;
  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);
  const shown =
    dialog && dialog.kind !== 'new' ? tasks?.get(dialog.id) : undefined;
  const notice = demo
    ? ([t.tasks.demoTitle, t.tasks.demoText] as const)
    : !current
      ? ([t.tasks.unknownTitle, t.tasks.unknownText] as const)
      : tasks?.size === 0 && ([t.tasks.noneTitle, t.tasks.noneText] as const);
  return (
    <div className="page-content tasks-page">
      {notice && (
        <div className="demo-notice" role="note">
          <p>
            <strong>{notice[0]}</strong> {notice[1]}
          </p>
        </div>
      )}
      <div className="task-controls">
        <label>
          <input
            type="checkbox"
            checked={demo}
            onChange={({ target }) => {
              taskStore.show({ demo: target.checked });
            }}
          />
          {t.tasks.showDemo}
        </label>
        <label>
          {t.tasks.employee}
          <select
            value={assigneeId}
            onChange={({ target }) => {
              taskStore.show({ assigneeId: target.value });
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
        <button
          type="button"
          onClick={() => {
            taskStore.show({ demo: false, dialog: { kind: 'new' } });
          }}
        >
          {t.tasks.create}
        </button>
      </div>
      <TaskBoard
        tasks={demo ? demoTasks(t) : [...(tasks?.values() ?? [])]}
        demo={demo}
        assigneeId={assigneeId || undefined}
        onOpen={(id) => {
          taskStore.show({ dialog: { kind: 'task', id } });
        }}
      />
      {!demo && older !== undefined && <OlderTasks />}
      {dialog?.kind === 'new' && (
        <TaskForm assigneeId={assigneeId} onClose={close} />
      )}
      {dialog?.kind === 'task' && shown && (
        <TaskDetail
          key={shown.id}
          task={shown}
          onEdit={() => {
            taskStore.show({ dialog: { kind: 'edit', id: shown.id } });
          }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'edit' && shown && (
        <TaskForm key={shown.id} task={shown} onClose={close} />
      )}
    </div>
  );
}

function OlderTasks() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="task-controls">
      <button
        type="button"
        aria-disabled={busy}
        onClick={() => {
          if (busy) return;
          setBusy(true);
          void taskStore.loadOlder().then((failure) => {
            setBusy(false);
            setFailed(failure !== undefined);
          });
        }}
      >
        {t.tasks.showOlder}
      </button>
      <p role="alert" className="problem">
        {failed && t.security.failures.unreachable}
      </p>
    </div>
  );
}
