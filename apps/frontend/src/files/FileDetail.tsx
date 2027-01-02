import {
  fileNameOf,
  folderOf,
  isTextType,
  type FileAccess,
  type OfficeFile,
} from '@office/shared';
import { use, useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import {
  deleteFile,
  loadContent,
  type FileFailure,
} from '../services/files.ts';
import { openTasks, useTaskState } from '../tasks/taskStore.ts';
import {
  decodeText,
  LARGEST_PREVIEW,
  LONGEST_PREVIEW,
  pictureTypeOf,
  saveToComputer,
} from './content.ts';
import { fileStore } from './fileStore.ts';
import { Origin, Readers } from './FileParts.tsx';

type Shown = { text: string } | { picture: string } | { failure: FileFailure };

/** Text and pictures. Never a page, so nothing in a file can run. */
function Preview({ file }: { file: OfficeFile }) {
  const { t } = useI18n();
  const { id, type, size, path } = file;
  const [shown, setShown] = useState<Shown>();
  const [unreadable, setUnreadable] = useState(false);
  const pictureType = pictureTypeOf(type);
  const possible =
    size <= LARGEST_PREVIEW && (isTextType(type) || pictureType !== undefined);

  useEffect(() => {
    if (!possible) return;
    let left = false;
    let address: string | undefined;
    void loadContent(id).then(async (content) => {
      if (typeof content === 'string') {
        if (!left) setShown({ failure: content });
        return;
      }
      const bytes = await content.arrayBuffer();
      if (left) return;
      if (pictureType) {
        address = URL.createObjectURL(new Blob([bytes], { type: pictureType }));
        setShown({ picture: address });
      } else setShown({ text: decodeText(bytes) });
    });
    return () => {
      left = true;
      if (address) URL.revokeObjectURL(address);
    };
  }, [id, possible, pictureType]);

  if (!possible || unreadable) {
    return <p className="secondary">{t.files.noPreview}</p>;
  }
  if (!shown) return <p className="secondary">{t.files.loading}</p>;
  if ('failure' in shown) {
    return (
      <p role="alert" className="problem">
        {t.files.failures[shown.failure]}
      </p>
    );
  }
  if ('picture' in shown) {
    return (
      <img
        className="file-picture"
        src={shown.picture}
        alt={fileNameOf(path)}
        onError={() => {
          setUnreadable(true);
        }}
      />
    );
  }
  return (
    <>
      <pre
        className="task-result file-text"
        tabIndex={0}
        role="region"
        aria-label={t.files.preview}
      >
        {shown.text.slice(0, LONGEST_PREVIEW)}
      </pre>
      {shown.text.length > LONGEST_PREVIEW && (
        <p className="secondary">{t.files.onlyStart}</p>
      )}
    </>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

interface FileDetailProps {
  file: OfficeFile;
  access: FileAccess;
  onEdit: () => void;
  onClose: () => void;
}

/** Everything about one file, and what the CEO can do with it. */
export function FileDetail({ file, access, onEdit, onClose }: FileDetailProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const { tasks } = useTaskState();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<FileFailure>();
  const { id, path, area, agentId, size, taskIds, createdAt } = file;
  const name = fileNameOf(path);

  /** Whether it has worked. */
  const check = async (answer: unknown): Promise<boolean> => {
    setBusy(false);
    if (typeof answer !== 'string') return true;
    setFailure(answer as FileFailure);
    if (answer === 'signed_out') await refresh();
    return false;
  };

  const save = async () => {
    setBusy(true);
    setFailure(undefined);
    const content = await loadContent(id);
    if ((await check(content)) && content instanceof Blob) {
      saveToComputer(content, name);
    }
  };

  const remove = async () => {
    setBusy(true);
    if (!(await check(await deleteFile(id, csrfToken)))) return;
    onClose();
    await fileStore.load();
  };

  return (
    <Dialog title={name} className="task-dialog" onClose={onClose}>
      <div className="task-detail">
        <Preview file={file} />
        <dl className="facts file-facts">
          <Fact name={t.files.area}>{t.files.areas[area]}</Fact>
          <Fact name={t.files.readers}>
            <Readers file={file} access={access} />
          </Fact>
          {agentId && (
            <Fact name={t.files.belongsTo}>
              {findPerson(agentId, locale)?.name ?? agentId}
            </Fact>
          )}
          {folderOf(path) && (
            <Fact name={t.files.folder}>{folderOf(path)}</Fact>
          )}
          {taskIds.length > 0 && (
            <Fact name={t.files.tasks}>
              <ul>
                {taskIds.map((taskId) => (
                  <li key={taskId}>
                    <button
                      type="button"
                      className="task-title"
                      onClick={() => {
                        onClose();
                        openTasks({ dialog: { kind: 'task', id: taskId } });
                      }}
                    >
                      {tasks?.get(taskId)?.title ?? t.tasks.unnamed}
                    </button>
                  </li>
                ))}
              </ul>
            </Fact>
          )}
          <Fact name={t.files.origin}>
            <Origin file={file} />
          </Fact>
          <Fact name={t.files.size}>{format.size(size)}</Fact>
          <Fact name={t.files.addedAt}>
            <time dateTime={new Date(createdAt).toISOString()}>
              {format.shortDateTime(new Date(createdAt))}
            </time>
          </Fact>
        </dl>
        <p className="secondary">{t.files.notReadYet}</p>
        {confirming && <p role="status">{t.files.removeHelp}</p>}
      </div>
      <div role="alert" className="problem">
        {failure && t.files.failures[failure]}
      </div>
      <div className="confirm-actions">
        <button type="button" autoFocus onClick={onClose}>
          {t.tasks.close}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (confirming) void remove();
            else setConfirming(true);
          }}
        >
          {confirming ? t.chat.confirmRemove : t.files.remove}
        </button>
        <button type="button" onClick={onEdit}>
          {t.files.edit}
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => {
            void save();
          }}
        >
          {t.files.save}
        </button>
      </div>
    </Dialog>
  );
}
