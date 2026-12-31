import type { Backup } from '@office/shared';
import { use, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import {
  deleteBackup,
  restoreBackup,
  verifyBackup,
  type BackupFailure,
} from '../services/backups.ts';
import { backupStore } from './backupStore.ts';

type Step = 'facts' | 'deleting' | 'restoring' | 'restarting';

/** Everything about one backup, and what can be done with it. */
export function BackupDialog({
  backup,
  onClose,
}: {
  backup: Backup;
  onClose: () => void;
}) {
  const { t, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const [step, setStep] = useState<Step>('facts');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [failure, setFailure] = useState<BackupFailure>();
  const { id, createdAt, kind, state, size, contents, damagedFiles } = backup;
  const canOpen = state === 'ok' || state === 'damaged';

  const act = async (
    request: Promise<BackupFailure | undefined>,
    done: () => void,
  ) => {
    setBusy(true);
    setComplete(false);
    setFailure(undefined);
    const answer = await request;
    setBusy(false);
    setPassword('');
    if (answer === undefined) done();
    else setFailure(answer);
    if (answer === 'signed_out') await refresh();
    else if (step !== 'restoring') await backupStore.load();
  };

  const facts: [string, string][] = [
    [t.backups.kind, t.backups.kinds[kind]],
    [t.backups.state, t.backups.states[state]],
    ...(contents
      ? ([
          [t.backups.size, format.size(size)],
          [
            t.backups.contents,
            t.backups.contentsText(
              format.number(contents.employees),
              format.number(contents.tasks),
              format.number(contents.memories),
              format.number(contents.files),
              contents.conversations === undefined
                ? undefined
                : format.number(contents.conversations),
            ),
          ],
        ] satisfies [string, string][])
      : []),
    [
      t.backups.place,
      [backup.local && t.backups.local, backup.external && t.backups.external]
        .filter(Boolean)
        .join(', '),
    ],
    [
      t.backups.opens,
      backup.portable ? t.backups.withRecoveryKey : t.backups.onlyHere,
    ],
  ];

  return (
    <Dialog
      title={t.backups.named(format.shortDateTime(new Date(createdAt)))}
      className="task-dialog"
      onClose={onClose}
    >
      {step === 'restarting' ? (
        <p role="status">{t.backups.restarting}</p>
      ) : (
        <form
          className="task-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (step !== 'restoring' || busy || password === '') return;
            void act(restoreBackup(id, password, csrfToken), () => {
              setStep('restarting');
            });
          }}
        >
          <dl className="backup-facts">
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {damagedFiles > 0 && (
            <p className="problem">
              {t.backups.damagedFiles(
                damagedFiles,
                format.number(damagedFiles),
              )}
            </p>
          )}
          {step === 'deleting' && <p role="status">{t.backups.deleteHelp}</p>}
          {step === 'restoring' && (
            <>
              <p>{t.backups.restoreHelp}</p>
              <ul className="backup-help">
                <li>{t.backups.restoreKeeps}</li>
                <li>{t.backups.restorePassword}</li>
                <li>{t.backups.restoreTasks}</li>
              </ul>
              <label>
                {t.backups.password}
                <input
                  type="password"
                  name="restore-password"
                  autoComplete="current-password"
                  autoFocus
                  required
                  value={password}
                  onChange={({ target }) => {
                    setPassword(target.value);
                  }}
                />
              </label>
            </>
          )}
          <p role="status">
            {busy ? t.backups.checking : complete && t.backups.complete}
          </p>
          <div role="alert" className="problem">
            {failure && t.backups.failures[failure]}
          </div>
          <div className="confirm-actions">
            <button type="button" onClick={onClose}>
              {step === 'facts' ? t.tasks.close : t.settings.cancel}
            </button>
            {step !== 'restoring' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (step === 'facts') setStep('deleting');
                  else void act(deleteBackup(id, csrfToken), onClose);
                }}
              >
                {step === 'deleting' ? t.chat.confirmRemove : t.backups.remove}
              </button>
            )}
            {step === 'facts' && canOpen && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void act(verifyBackup(id, csrfToken), () => {
                      setComplete(true);
                    });
                  }}
                >
                  {t.backups.verify}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setComplete(false);
                    setFailure(undefined);
                    setStep('restoring');
                  }}
                >
                  {t.backups.restore}
                </button>
              </>
            )}
            {step === 'restoring' && (
              <button
                type="submit"
                className="primary"
                disabled={busy || password === ''}
              >
                {t.backups.confirmRestore}
              </button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}
