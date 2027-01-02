import {
  BACKUP_FREQUENCIES,
  BACKUP_LIMITS,
  isBackupSettings,
  LONGEST_DESTINATION,
  type BackupChoices,
  type BackupOverview,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import {
  createBackup,
  saveBackupSettings,
  type BackupFailure,
} from '../services/backups.ts';
import { BackupDialog } from './BackupDialog.tsx';
import { backupStore, useBackupState } from './backupStore.ts';

/** The part of the settings where the CEO makes and restores backups. */
export function BackupSettings() {
  const { t } = useI18n();
  const { overview, current } = useBackupState();
  useEffect(() => {
    void backupStore.load();
  }, []);
  return (
    <section className="card restore backups" aria-labelledby="backups-title">
      <h2 id="backups-title">{t.backups.title}</h2>
      <p className="secondary">{t.backups.help}</p>
      {!current && <p className="demo-notice">{t.backups.notCurrent}</p>}
      {overview && (
        <>
          <Status overview={overview} current={current} />
          <Choices overview={overview} />
          <List overview={overview} />
          <History overview={overview} />
        </>
      )}
    </section>
  );
}

interface PartProps {
  overview: BackupOverview;
}

function Status({ overview, current }: PartProps & { current: boolean }) {
  const { t, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const [failure, setFailure] = useState<BackupFailure>();
  const { lastSuccessAt, failing, history, job, hasRecoveryKey } = overview;
  const failed = history.find(({ type }) => type === 'failed');
  return (
    <>
      <p className="backup-status">
        {t.backups.lastSuccess}:{' '}
        <strong>
          {lastSuccessAt === null ? (
            t.backups.none
          ) : (
            <time dateTime={new Date(lastSuccessAt).toISOString()}>
              {format.shortDateTime(new Date(lastSuccessAt))}
            </time>
          )}
        </strong>
      </p>
      {failing && (
        <p className="problem">
          {t.backups.failing} {t.backups.problems[failed?.problem ?? 'failed']}
        </p>
      )}
      {!hasRecoveryKey && (
        <p className="demo-notice">
          {t.backups.noRecoveryKey} <code>npm run recovery-key</code>
        </p>
      )}
      <div className="button-row">
        <button
          type="button"
          disabled={job !== null || !current}
          onClick={() => {
            setFailure(undefined);
            void createBackup(csrfToken).then((answer) => {
              setFailure(answer);
              if (answer === 'signed_out') void refresh();
              else backupStore.refresh();
            });
          }}
        >
          {t.backups.create}
        </button>
        <span role="status">{job && t.backups.jobs[job]}</span>
      </div>
      <p role="alert" className="problem">
        {failure && t.backups.failures[failure]}
      </p>
    </>
  );
}

function Choices({
  overview: { settings, destination, destinationReady },
}: PartProps) {
  const { t } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  // Only what was changed here. The rest follows other windows and restores.
  const [edits, setEdits] = useState<Partial<BackupChoices>>({});
  const { destination: place, ...draft } = {
    ...settings,
    destination,
    ...edits,
  };
  const folder = place ?? '';
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<BackupFailure>();
  const [saved, setSaved] = useState(false);
  const change = (next: Partial<BackupChoices>) => {
    setEdits({ ...edits, ...next });
    setSaved(false);
  };
  const save = async () => {
    setBusy(true);
    setSaved(false);
    // Copied paths often come with quotes.
    const path = folder.trim().replace(/^(['"])(.*)\1$/, '$2');
    const answer = await saveBackupSettings(
      { ...draft, destination: path || null },
      csrfToken,
    );
    if (answer === undefined) {
      await backupStore.load();
      setEdits({});
    }
    setBusy(false);
    setFailure(answer);
    setSaved(answer === undefined);
    if (answer === 'signed_out') await refresh();
  };
  const numberField = (name: 'keepDaily' | 'keepWeekly') => (
    <label>
      {t.backups[name]}
      <input
        type="number"
        name={name}
        required
        step={1}
        {...BACKUP_LIMITS[name]}
        value={Number.isNaN(draft[name]) ? '' : draft[name]}
        onChange={({ target }) => {
          change({ [name]: target.valueAsNumber });
        }}
      />
    </label>
  );
  return (
    <form
      className="backup-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && isBackupSettings(draft)) void save();
      }}
    >
      <label className="backup-automatic">
        <input
          type="checkbox"
          name="automatic"
          checked={draft.automatic}
          onChange={({ target }) => {
            change({ automatic: target.checked });
          }}
        />
        {t.backups.automatic}
      </label>
      <div className="brand-fields">
        <label>
          {t.backups.frequency}
          <select
            name="frequency"
            value={draft.frequency}
            disabled={!draft.automatic}
            onChange={({ target }) => {
              const frequency = BACKUP_FREQUENCIES.find(
                (one) => one === target.value,
              );
              if (frequency) change({ frequency });
            }}
          >
            {BACKUP_FREQUENCIES.map((one) => (
              <option key={one} value={one}>
                {t.backups.frequencies[one]}
              </option>
            ))}
          </select>
        </label>
        {numberField('keepDaily')}
        {numberField('keepWeekly')}
      </div>
      <p className="secondary">{t.backups.keepHelp}</p>
      <label>
        {t.backups.destination}
        <input
          type="text"
          name="destination"
          spellCheck={false}
          autoComplete="off"
          maxLength={LONGEST_DESTINATION}
          placeholder="/Volumes/…"
          aria-describedby="destination-help"
          value={folder}
          onChange={({ target }) => {
            change({ destination: target.value });
          }}
        />
      </label>
      <p id="destination-help" className="secondary">
        {t.backups.destinationHelp}
      </p>
      {destination !== null && !destinationReady && (
        <p className="problem">{t.backups.notConnected}</p>
      )}
      <div className="button-row">
        <button type="submit" disabled={busy || !isBackupSettings(draft)}>
          {t.backups.save}
        </button>
        <span role="status">{saved && t.backups.saved}</span>
      </div>
      <p role="alert" className="problem">
        {failure && t.backups.failures[failure]}
      </p>
    </form>
  );
}

function List({ overview: { backups, history } }: PartProps) {
  const { t, format } = useI18n();
  const [openId, setOpenId] = useState<string>();
  const open = backups.find(({ id }) => id === openId);
  return (
    <>
      <h3>{t.backups.list}</h3>
      {backups.length === 0 ? (
        <p className="secondary">{t.backups.none}</p>
      ) : (
        <div className="card file-table">
          <table>
            <thead>
              <tr>
                <th scope="col">{t.backups.madeAt}</th>
                <th scope="col">{t.backups.kind}</th>
                <th scope="col">{t.backups.size}</th>
                <th scope="col">{t.backups.place}</th>
                <th scope="col">{t.backups.state}</th>
              </tr>
            </thead>
            <tbody>
              {backups.map((backup) => (
                <tr key={backup.id} data-state={backup.state}>
                  <th scope="row">
                    <button
                      type="button"
                      className="task-title"
                      aria-haspopup="dialog"
                      onClick={() => {
                        setOpenId(backup.id);
                      }}
                    >
                      <time dateTime={new Date(backup.createdAt).toISOString()}>
                        {format.shortDateTime(new Date(backup.createdAt))}
                      </time>
                    </button>
                  </th>
                  <td>{t.backups.kinds[backup.kind]}</td>
                  <td>{backup.contents ? format.size(backup.size) : '—'}</td>
                  <td>
                    {[
                      backup.local && t.backups.local,
                      backup.external && t.backups.external,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </td>
                  <td>{t.backups.states[backup.state]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <BackupDialog
          key={open.id}
          backup={open}
          testedAt={
            history.find(
              ({ type, backupAt }) =>
                type === 'tested' && backupAt === open.createdAt,
            )?.at
          }
          onClose={() => {
            setOpenId(undefined);
          }}
        />
      )}
    </>
  );
}

const SHOWN = 50;

function History({ overview: { history } }: PartProps) {
  const { t, format } = useI18n();
  if (history.length === 0) return null;
  return (
    <details className="backup-history">
      <summary>{t.backups.history}</summary>
      <ol>
        {history.slice(0, SHOWN).map(({ id, at, type, backupAt, problem }) => (
          <li key={id}>
            <time dateTime={new Date(at).toISOString()} className="secondary">
              {format.shortDateTime(new Date(at))}
            </time>
            <span>
              {t.backups.events[type](
                backupAt === undefined
                  ? ''
                  : format.shortDateTime(new Date(backupAt)),
              )}
              {problem && ` ${t.backups.problems[problem]}`}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
