import type { DeletionPreview, DeletionTarget } from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { meetingStore } from '../meetings/meetingStore.ts';
import { deleteForGood, previewDeletion } from '../services/deletion.ts';
import { taskStore } from '../tasks/taskStore.ts';
import { PreviewDialog } from './PreviewDialog.tsx';

/** Nothing at all if there is none. */
export function NameList({
  name,
  items,
}: {
  name: string;
  items: readonly { id: string; name: string | null }[];
}) {
  const { t, format } = useI18n();
  return (
    items.length > 0 && (
      <section>
        <h3>
          {name} ({format.number(items.length)})
        </h3>
        <ul className="backup-help">
          {items.map((one) => (
            <li key={one.id}>{one.name ?? t.deletion.unreadable}</li>
          ))}
        </ul>
      </section>
    )
  );
}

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
      {lists.map(([name, items]) => (
        <NameList key={name} name={name} items={items} />
      ))}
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

/** For a task, a mission, a meeting or versions of a profile. */
export function DeletionDialog({
  title,
  target,
  onClose,
  onDeleted,
}: DeletionDialogProps) {
  const { t } = useI18n();
  const words = t.deletion;
  const [deleteFiles, setDeleteFiles] = useState(false);
  return (
    <PreviewDialog<DeletionPreview>
      title={title}
      intro={words.forGood}
      confirm={words.confirm}
      load={(csrfToken) => previewDeletion(target, csrfToken)}
      submit={({ digest }, password, csrfToken) =>
        deleteForGood({ target, digest, deleteFiles, password }, csrfToken)
      }
      canConfirm={({ running }) => !running}
      onClose={onClose}
      onDone={({ tasks, meetings }) => {
        taskStore.remove(tasks.map(({ id }) => id));
        meetingStore.remove(meetings.map(({ id }) => id));
        onDeleted();
      }}
    >
      {(preview) => (
        <>
          <DeletionFacts preview={preview} />
          {preview.files.length > 0 && (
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
          {preview.running && (
            <p className="chat-note" role="status">
              {words.running}
            </p>
          )}
        </>
      )}
    </PreviewDialog>
  );
}
