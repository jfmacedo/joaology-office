import type { StopLine } from '@office/shared';
import { use, useState } from 'react';
import { Icon, type IconName } from '../app/Icon.tsx';
import { SessionContext } from '../auth/useSession.ts';
import type { Level } from '../events/eventStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { pauseEverywhere } from '../services/supervision.ts';
import { ConfirmDialog } from '../supervision/ConfirmDialog.tsx';
import { useSupervision } from '../supervision/useSupervision.ts';
import { Mark, SecurityTable } from './SecurityParts.tsx';

const MARKS = {
  stopped: ['check-circle', 'success'],
  saved: ['check-circle', 'success'],
  pending: ['hourglass', 'warning'],
  unconfirmed: ['alert', 'error'],
} as const satisfies Record<string, readonly [IconName, Level]>;

function resultOf({
  part,
  pending,
  unconfirmed,
}: StopLine): keyof typeof MARKS {
  if (unconfirmed) return 'unconfirmed';
  if (pending > 0) return 'pending';
  return part === 'state' ? 'saved' : 'stopped';
}

/** What the backend has reported about the pause, line by line. */
function Report({ lines }: { lines: readonly StopLine[] }) {
  const { t, format } = useI18n();
  const words = t.supervision.stop;
  return (
    <SecurityTable labelledBy="security-stop-report" columns={words.columns}>
      {lines.map((line) => {
        const result = resultOf(line);
        const [icon, level] = MARKS[result];
        // Saving is no work that could be counted.
        const count = (value: number) =>
          line.part === 'state' ? '—' : format.number(value);
        return (
          <tr key={line.part}>
            <th scope="row">{words.parts[line.part]}</th>
            <td>
              <Mark icon={icon} level={level}>
                {words.results[result]}
              </Mark>
              {line.unconfirmed && (
                <span className="secondary">
                  {words.unconfirmed[line.part]}
                </span>
              )}
            </td>
            <td>{count(line.stopped)}</td>
            <td>{count(line.pending)}</td>
          </tr>
        );
      })}
    </SecurityTable>
  );
}

/** The pause itself is in the top bar. Here is how far it came, and more. */
export function EmergencyStop() {
  const { t, format } = useI18n();
  const words = t.supervision.stop;
  const control = useControl();
  const { refresh } = use(SessionContext);
  const { busy, failure, forget, send } = useSupervision();
  const [isAsking, setIsAsking] = useState(false);
  return (
    <section aria-labelledby="security-stop" className="dashboard-part">
      <div className="security-heading">
        <h2 id="security-stop">{words.title}</h2>
        <button
          type="button"
          onClick={() => {
            forget();
            setIsAsking(true);
          }}
        >
          <Icon name="pause" />
          {control?.paused ? words.everywhereNow : words.everywhere}
        </button>
      </div>
      <p className="secondary">{words.help}</p>
      {control?.paused && (
        <>
          <h3 id="security-stop-report">{words.report}</h3>
          <p className="secondary" role="status">
            {t.supervision.pausedSince(
              format.dateTime(new Date(control.since)),
            )}{' '}
            {!control.report && words.waiting}
          </p>
          {control.report && <Report lines={control.report} />}
        </>
      )}
      <p className="secondary">
        {words.terminal} <code>npm run pause-office</code>
      </p>
      {isAsking && (
        <ConfirmDialog
          title={words.everywhereTitle}
          confirm={words.confirmEverywhere}
          busy={busy}
          problem={failure && t.supervision.problems[failure]}
          onClose={() => {
            setIsAsking(false);
          }}
          onConfirm={() => {
            // The answer has ended this session, so the page closes.
            void send(pauseEverywhere).then((done) => {
              if (done) void refresh();
            });
          }}
        >
          <p>{words.everywhereHelp}</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
