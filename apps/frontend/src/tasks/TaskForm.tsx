import {
  LONGEST_DESCRIPTION,
  LONGEST_TITLE,
  PRIORITIES,
  type AiSettingsView,
  type Delegates,
  type ModelChoice,
  type Task,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { usualFor } from '../employees/ModelForm.tsx';
import { ModelSelect } from '../employees/ModelSelect.tsx';
import { FilePicker } from '../files/FilePicker.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { GROUPS } from '../people/roster.ts';
import { loadAiSettings } from '../services/employees.ts';
import {
  addTask,
  changeTask,
  loadDelegates,
  type TaskFailure,
} from '../services/tasks.ts';
import { fromDateField, toDateField } from './dates.ts';
import { taskStore } from './taskStore.ts';

interface TaskFormProps {
  /** Missing for a new one. */
  task?: Task | undefined;
  assigneeId?: string | undefined;
  onClose: () => void;
}

/** Adds a task, or changes one that isn't running. */
export function TaskForm({ task, assigneeId = '', onClose }: TaskFormProps) {
  const { t, locale } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const paused = useControl()?.paused === true;
  /** Stays the same when sending again, so that only one task is added. */
  const [id] = useState(() => crypto.randomUUID());
  /** What this form is based on, also if the task changes meanwhile. */
  const [version] = useState(task?.version ?? 0);
  const [content, setContent] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    assigneeId: task?.assigneeId ?? assigneeId,
    priority: task?.priority ?? 'medium',
    due: toDateField(task?.dueAt ?? null),
    coordinate: task?.coordinate === true,
  });
  const [model, setModel] = useState<ModelChoice | undefined>(
    task?.model ?? undefined,
  );
  /** Without one that was deleted. */
  const [files, setFiles] = useState<readonly string[]>(
    task?.files?.filter((one) => one !== null) ?? [],
  );
  /** Missing while nobody knows which models there are. */
  const [models, setModels] = useState<AiSettingsView>();
  /** Missing until the backend has said who can plan with whom. */
  const [delegates, setDelegates] = useState<readonly Delegates[]>();
  useEffect(() => {
    let left = false;
    void loadDelegates().then((answer) => {
      if (!left) setDelegates(answer);
    });
    void loadAiSettings().then((answer) => {
      if (!left && typeof answer !== 'string') setModels(answer);
    });
    return () => {
      left = true;
    };
  }, []);
  // A part that is given texts of others can't be divided.
  const canPlan =
    delegates &&
    !task?.part?.needs &&
    delegates.some(({ agentId }) => agentId === content.assigneeId);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<TaskFailure>();
  const change = (part: Partial<typeof content>) => {
    setContent((before) => ({ ...before, ...part }));
  };
  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);

  const save = async (start: boolean) => {
    if (busy) return;
    setBusy(true);
    const { due, ...others } = content;
    const coordinate =
      others.coordinate && canPlan !== false && files.length === 0;
    const texts = {
      ...others,
      coordinate,
      dueAt: fromDateField(due),
      model: model ?? null,
      // Otherwise they stay as they are, also if somebody has lost the access.
      ...(JSON.stringify(files) !== JSON.stringify(task?.files ?? []) && {
        files,
      }),
    };
    const answer = await (task
      ? changeTask(task.id, { ...texts, version }, csrfToken)
      : addTask({ ...texts, id, language: locale, start }, csrfToken));
    setBusy(false);
    if (typeof answer === 'string') {
      setFailure(answer);
      if (answer === 'signed_out') await refresh();
      return;
    }
    taskStore.apply(answer);
    onClose();
  };

  return (
    <Dialog
      title={task ? t.tasks.edit : t.tasks.create}
      className="task-dialog"
      onClose={onClose}
    >
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save(!paused);
        }}
      >
        <label>
          {t.tasks.title}
          <input
            type="text"
            name="title"
            required
            pattern=".*\S.*"
            maxLength={LONGEST_TITLE}
            value={content.title}
            autoFocus
            onChange={({ target }) => {
              change({ title: target.value });
            }}
          />
        </label>
        <label>
          {t.tasks.description}
          <textarea
            name="description"
            rows={5}
            maxLength={LONGEST_DESCRIPTION}
            value={content.description}
            onChange={({ target }) => {
              change({ description: target.value });
            }}
          />
        </label>
        <div className="task-fields">
          <label>
            {t.tasks.employee}
            <select
              name="assignee"
              required
              value={content.assigneeId}
              onChange={({ target }) => {
                change({ assigneeId: target.value });
              }}
            >
              <option value="">{t.tasks.choose}</option>
              {employees.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.tasks.priority}
            <select
              name="priority"
              value={content.priority}
              onChange={({ target }) => {
                const priority = PRIORITIES.find((one) => one === target.value);
                if (priority) change({ priority });
              }}
            >
              {PRIORITIES.map((one) => (
                <option key={one} value={one}>
                  {t.tasks.priorities[one]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.tasks.deadlineOptional}
            <input
              type="datetime-local"
              name="due"
              max="2100-12-31T23:59"
              value={content.due}
              onChange={({ target }) => {
                change({ due: target.value });
              }}
            />
          </label>
        </div>
        {models && (
          <ModelSelect
            label={t.employee.models.forTask}
            name="model"
            value={model}
            providers={models.providers}
            usual={t.employee.models.usual(
              usualFor(models, content.assigneeId, content.coordinate),
            )}
            onChange={setModel}
          />
        )}
        {!(canPlan && content.coordinate && files.length === 0) && (
          <fieldset className="file-choice">
            <legend>{t.files.attach.title}</legend>
            <FilePicker
              agentId={content.assigneeId}
              value={files}
              onChange={setFiles}
              withApproval
            />
          </fieldset>
        )}
        {canPlan && (
          <label className="task-choice">
            <input
              type="checkbox"
              name="coordinate"
              checked={content.coordinate && files.length === 0}
              disabled={files.length > 0}
              aria-describedby="coordinate-help"
              onChange={({ target }) => {
                change({ coordinate: target.checked });
              }}
            />
            {t.tasks.plan.choose}
          </label>
        )}
        <p className="secondary" id="coordinate-help">
          {canPlan && files.length > 0
            ? t.tasks.plan.noFiles
            : canPlan && content.coordinate
              ? t.tasks.plan.chooseHelp
              : t.tasks.onlyText}
        </p>
        {paused && !task && <p className="secondary">{t.tasks.pausedHelp}</p>}
        <div role="alert" className="problem">
          {failure && t.tasks.failures[failure]}
        </div>
        <div className="confirm-actions">
          <button type="button" onClick={onClose}>
            {t.settings.cancel}
          </button>
          {!task && !paused && (
            <button
              type="button"
              disabled={busy}
              onClick={({ currentTarget }) => {
                if (currentTarget.form?.reportValidity()) void save(false);
              }}
            >
              {t.tasks.saveDraft}
            </button>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {task ? t.tasks.save : paused ? t.tasks.saveDraft : t.tasks.start}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
