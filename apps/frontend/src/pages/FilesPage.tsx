import {
  FILE_AREAS,
  fileNameOf,
  folderOf,
  isFileArea,
  type OfficeFile,
} from '@office/shared';
import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { FileDetail } from '../files/FileDetail.tsx';
import { FileForm } from '../files/FileForm.tsx';
import { fileStore, useFileState } from '../files/fileStore.ts';
import { plain } from '../files/plain.ts';
import { useI18n } from '../i18n/I18n.ts';
import { MemoriesPart } from '../memories/MemoriesPart.tsx';
import { findPerson, GROUPS } from '../people/roster.ts';

const close = () => {
  fileStore.show({ dialog: undefined });
};

export function FileTable({ files }: { files: readonly OfficeFile[] }) {
  const { t, locale, format } = useI18n();
  return (
    <div className="card file-table">
      <table>
        <thead>
          <tr>
            <th scope="col">{t.files.name}</th>
            <th scope="col">{t.files.area}</th>
            <th scope="col">{t.files.belongsTo}</th>
            <th scope="col">{t.files.size}</th>
            <th scope="col">{t.files.addedAt}</th>
          </tr>
        </thead>
        <tbody>
          {files.map(
            ({ id, path, area, agentId, size, createdAt, generated }) => (
              <tr key={id}>
                <th scope="row">
                  <div className="file-name">
                    {' '}
                    <Icon name="document" />
                    <span>
                      {folderOf(path) && (
                        <span className="secondary">{folderOf(path)}/</span>
                      )}
                      <button
                        type="button"
                        className="task-title"
                        onClick={() => {
                          fileStore.show({ dialog: { kind: 'file', id } });
                        }}
                      >
                        {fileNameOf(path)}
                      </button>
                      {generated && (
                        <>
                          {' '}
                          <span className="badge">{t.files.byAiShort}</span>
                        </>
                      )}
                    </span>
                  </div>{' '}
                </th>
                <td>{t.files.areas[area]}</td>
                <td>
                  {agentId
                    ? (findPerson(agentId, locale)?.name ?? agentId)
                    : t.files.you}
                </td>
                <td>{format.size(size)}</td>
                <td>
                  <time dateTime={new Date(createdAt).toISOString()}>
                    {format.shortDateTime(new Date(createdAt))}
                  </time>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

/** The files of the CEO, and what the employees remember. */
export function FilesPage() {
  const { t } = useI18n();
  const { part } = useFileState().view;
  return (
    <div className="page-content tasks-page">
      <div className="view-switch" role="group" aria-label={t.memories.parts}>
        {(['files', 'memories'] as const).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={part === one}
            onClick={() => {
              fileStore.show({ part: one });
            }}
          >
            {t[one].title}
          </button>
        ))}
      </div>
      {part === 'files' ? <FilesPart /> : <MemoriesPart />}
    </div>
  );
}

/** The CEO's files, which the backend keeps encrypted. */
function FilesPart() {
  const { t, locale, format } = useI18n();
  const { list, current, view } = useFileState();
  const { area, agentId, dialog } = view;
  const [search, setSearch] = useState('');
  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);
  const files = list?.files ?? [];
  const shown = files.filter(
    (file) =>
      (!area || file.area === area) &&
      (!agentId || file.agentId === agentId) &&
      plain(file.path).includes(plain(search.trim())),
  );
  const open =
    dialog && dialog.kind !== 'new'
      ? files.find(({ id }) => id === dialog.id)
      : undefined;
  const notice = !current
    ? ([t.tasks.unknownTitle, t.tasks.unknownText] as const)
    : files.length === 0 && ([t.files.noneTitle, t.files.noneText] as const);
  return (
    <>
      {notice && (
        <div className="demo-notice" role="note">
          <p>
            <strong>{notice[0]}</strong> {notice[1]}
          </p>
        </div>
      )}
      <div className="task-controls">
        <label>
          {t.files.search}{' '}
          <input
            type="search"
            value={search}
            onChange={({ target }) => {
              setSearch(target.value);
            }}
          />
        </label>
        <label>
          {t.files.area}{' '}
          <select
            value={area}
            onChange={({ target }) => {
              fileStore.show({
                area: isFileArea(target.value) ? target.value : '',
              });
            }}
          >
            <option value="">{t.files.allAreas}</option>
            {FILE_AREAS.map((one) => (
              <option key={one} value={one}>
                {t.files.areas[one]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.files.belongsTo}{' '}
          <select
            value={agentId}
            onChange={({ target }) => {
              fileStore.show({ agentId: target.value });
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
          disabled={!list}
          onClick={() => {
            fileStore.show({ dialog: { kind: 'new' } });
          }}
        >
          {t.files.add}
        </button>
      </div>
      {shown.length > 0 && <FileTable files={shown} />}
      {files.length > 0 && (
        <p className="secondary" role="status">
          {t.files.shown(
            format.number(shown.length),
            format.number(files.length),
          )}
        </p>
      )}
      {list && dialog?.kind === 'new' && (
        <FileForm access={list.access} preset={dialog.preset} onClose={close} />
      )}
      {list && dialog?.kind === 'file' && open && (
        <FileDetail
          key={open.id}
          file={open}
          access={list.access}
          onEdit={() => {
            fileStore.show({ dialog: { kind: 'edit', id: open.id } });
          }}
          onClose={close}
        />
      )}
      {list && dialog?.kind === 'edit' && open && (
        <FileForm
          key={open.id}
          access={list.access}
          file={open}
          onClose={close}
        />
      )}
    </>
  );
}
