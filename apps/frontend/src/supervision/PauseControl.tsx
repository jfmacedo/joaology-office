import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { pauseOffice, resumeOffice } from '../services/supervision.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { useSupervision } from './useSupervision.ts';

/**
 * Pausing works at once, because it is always safe. Resuming asks first. The
 * button can also be used while the state is not known.
 */
export function PauseControl() {
  const { t, format } = useI18n();
  const control = useControl();
  const { busy, failure, forget, send } = useSupervision();
  /** The pause that the CEO is asked about. */
  const [asking, setAsking] = useState<string>();
  const paused = control?.paused === true;
  const problem = failure && t.supervision.problems[failure];
  const isUnconfirmed =
    paused && control.report?.some(({ unconfirmed }) => unconfirmed);
  const close = () => {
    setAsking(undefined);
    forget();
  };
  return (
    <div className="pause-control">
      <p className="visually-hidden" role="status">
        {paused && t.supervision.pausedHelp}{' '}
        {isUnconfirmed && t.supervision.unconfirmed}
      </p>
      {paused ? (
        <button
          type="button"
          data-paused="true"
          title={
            isUnconfirmed ? t.supervision.unconfirmed : t.supervision.pausedHelp
          }
          onClick={() => {
            forget();
            setAsking(control.id);
          }}
        >
          <Icon name={isUnconfirmed ? 'alert' : 'play'} />
          <span>{t.supervision.resume}</span>
        </button>
      ) : (
        <button
          type="button"
          aria-label={t.supervision.pause}
          title={t.supervision.pauseHelp}
          disabled={busy}
          onClick={() => {
            void send(pauseOffice);
          }}
        >
          <Icon name="pause" />
          <span>{t.supervision.pauseShort}</span>
        </button>
      )}
      {asking === undefined && problem && (
        <p role="alert" className="control-problem">
          {problem}
        </p>
      )}
      {asking !== undefined && paused && (
        <ConfirmDialog
          title={t.supervision.resumeTitle}
          confirm={t.supervision.confirmResume}
          busy={busy}
          problem={problem}
          onClose={close}
          onConfirm={() => {
            void send((token) => resumeOffice(asking, token)).then((done) => {
              if (done) close();
            });
          }}
        >
          <p>
            {t.supervision.pausedSince(
              format.dateTime(new Date(control.since)),
            )}
          </p>
          {isUnconfirmed && <p>{t.supervision.unconfirmed}</p>}
          <p>{t.supervision.resumeHelp}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
