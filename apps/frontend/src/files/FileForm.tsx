import {
  cleanFileName,
  FILE_AREAS,
  FILE_ENDINGS,
  fileNameOf,
  folderOf,
  isFileArea,
  isSafePath,
  LARGEST_FILE,
  LONGEST_PATH,
  pathOf,
  readersOf,
  typeOfFile,
  type FileAccess,
  type FileArea,
  type OfficeFile,
} from '@office/shared';
import { use, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { GROUPS } from '../people/roster.ts';
import { addFile, changeFile, type FileFailure } from '../services/files.ts';
import { useTaskState } from '../tasks/taskStore.ts';
import { fileStore, useFileState, type FilePreset } from './fileStore.ts';
import { Readers } from './FileParts.tsx';

type Problem = FileFailure | 'bad_name';

/** One chosen file that isn't in the office yet. */
interface Chosen {
  /** Stays the same when sending again, so that it is added once. */
  id: string;
  content: File;
  name: string;
  problem?: Problem | undefined;
}

/** What is certain to be refused is not even sent. */
function problemOf({ content, name }: Chosen, folder: string) {
  if (!typeOfFile(name) || content.size === 0) return 'unsupported';
  if (content.size > LARGEST_FILE) return 'too_large';
  return isSafePath(pathOf(folder, name)) ? undefined : 'bad_name';
}

interface FileFormProps {
  access: FileAccess;
  /** Missing for new ones. */
  file?: OfficeFile | undefined;
  preset?: FilePreset | undefined;
  onClose: () => void;
}

/** Adds files, or changes what is known about one. */
export function FileForm({ access, file, preset, onClose }: FileFormProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const { list } = useFileState();
  const { tasks } = useTaskState();
  /** What this form is based on, also if the file changes meanwhile. */
  const [version] = useState(file?.version ?? 0);
  const [chosen, setChosen] = useState<readonly Chosen[]>([]);
  const [name, setName] = useState(file ? fileNameOf(file.path) : '');
  const [folder, setFolder] = useState(file ? folderOf(file.path) : '');
  const [area, setArea] = useState<FileArea>(
    file?.area ?? preset?.area ?? 'ceo-private',
  );
  const [owner, setOwner] = useState(file?.agentId ?? preset?.agentId ?? '');
  const [taskIds, setTaskIds] = useState<readonly string[]>(
    file?.taskIds ?? (preset?.taskId ? [preset.taskId] : []),
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>();

  const isReader = (id: string) =>
    access[area].some(({ agentId }) => agentId === id);
  const possible = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ id }) => isReader(id));
  const agentId = isReader(owner) ? owner : null;
  const readers = readersOf({ area, agentId }, access);
  // Those that it already belongs to can stay, whoever may read it.
  const offered = [...(tasks?.values() ?? [])].filter(
    ({ id, assigneeId }) =>
      readers.some((one) => one.agentId === assigneeId) ||
      file?.taskIds.includes(id),
  );
  const details = {
    area,
    agentId,
    // An old task may not be listed, but its file must stay with it.
    taskIds: taskIds.filter(
      (id) => !tasks?.has(id) || offered.some((task) => task.id === id),
    ),
  };
  const place = folder.trim().normalize('NFC');
  const folders = [
    ...new Set(list?.files.map(({ path }) => folderOf(path)).filter(Boolean)),
  ].toSorted((one, other) => one.localeCompare(other, locale));

  const saveChange = async ({ id }: OfficeFile) => {
    const path = pathOf(place, name.trim().normalize('NFC'));
    if (!isSafePath(path)) {
      setProblem('bad_name');
      return;
    }
    const answer = await changeFile(
      id,
      { version, path, ...details },
      csrfToken,
    );
    if (typeof answer === 'string') {
      setProblem(answer);
      if (answer === 'signed_out') await refresh();
      return;
    }
    await fileStore.load();
    onClose();
  };

  /** One after the other. Whatever was not added stays in the form. */
  const addAll = async () => {
    const left: Chosen[] = [];
    for (const one of chosen) {
      const { id, content } = one;
      const answer =
        problemOf(one, place) ??
        (await addFile(
          { id, path: pathOf(place, one.name), ...details },
          content,
          csrfToken,
        ));
      if (typeof answer === 'string') left.push({ ...one, problem: answer });
    }
    if (left.length < chosen.length) await fileStore.load();
    setChosen(left);
    if (left.some(({ problem }) => problem === 'signed_out')) await refresh();
    else if (left.length === 0) onClose();
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    await (file ? saveChange(file) : addAll());
    setBusy(false);
  };

  return (
    <Dialog
      title={file ? t.files.edit : t.files.add}
      className="task-dialog"
      onClose={onClose}
    >
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {file ? (
          <label>
            {t.files.name}
            <input
              type="text"
              name="name"
              required
              maxLength={LONGEST_PATH}
              value={name}
              autoFocus
              onChange={({ target }) => {
                setName(target.value);
              }}
            />
          </label>
        ) : (
          <>
            <label>
              {t.files.choose}
              <input
                type="file"
                name="files"
                multiple
                autoFocus
                accept={FILE_ENDINGS.map((ending) => `.${ending}`).join()}
                aria-describedby="file-help"
                onChange={({ target }) => {
                  setChosen(
                    [...(target.files ?? [])].map((content) => ({
                      id: crypto.randomUUID(),
                      content,
                      name: cleanFileName(content.name),
                    })),
                  );
                }}
              />
            </label>
            <p id="file-help" className="secondary">
              {t.files.kinds(format.size(LARGEST_FILE))}
            </p>
            {chosen.length > 0 && (
              <ul className="chosen-files">
                {chosen.map(({ id, name, content, problem }) => (
                  <li key={id}>
                    {name}{' '}
                    <span className="secondary">
                      {format.size(content.size)}
                    </span>
                    {problem && (
                      <span className="problem">
                        {t.files.failures[problem]}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="task-fields">
          <label>
            {t.files.area}
            <select
              name="area"
              value={area}
              onChange={({ target }) => {
                if (isFileArea(target.value)) setArea(target.value);
              }}
            >
              {FILE_AREAS.map((one) => (
                <option key={one} value={one}>
                  {t.files.areas[one]}
                </option>
              ))}
            </select>
          </label>
          {area !== 'ceo-private' && (
            <label>
              {t.files.belongsTo}
              <select
                name="agent"
                required={area === 'own-workspace'}
                value={agentId ?? ''}
                onChange={({ target }) => {
                  setOwner(target.value);
                }}
              >
                <option value="">
                  {area === 'own-workspace' ? t.tasks.choose : t.files.nobody}
                </option>
                {possible.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t.files.folderOptional}
            <input
              type="text"
              name="folder"
              list="known-folders"
              maxLength={150}
              value={folder}
              onChange={({ target }) => {
                setFolder(target.value);
              }}
            />
            <datalist id="known-folders">
              {folders.map((one) => (
                <option key={one} value={one} />
              ))}
            </datalist>
          </label>
        </div>
        {offered.length > 0 && (
          <fieldset className="file-tasks">
            <legend>{t.files.tasksOptional}</legend>
            {offered.map(({ id, title }) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={taskIds.includes(id)}
                  onChange={({ target }) => {
                    setTaskIds((before) =>
                      target.checked
                        ? [...before, id]
                        : before.filter((one) => one !== id),
                    );
                  }}
                />
                {title}
              </label>
            ))}
          </fieldset>
        )}
        <p>
          <strong>{t.files.readers}:</strong>{' '}
          <Readers file={{ area, agentId }} access={access} />
        </p>
        <p className="secondary">{t.files.notReadYet}</p>
        <div role="alert" className="problem">
          {problem
            ? t.files.failures[problem]
            : chosen.some((one) => one.problem) && t.files.someFailed}
        </div>
        <div className="confirm-actions">
          <button type="button" onClick={onClose}>
            {t.settings.cancel}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={busy || (!file && chosen.length === 0)}
          >
            {file ? t.tasks.save : busy ? t.files.adding : t.files.addNow}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
