import {
  canAttach,
  FILE_AREAS,
  MOST_ATTACHED,
  LONGEST_ATTACHED,
  type UsedFile,
} from '@office/shared';
import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { useFileState } from './fileStore.ts';

interface FilePickerProps {
  /** Who will read them. Empty until somebody is chosen. */
  agentId: string;
  value: readonly string[];
  onChange: (ids: readonly string[]) => void;
  /** Also files for which the employee has to ask each time. */
  withApproval?: boolean;
}

/**
 * Attaches files that the employee may read now. The backend checks them again
 * each time they are read.
 */
export function FilePicker({
  agentId,
  value,
  onChange,
  withApproval = false,
}: FilePickerProps) {
  const { t, locale, format } = useI18n();
  const { list } = useFileState();
  const [wanted, setWanted] = useState('');
  const name = findPerson(agentId, locale)?.name;
  if (!list || name === undefined) {
    return <p className="secondary">{t.files.attach.chooseEmployee}</p>;
  }
  const free = list.files.filter(
    (file) =>
      canAttach(file, agentId, list.access, withApproval) &&
      !value.includes(file.id),
  );
  const isFull = value.length >= MOST_ATTACHED;
  // It can be attached, deleted or moved meanwhile.
  const chosen = free.find(({ id }) => id === wanted);
  return (
    <div className="file-picker">
      {value.length > 0 && (
        <ul className="file-links">
          {value.map((id) => {
            const file = list.files.find((one) => one.id === id);
            const path = file?.path ?? t.files.attach.deleted;
            return (
              <li key={id}>
                <Icon name="document" />
                <span>
                  {path}
                  {!(
                    file && canAttach(file, agentId, list.access, withApproval)
                  ) ? (
                    <span className="problem">
                      {' '}
                      {t.files.attach.refused(name)}
                    </span>
                  ) : (
                    !canAttach(file, agentId, list.access) && (
                      <span className="secondary"> {t.files.attach.asks}</span>
                    )
                  )}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t.files.attach.remove(path)}
                  title={t.files.attach.remove(path)}
                  onClick={() => {
                    onChange(value.filter((one) => one !== id));
                  }}
                >
                  <Icon name="close" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {free.length > 0 && !isFull && (
        <div className="file-picker-add">
          <select
            aria-label={t.files.attach.choose}
            value={chosen?.id ?? ''}
            onChange={({ target }) => {
              setWanted(target.value);
            }}
          >
            <option value="">{t.files.attach.choose}</option>
            {FILE_AREAS.map((area) => {
              const files = free.filter((file) => file.area === area);
              return (
                files.length > 0 && (
                  <optgroup key={area} label={t.files.areas[area]}>
                    {files.map(({ id, path }) => (
                      <option key={id} value={id}>
                        {path}
                      </option>
                    ))}
                  </optgroup>
                )
              );
            })}
          </select>
          <button
            type="button"
            disabled={!chosen}
            onClick={() => {
              if (chosen) onChange([...value, chosen.id]);
              setWanted('');
            }}
          >
            {t.files.attach.add}
          </button>
        </div>
      )}
      <p className="secondary">
        {free.length === 0 && value.length === 0
          ? t.files.attach.none(name)
          : t.files.attach.help(
              format.number(MOST_ATTACHED),
              format.number(LONGEST_ATTACHED),
            )}
      </p>
    </div>
  );
}

/** Which files have gone into a text, by their present names. */
export function UsedFiles({ files }: { files: readonly UsedFile[] }) {
  const { t } = useI18n();
  const { list } = useFileState();
  const named = (some: readonly UsedFile[]) =>
    some
      .map(({ id, shortened, indirect }) => {
        const path =
          list?.files.find((one) => one.id === id)?.path ??
          (id === null ? t.files.attach.deleted : t.files.unnamed);
        const notes = [
          shortened && t.files.attach.shortened,
          indirect && t.files.attach.indirect,
        ].filter(Boolean);
        return notes.length > 0 ? `${path} (${notes.join(', ')})` : path;
      })
      .join(' · ');
  const read = files.filter(({ version }) => version !== undefined);
  const unread = files.filter(({ version }) => version === undefined);
  return (
    <>
      {read.length > 0 && t.files.attach.read(named(read))}
      {read.length > 0 && unread.length > 0 && ' '}
      {unread.length > 0 && t.files.attach.unread(named(unread))}
    </>
  );
}
