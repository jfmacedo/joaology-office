import { useEffect } from 'react';
import { Icon } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { AlertsPart } from '../security/AlertsPart.tsx';
import { ApprovalsPart } from '../security/ApprovalsPart.tsx';
import { LogPart } from '../security/LogPart.tsx';
import { PrivacyPart } from '../security/PrivacyPart.tsx';
import { OverviewPart } from '../security/OverviewPart.tsx';
import {
  SECURITY_VIEWS,
  securityStore,
  useSecurityState,
} from '../security/securityStore.ts';

/** The Security Center. Only what the backend has checked and recorded. */
export function SecurityPage() {
  const { t, format } = useI18n();
  const words = t.security;
  const { overview, current, failure, revision, view } = useSecurityState();

  useEffect(() => {
    void securityStore.load();
  }, []);

  const counts = {
    overview: 0,
    approvals: overview?.pending ?? 0,
    log: 0,
    alerts:
      (overview?.problems.length ?? 0) + (overview?.alerts?.unreviewed ?? 0),
    privacy: 0,
  };
  return (
    <div className="page-content tasks-page security-page">
      <div className="security-heading">
        <div className="view-switch" role="group" aria-label={words.parts}>
          {SECURITY_VIEWS.map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={view === one}
              onClick={() => {
                securityStore.show(one);
              }}
            >
              {counts[one] > 0
                ? `${words.views[one]} (${format.number(counts[one])})`
                : words.views[one]}
            </button>
          ))}
        </div>
        <div className="security-check">
          {overview && (
            <span className="secondary">
              {words.checkedAt(format.time(new Date(overview.at)))}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              void securityStore.load();
            }}
          >
            <Icon name="rotate-right" />
            {words.checkAgain}
          </button>
        </div>
      </div>
      {!current && (overview ?? failure) && (
        <div className="demo-notice" role="alert">
          <p>
            <strong>{words.notCurrentTitle}</strong>{' '}
            {failure && failure !== 'unreachable'
              ? words.failures[failure]
              : words.notCurrent}
          </p>
        </div>
      )}
      {view === 'approvals' && <ApprovalsPart revision={revision} />}
      {view === 'privacy' && <PrivacyPart revision={revision} />}
      {view === 'log' && <LogPart revision={revision} />}
      {(view === 'overview' || view === 'alerts') &&
        (overview ? (
          view === 'overview' ? (
            <OverviewPart overview={overview} />
          ) : (
            <AlertsPart overview={overview} />
          )
        ) : (
          !failure && <p className="empty">{words.loading}</p>
        ))}
    </div>
  );
}
