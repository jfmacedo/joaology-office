import type {
  SecurityAlert,
  SecurityOverview,
  SecurityProblem,
  SecurityProblemType,
} from '@office/shared';
import { use, useRef, useState } from 'react';
import { hrefOf, type PageId } from '../app/navigation.ts';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { reviewAlerts, type SecurityFailure } from '../services/security.ts';
import { Facts, EmployeeName, SeverityMark, When } from './SecurityParts.tsx';
import { securityStore } from './securityStore.ts';

/** Where it can be solved, if that is in the office. */
const PLACES: Partial<Record<SecurityProblemType, PageId>> = {
  'backup-failing': 'settings',
  'backup-folder-missing': 'settings',
  'backup-missing': 'settings',
  'backup-old': 'settings',
  'backup-only-here': 'settings',
  'permissions-damaged': 'office',
};

function Problem({ problem }: { problem: SecurityProblem }) {
  const { t, locale } = useI18n();
  const { type, severity, agentId } = problem;
  const place = PLACES[type];
  return (
    <li className="security-alert" data-severity={severity}>
      <div>
        <SeverityMark severity={severity} />
        <p>
          {agentId !== undefined && (
            <strong>{findPerson(agentId, locale)?.name ?? agentId}: </strong>
          )}
          {t.security.problems[type]}
        </p>
      </div>
      {place && (
        <a className="button" href={hrefOf(place)}>
          {t.navigation[place]}
        </a>
      )}
    </li>
  );
}

function Alert({
  alert,
  busy,
  onReview,
}: {
  alert: SecurityAlert;
  busy: boolean;
  onReview: () => void;
}) {
  const { t } = useI18n();
  const words = t.security.alerts;
  const name = t.security.kinds[alert.type];
  const { agentId } = alert.details;
  return (
    <li
      className="security-alert"
      data-severity={alert.reviewed ? undefined : alert.severity}
    >
      <div>
        <p className="security-alert-head">
          <SeverityMark severity={alert.severity} />
          <span className="security-tag">
            {alert.reviewed ? words.reviewed : words.open}
          </span>
          <span className="secondary">
            <When at={alert.at} />
          </span>
        </p>
        <p>
          <strong>{name}</strong>
          {agentId !== undefined && (
            <>
              {' · '}
              <EmployeeName id={String(agentId)} />
            </>
          )}
        </p>
        <Facts event={alert} />
      </div>
      {!alert.reviewed && (
        <button
          type="button"
          disabled={busy}
          aria-label={`${words.mark}: ${name}`}
          onClick={onReview}
        >
          {words.mark}
        </button>
      )}
    </li>
  );
}

export function AlertsPart({ overview }: { overview: SecurityOverview }) {
  const { t, format } = useI18n();
  const words = t.security.alerts;
  const { csrfToken, refresh } = use(SessionContext);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SecurityFailure>();
  const [done, setDone] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { problems, alerts } = overview;
  const open = alerts?.shown.filter(({ reviewed }) => !reviewed) ?? [];
  const reviewed = alerts?.shown.filter(({ reviewed }) => reviewed) ?? [];

  /** Exactly those that are shown, and nothing that came later. */
  const review = async (chosen: readonly SecurityAlert[]) => {
    const numbers = chosen.map(({ sequence }) => sequence);
    setBusy(true);
    setFailure(undefined);
    setDone(false);
    const failed = await reviewAlerts(
      { first: Math.min(...numbers), last: Math.max(...numbers) },
      csrfToken,
    );
    setBusy(false);
    setFailure(failed);
    setDone(failed === undefined);
    if (failed === 'signed_out') await refresh();
    else {
      // The button goes away, and the keyboard continues from here.
      if (!failed) headingRef.current?.focus();
      await securityStore.load();
    }
  };

  return (
    <>
      <section aria-labelledby="security-problems" className="dashboard-part">
        <h2 id="security-problems">{words.now}</h2>
        {problems.length === 0 ? (
          <p className="empty">{words.nothingNow}</p>
        ) : (
          <>
            <p className="secondary">{words.nowHelp}</p>
            <ul className="security-alerts">
              {problems.map((one) => (
                <Problem
                  key={`${one.type}-${one.agentId ?? ''}`}
                  problem={one}
                />
              ))}
            </ul>
          </>
        )}
      </section>
      <section aria-labelledby="security-review" className="dashboard-part">
        <div className="security-heading">
          <h2 id="security-review" ref={headingRef} tabIndex={-1}>
            {words.review}
          </h2>
          {open.length > 1 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void review(open)}
            >
              {words.markAll}
            </button>
          )}
        </div>
        <p role="status" className="security-feedback">
          {done && words.marked}
        </p>
        {failure && (
          <p role="alert" className="problem">
            {t.security.failures[failure]}
          </p>
        )}
        {!alerts ? (
          <p className="problem">{t.security.problems['audit-unreadable']}</p>
        ) : open.length === 0 ? (
          <p className="empty">{words.nothing}</p>
        ) : (
          <>
            <p className="secondary">
              {words.reviewHelp}{' '}
              {alerts.unreviewed > open.length &&
                words.more(
                  format.number(open.length),
                  format.number(alerts.unreviewed),
                )}
            </p>
            <ul className="security-alerts">
              {open.map((one) => (
                <Alert
                  key={one.sequence}
                  alert={one}
                  busy={busy}
                  onReview={() => void review([one])}
                />
              ))}
            </ul>
          </>
        )}
      </section>
      {reviewed.length > 0 && (
        <section aria-labelledby="security-reviewed" className="dashboard-part">
          <h2 id="security-reviewed">{words.reviewed}</h2>
          <ul className="security-alerts">
            {reviewed.map((one) => (
              <Alert
                key={one.sequence}
                alert={one}
                busy={busy}
                onReview={() => {}}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
