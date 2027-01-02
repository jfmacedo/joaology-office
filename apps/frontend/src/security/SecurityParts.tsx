import {
  DATA_KINDS,
  type AuditOutcome,
  type DataKind,
  type SecurityEvent,
  type Severity,
} from '@office/shared';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '../app/Icon.tsx';
import type { Level } from '../events/eventStore.ts';
import { teamIn } from '../i18n/content.ts';
import { useI18n, type I18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { openTasks, useTaskState } from '../tasks/taskStore.ts';

type Words = Readonly<Record<string, string>>;

/** The word for a code. A newer backend may know codes that this page doesn't. */
export const wordFor = (words: Words, code: string): string =>
  Object.hasOwn(words, code) ? (words[code] ?? code) : code;

/** What was asked for, and where, such as "Read files · Security logs". */
export function actionText(
  { t, locale }: I18n,
  tool: string | undefined,
  scope: string | undefined,
): string {
  const { tools, scopes } = t.employee.permissions;
  const places: Words = {
    ...t.files.areas,
    ...scopes,
    'project-code': t.security.facts.project,
  };
  const place =
    scope === undefined || Object.hasOwn(places, scope)
      ? scope && places[scope]
      : (teamIn(locale).departments.find(({ id }) => id === scope)?.name ??
        scope);
  return [tool && wordFor(tools, tool), place].filter(Boolean).join(' · ');
}

const MARKS: Record<AuditOutcome, readonly [IconName, Level]> = {
  done: ['check-circle', 'success'],
  refused: ['close', 'warning'],
  stopped: ['hourglass', 'warning'],
  failed: ['alert', 'error'],
  problem: ['alert', 'error'],
};
const LEVELS: Record<Severity, Level> = {
  critical: 'error',
  warning: 'warning',
  notice: 'info',
};

/** An icon with its word, because colour alone is not enough. */
export function Mark({
  icon,
  level,
  children,
}: {
  icon: IconName;
  level: Level;
  children: ReactNode;
}) {
  return (
    <span className="security-mark">
      <span className="level" data-level={level}>
        <Icon name={icon} />
      </span>
      {children}
    </span>
  );
}

export function OutcomeMark({ outcome }: { outcome: AuditOutcome }) {
  const { t } = useI18n();
  const [icon, level] = MARKS[outcome];
  return (
    <Mark icon={icon} level={level}>
      {t.security.outcomes[outcome]}
    </Mark>
  );
}

export function SeverityMark({ severity }: { severity: Severity }) {
  const { t } = useI18n();
  return (
    <Mark
      icon={severity === 'notice' ? 'info' : 'alert'}
      level={LEVELS[severity]}
    >
      <strong>{t.security.severities[severity]}</strong>
    </Mark>
  );
}

export function When({ at }: { at: number }) {
  const { format } = useI18n();
  const date = new Date(at);
  return (
    <time dateTime={date.toISOString()} title={format.dateTime(date)}>
      {format.shortDateTime(date)}
    </time>
  );
}

export function EmployeeName({ id }: { id: string | undefined }) {
  const { locale } = useI18n();
  if (id === undefined) return '—';
  return findPerson(id, locale)?.name ?? id;
}

/** Opens it in the Task Manager. Its title is not in the audit log. */
export function TaskLink({ id }: { id: string }) {
  const { t } = useI18n();
  const title = useTaskState().tasks?.get(id)?.title;
  if (title === undefined) return t.security.facts.taskGone;
  return (
    <button
      type="button"
      className="task-title"
      onClick={() => {
        openTasks({ dialog: { kind: 'task', id } });
      }}
    >
      {title}
    </button>
  );
}

/** Everything that an entry says besides its kind, in words. */
export function factsOf(
  i18n: I18n,
  { type, details }: SecurityEvent,
): string[] {
  const { t, format } = i18n;
  const { facts, reasons, status, approvals } = t.security;
  const text = (value: string | number | undefined) =>
    value === undefined ? undefined : String(value);
  const number = (value: string | number | undefined) =>
    format.number(Number(value ?? 0));
  const isCounted =
    type === 'approvals-damaged' ||
    type === 'audit-interrupted' ||
    type === 'data-exported' ||
    type === 'data-deleted' ||
    type === 'copies-deleted' ||
    type === 'retention-enabled';
  return [
    details.test === 1 && facts.test,
    details.automatic === 1 && facts.automatic,
    details.reason !== undefined && wordFor(reasons, String(details.reason)),
    actionText(i18n, text(details.tool), text(details.scope)),
    details.kind !== undefined &&
      wordFor(t.backups.kinds, String(details.kind)),
    details.data !== undefined &&
      (DATA_KINDS.some((one) => one === details.data)
        ? t.security.privacy.kinds[details.data as DataKind].name
        : String(details.data)),
    details.outcome !== undefined &&
      wordFor(approvals.results, String(details.outcome)),
    details.version !== undefined && facts.version(number(details.version)),
    details.added !== undefined &&
      facts.changes(number(details.added), number(details.removed)),
    details.changed !== undefined &&
      status.auditDamage(
        number(details.changed),
        number(details.missing),
        number(details.foreign),
      ),
    details.count !== undefined &&
      (isCounted ? facts.entries : facts.count)(number(details.count)),
  ].filter((one): one is string => typeof one === 'string' && one !== '');
}

export function Facts({ event }: { event: SecurityEvent }) {
  const i18n = useI18n();
  const { facts } = i18n.t.security;
  const { taskId, missionId } = event.details;
  const texts = factsOf(i18n, event);
  return (
    <div className="security-facts">
      {texts.length > 0 && <span>{texts.join(' · ')}</span>}
      {taskId !== undefined && (
        <span>
          {facts.task}: <TaskLink id={String(taskId)} />
        </span>
      )}
      {missionId !== undefined && (
        <span>
          {facts.mission}: <TaskLink id={String(missionId)} />
        </span>
      )}
    </div>
  );
}

/** A table that scrolls sideways by itself in a narrow window. */
export function SecurityTable({
  labelledBy,
  columns,
  children,
}: {
  labelledBy: string;
  columns: readonly string[];
  children: ReactNode;
}) {
  return (
    <div
      className="card file-table security-table"
      role="region"
      aria-labelledby={labelledBy}
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            {columns.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function EventTable({
  labelledBy,
  events,
}: {
  labelledBy: string;
  events: readonly SecurityEvent[];
}) {
  const { t } = useI18n();
  const { log, kinds } = t.security;
  return (
    <SecurityTable
      labelledBy={labelledBy}
      columns={[log.time, log.event, log.employee, log.outcome, log.details]}
    >
      {events.map((event) => (
        <tr key={event.sequence}>
          <td>
            <When at={event.at} />
          </td>
          <th scope="row">{kinds[event.type]}</th>
          <td>
            <EmployeeName id={event.details.agentId as string | undefined} />
          </td>
          <td>
            <OutcomeMark outcome={event.outcome} />
          </td>
          <td>
            <Facts event={event} />
          </td>
        </tr>
      ))}
    </SecurityTable>
  );
}

interface PagerProps {
  isFirst: boolean;
  hasOlder: boolean;
  newer: () => void;
  older: () => void;
}

/** Nothing if there is only one page. */
export function Pager({ isFirst, hasOlder, newer, older }: PagerProps) {
  const { t } = useI18n();
  if (isFirst && !hasOlder) return null;
  // Not disabled, so that the keyboard doesn't lose its place at the end.
  return (
    <nav className="security-pages" aria-label={t.security.pages}>
      <button
        type="button"
        aria-disabled={isFirst}
        onClick={() => {
          if (!isFirst) newer();
        }}
      >
        <Icon name="arrow-left" />
        {t.security.newer}
      </button>
      <button
        type="button"
        aria-disabled={!hasOlder}
        onClick={() => {
          if (hasOlder) older();
        }}
      >
        {t.security.older}
        <Icon name="arrow-right" />
      </button>
    </nav>
  );
}
