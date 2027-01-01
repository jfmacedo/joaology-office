import {
  canEdit,
  cleanFileName,
  fileNameOf,
  readersOf,
  type Task,
  type TaskExecution,
} from '@office/shared';
import { use, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { addResultFile, type FileFailure } from '../services/files.ts';
import { fileStore, filesOf, openFiles, useFileState } from './fileStore.ts';

/** Another attempt has another result, so it gets another name. */
const resultName = (title: string, attempt: number) =>
  cleanFileName(`${title}${attempt > 1 ? ` (${String(attempt)})` : ''}.md`);

interface TaskFilesProps {
  task: Task;
  /** The attempt whose text is shown, if there is one. */
  execution: TaskExecution | undefined;
  /** Before another page opens. */
  onLeave: () => void;
}

/** The files of a task, and a way to keep its result as one. */
export function TaskFiles({ task, execution, onLeave }: TaskFilesProps) {
  const { t, locale } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const { list } = useFileState();
  /** Stays the same when sending again, so that only one is added. */
  const [id] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FileFailure>();
  if (!list) return null;
  const name = findPerson(task.assigneeId, locale)?.name ?? '';
  const files = filesOf(list, task.id);
  const path = execution && resultName(task.title, execution.attempt);
  const isKept = list.files.some(
    (file) =>
      file.generated &&
      file.path === path &&
      file.agentId === execution?.agentId,
  );
  const isHidden = files.some(
    (file) =>
      !readersOf(file, list.access).some(
        ({ agentId }) => agentId === task.assigneeId,
      ),
  );

  const keep = async (attempt: number, path: string) => {
    setBusy(true);
    const answer = await addResultFile(
      { id, taskId: task.id, attempt, path },
      csrfToken,
    );
    setBusy(false);
    setFailure(typeof answer === 'string' ? answer : undefined);
    if (answer === 'signed_out') await refresh();
    else await fileStore.load();
  };

  return (
    <section>
      <h3>{t.files.title}</h3>
      {task.files && (
        <>
          <p className="secondary">{t.files.attach.reads(name)}</p>
          <ul className="file-links">
            {task.files.map((id, position) => (
              <li key={id ?? position}>
                {list.files.find((file) => file.id === id)?.path ??
                  t.files.attach.deleted}
              </li>
            ))}
          </ul>
        </>
      )}
      {files.length > 0 && (
        <ul className="file-links">
          {files.map((file) => (
            <li key={file.id}>
              <button
                type="button"
                className="task-title"
                onClick={() => {
                  onLeave();
                  openFiles({ dialog: { kind: 'file', id: file.id } });
                }}
              >
                {fileNameOf(file.path)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {isHidden && <p className="secondary">{t.files.hiddenFrom(name)}</p>}
      {canEdit(task) && !task.coordinate && (
        <p className="secondary">{t.files.belongsOnly}</p>
      )}
      <div role="alert" className="problem">
        {failure && t.files.failures[failure]}
      </div>
      <div className="file-actions">
        {execution && path && !isKept && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void keep(execution.attempt, path);
            }}
          >
            {t.files.keepResult}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onLeave();
            openFiles({
              dialog: {
                kind: 'new',
                preset: {
                  area: 'own-workspace',
                  agentId: task.assigneeId,
                  taskId: task.id,
                },
              },
            });
          }}
        >
          {t.files.add}
        </button>
      </div>
    </section>
  );
}
