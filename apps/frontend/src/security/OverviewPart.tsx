import type { SecurityOverview } from '@office/shared';
import { Icon, type IconName } from '../app/Icon.tsx';
import type { Level } from '../events/eventStore.ts';
import { useI18n, type I18n } from '../i18n/I18n.ts';
import { EmergencyStop } from './EmergencyStop.tsx';
import { EventTable } from './SecurityParts.tsx';
import { securityStore } from './securityStore.ts';

interface Tile {
  icon: IconName;
  name: string;
  level: Level;
  value: string;
  note?: string;
}

/** Only what the backend has checked. What it couldn't check is a warning. */
function tilesOf(
  { t, format }: I18n,
  {
    audit,
    permissions,
    paused,
    pending,
    execution,
    backups,
    recovery,
  }: SecurityOverview,
): Tile[] {
  const words = t.security.status;
  const unknown = { level: 'warning', value: t.security.unknown } as const;
  const time = (at: number) => format.shortDateTime(new Date(at));
  const { changed, missing, foreign, marker } = audit?.damage ?? {
    changed: 0,
    missing: 0,
    foreign: 0,
    marker: false,
  };
  const keyCheckedAt = recovery?.keyCheckedAt ?? null;
  const testedAt = recovery?.restoreTestedAt ?? null;
  const isDamaged = changed + missing + foreign > 0 || marker;
  return [
    {
      icon: 'document',
      name: words.audit,
      ...(!audit
        ? unknown
        : isDamaged
          ? {
              level: 'error',
              value: words.auditDamaged,
              note: words.auditDamage(
                format.number(changed),
                format.number(missing),
                format.number(foreign),
              ),
            }
          : {
              level: audit.saving ? 'success' : 'error',
              value: audit.saving ? words.auditIntact : words.auditNotSaving,
              ...(audit.since !== null && {
                note: words.auditEntries(
                  format.number(audit.entries),
                  time(audit.since),
                ),
              }),
            }),
    },
    {
      icon: 'people',
      name: words.permissions,
      ...(!permissions
        ? unknown
        : permissions.damaged.length > 0
          ? {
              level: 'error',
              value: words.permissionsDamaged(
                format.number(permissions.damaged.length),
              ),
            }
          : {
              level: 'success',
              value: words.permissionsIntact,
              note: words.permissionsHelp(format.number(permissions.employees)),
            }),
    },
    {
      icon: paused ? 'pause' : 'activity',
      name: words.office,
      level: paused ? 'warning' : 'success',
      value: paused ? words.paused : words.running,
      note: paused ? words.pausedHelp : words.runningHelp,
    },
    {
      icon: 'person-check',
      name: words.pending,
      level: pending > 0 ? 'warning' : 'info',
      value: format.number(pending),
    },
    {
      icon: 'cube',
      name: words.execution,
      level: execution ? 'warning' : 'success',
      value: execution ? words.executionOn : words.executionOff,
      note: execution ? words.executionOnHelp : words.executionOffHelp,
    },
    {
      icon: 'key',
      name: words.recovery,
      ...(!backups
        ? unknown
        : backups.hasRecoveryKey
          ? {
              level: keyCheckedAt === null ? 'warning' : 'success',
              value: words.recoveryYes,
              note: !recovery
                ? t.security.unknown
                : keyCheckedAt === null
                  ? words.keyUnchecked
                  : words.keyChecked(time(keyCheckedAt)),
            }
          : {
              level: 'warning',
              value: words.recoveryNo,
              note: words.recoveryNoHelp,
            }),
    },
    {
      icon: 'folder',
      name: words.backup,
      ...(!backups
        ? unknown
        : {
            level:
              backups.failing || backups.lastSuccessAt === null
                ? 'warning'
                : 'success',
            value:
              backups.lastSuccessAt === null
                ? words.backupNone
                : time(backups.lastSuccessAt),
            ...(backups.failing && { note: words.backupFailing }),
          }),
    },
    {
      icon: 'rotate-left',
      name: words.restoreTest,
      ...(!recovery
        ? unknown
        : testedAt === null
          ? {
              level: 'warning',
              value: words.restoreTestNone,
              note: words.restoreTestNoneHelp,
            }
          : {
              level: 'success',
              value: time(testedAt),
              note: words.restoreTestHelp,
            }),
    },
  ];
}

/** Also in docs/RECOVERY.md, for when the office doesn't start. */
function RecoveryGuide() {
  const { title, help, cases, afterwards } = useI18n().t.security.guide;
  return (
    <section
      aria-labelledby="security-guide"
      className="dashboard-part recovery-guide"
    >
      <h2 id="security-guide">{title}</h2>
      <p className="secondary">{help}</p>
      {cases.map((one) => (
        <details key={one.title} className="card">
          <summary>{one.title}</summary>
          <ol>
            {one.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      ))}
      <p className="secondary">{afterwards}</p>
    </section>
  );
}

export function OverviewPart({ overview }: { overview: SecurityOverview }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const words = t.security;
  const attention =
    overview.problems.length + (overview.alerts?.unreviewed ?? 0);
  return (
    <>
      {attention > 0 && (
        <div className="security-attention card">
          <span
            className="level"
            data-level={
              overview.problems.some(({ severity }) => severity === 'critical')
                ? 'error'
                : 'warning'
            }
          >
            <Icon name="alert" />
          </span>
          <p>
            <strong>{words.status.attention(format.number(attention))}</strong>{' '}
            {words.status.attentionHelp}
          </p>
          <button
            type="button"
            onClick={() => {
              securityStore.show('alerts');
            }}
          >
            {words.status.showAlerts}
          </button>
        </div>
      )}
      <section aria-labelledby="security-now" className="dashboard-part">
        <h2 id="security-now">{words.status.title}</h2>
        <dl className="tiles security-tiles">
          {tilesOf(i18n, overview).map(({ icon, name, level, value, note }) => (
            <div key={name} className="card">
              <dt>
                <span className="level" data-level={level}>
                  <Icon name={icon} />
                </span>
                {name}
              </dt>
              <dd>
                {value}
                {note && <span className="secondary">{note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <EmergencyStop />
      <section aria-labelledby="security-events" className="dashboard-part">
        <div className="security-heading">
          <h2 id="security-events">{words.events.title}</h2>
          <button
            type="button"
            onClick={() => {
              securityStore.show('log');
            }}
          >
            {words.events.showAll}
          </button>
        </div>
        {!overview.events ? (
          <p className="problem">{words.problems['audit-unreadable']}</p>
        ) : overview.events.length === 0 ? (
          <p className="empty">{words.events.none}</p>
        ) : (
          <EventTable labelledBy="security-events" events={overview.events} />
        )}
      </section>
      <RecoveryGuide />
    </>
  );
}
