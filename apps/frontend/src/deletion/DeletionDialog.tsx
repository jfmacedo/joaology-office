import type { DeletionPreview, DeletionTarget } from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { meetingStore } from '../meetings/meetingStore.ts';
import {
  deleteForGood,
  previewDeletion,
  type DeletionFailure,
} from '../services/deletion.ts';
import { taskStore } from '../tasks/taskStore.ts';

/** Everything that goes, what stays, and where it can still be found. */
export function DeletionFacts({ preview }: { preview: DeletionPreview }) {
  const { t, format } = useI18n();
  const words = t.deletion;
  const { tasks, meetings, files, memories, approvals, versions } = preview;
  const lists = [
    [words.tasks, tasks],
    [words.meetings, meetings],
    [words.files, files],
  ] as const;
  return (
    <>
      {lists.map(
        ([name, items]) =>
          items.length > 0 && (
            <section key={name}>
              <h3>
                {name} ({format.number(items.length)})
              </h3>
              <ul className="backup-help">
                {items.map((one) => (
                  <li key={one.id}>{one.name ?? words.unreadable}</li>
                ))}
              </ul>
            </section>
          ),
      )}
      {versions.length > 0 && (
        <p>
          {words.versions(versions.map((one) => format.number(one)).join(', '))}
        </p>
      )}
      <ul className="backup-help">
        {approvals > 0 && <li>{words.approvals(format.number(approvals))}</li>}
        {memories > 0 && <li>{words.memories(format.number(memories))}</li>}
        <li>{words.backups}</li>
        <li>{words.outside}</li>
      </ul>
    </>
  );
}

interface DeletionDialogProps {
  title: string;
  target: DeletionTarget;
  onClose: () => void;
  /** After it was deleted. */
  onDeleted: () => void;
}

/** Shows exactly what would go, and asks for the password before it does. */
export function DeletionDialog({
  title,
  target,
  onClose,
  onDeleted,
}: DeletionDialogProps) {
  const { t } = useI18n();
  const words = t.deletion;
  const { csrfToken, refresh } = use(SessionContext);
  const [preview, setPreview] = useState<DeletionPreview>();
  const [round, setRound] = useState(0);
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<DeletionFailure>();

  const fail = (reason: DeletionFailure) => {
    setFailure(reason);
    if (reason === 'signed_out') void refresh();
  };

  useEffect(() => {
    let left = false;
    void previewDeletion(target, csrfToken).then((answer) => {
      if (left) return;
      if (typeof answer === 'string') {
        setPreview(undefined);
        fail(answer);
      } else setPreview(answer);
    });
    return () => {
      left = true;
    };
    // Only when asked for, so that nothing changes while it is being read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setPreview(undefined);
    setRound((before) => before + 1);
  };

  const remove = async ({ digest, tasks, meetings }: DeletionPreview) => {
    setBusy(true);
    setFailure(undefined);
    const request = { target, digest, deleteFiles, password };
    const refused = await deleteForGood(request, csrfToken);
    setBusy(false);
    setPassword('');
    if (refused) {
      fail(refused);
      // What is shown has to be true when the CEO decides again.
      if (refused === 'outdated' || refused === 'running') again();
      return;
    }
    taskStore.remove(tasks.map(({ id }) => id));
    meetingStore.remove(meetings.map(({ id }) => id));
    onDeleted();
  };

  const ready = preview && !preview.running && password !== '' && !busy;
  return (
    <Dialog title={title} className="task-dialog" onClose={onClose}>
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) void remove(preview);
        }}
      >
        <p>{words.forGood}</p>
        {preview && <DeletionFacts preview={preview} />}
        {!preview && !failure && <p role="status">{t.security.loading}</p>}
        {preview && preview.files.length > 0 && (
          <>
            <label className="task-choice">
              <input
                type="checkbox"
                name="delete-files"
                checked={deleteFiles}
                aria-describedby="delete-files-help"
                onChange={({ target: box }) => {
                  setDeleteFiles(box.checked);
                }}
              />
              {words.deleteFiles}
            </label>
            <p className="secondary" id="delete-files-help">
              {deleteFiles ? words.filesGo : words.filesStay}
            </p>
          </>
        )}
        {preview?.running ? (
          <p className="chat-note" role="status">
            {words.running}
          </p>
        ) : (
          preview && (
            <label>
              {t.backups.password}
              <input
                type="password"
                name="deletion-password"
                autoComplete="current-password"
                value={password}
                onChange={({ target: field }) => {
                  setPassword(field.value);
                }}
              />
            </label>
          )
        )}
        <div role="alert" className="problem">
          {failure && words.failures[failure]}
        </div>
        <div className="confirm-actions">
          <button type="button" autoFocus onClick={onClose}>
            {t.settings.cancel}
          </button>
          {(preview?.running || (!preview && failure)) && (
            <button
              type="button"
              onClick={() => {
                setFailure(undefined);
                again();
              }}
            >
              {words.again}
            </button>
          )}
          {preview && !preview.running && (
            <button type="submit" className="primary" disabled={!ready}>
              {words.confirm}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
