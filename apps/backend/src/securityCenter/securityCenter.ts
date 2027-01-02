import {
  SECURITY_PAGE,
  type AlertReview,
  type ApprovalHistory,
  type ApprovalRecord,
  type AuditCategory,
  type AuditOutcome,
  type BackupOverview,
  type SecurityAlert,
  type SecurityLog,
  type SecurityOverview,
  type SecurityProblem,
  type SecurityProblemType,
  type Severity,
} from '@office/shared';
import type { Roster } from '../agents/roster.ts';
import type { Audit, AuditEntry } from '../audit/audit.ts';
import type { Backups } from '../backups/backups.ts';
import { ENABLED_TOOLS } from '../security/gateway.ts';
import type { ToolName } from '../security/tools.ts';
import type { Approval } from '../supervision/approvalStore.ts';
import type { Approvals } from '../supervision/approvals.ts';
import { severityOf, toSecurityEvent } from './classify.ts';

const DAY = 24 * 60 * 60_000;
/** Also with weekly backups, one of them may be missed. */
const OLD_BACKUP = 14 * DAY;
const MOST_EVENTS = 8;
const MOST_UNREVIEWED = 50;
const MOST_REVIEWED = 20;
const KEY_EVENTS: readonly string[] = [
  'recovery-key-checked',
  'recovery-key-changed',
  // It was used, so it is the right one.
  'keychain-renewed',
];
/** They need the isolated runner, which doesn't exist. */
const RUNS_CODE: readonly ToolName[] = ['tests.run'];

export interface LogFilter {
  agentId?: string;
  category?: AuditCategory;
  outcome?: AuditOutcome;
  /** Milliseconds since 1970, from this one on. */
  from?: number;
  /** And before this one. */
  to?: number;
}

interface SecurityCenterOptions {
  audit: Pick<Audit, 'look' | 'find' | 'demand'>;
  approvals: Pick<Approvals, 'pending' | 'decided'>;
  roster: Pick<Roster, 'all' | 'damagedPermissions'>;
  backups?: Pick<Backups, 'overview'> | undefined;
  isPaused: () => boolean;
  now?: () => number;
}

/**
 * Entries that are alerts, with their severity. Those with a number that the
 * CEO has reviewed are marked. When two logs were joined by a restore, entries
 * got new numbers, so earlier reviews don't count: better to show an alert
 * again than to hide one.
 */
function alertsIn(entries: readonly AuditEntry[]): SecurityAlert[] {
  const joined = entries.findLast(
    ({ event }) => 'log' in event && event.log === 'joined',
  );
  const reviews = entries.flatMap(({ sequence, event }) =>
    event.type === 'alerts-reviewed' && sequence > (joined?.sequence ?? 0)
      ? [[event.first, Math.min(event.last, sequence)] as const]
      : [],
  );
  return entries.flatMap((entry) => {
    const severity = severityOf(entry.event);
    if (!severity) return [];
    const reviewed = reviews.some(
      ([first, last]) => first <= entry.sequence && entry.sequence <= last,
    );
    return [{ ...toSecurityEvent(entry), severity, reviewed }];
  });
}

/** First what is to be reviewed, the latest first. */
function alertListOf(
  entries: readonly AuditEntry[],
): NonNullable<SecurityOverview['alerts']> {
  const alerts = alertsIn(entries).toReversed();
  const unreviewed = alerts.filter(({ reviewed }) => !reviewed);
  return {
    unreviewed: unreviewed.length,
    shown: [
      ...unreviewed.slice(0, MOST_UNREVIEWED),
      ...alerts.filter(({ reviewed }) => reviewed).slice(0, MOST_REVIEWED),
    ],
  };
}

const toRecord = ({
  id,
  agentId,
  taskId,
  tool,
  scope,
  state,
  reason,
  outcome,
  requestedAt,
  decidedAt,
  endedAt,
  test,
}: Approval): ApprovalRecord => ({
  id,
  agentId,
  taskId,
  tool,
  scope,
  state: state as ApprovalRecord['state'],
  reason,
  outcome: outcome as ApprovalRecord['outcome'],
  requestedAt,
  decidedAt,
  endedAt,
  test,
});

/** When recovering was last tried with success, as far as it is known. */
function recoveryIn(
  entries: readonly AuditEntry[],
): NonNullable<SecurityOverview['recovery']> {
  const key = entries.findLast(({ event: { type } }) =>
    KEY_EVENTS.includes(type),
  );
  const test = entries.findLast(({ event }) => event.type === 'backup-tested');
  return {
    // A new key has not been tried yet.
    keyCheckedAt:
      key && key.event.type !== 'recovery-key-changed' ? key.at : null,
    restoreTestedAt: test?.at ?? null,
  };
}

/** Null if it throws: that it is in order must never be a guess. */
function attempt<Result>(work: () => Result): Result | null {
  try {
    return work();
  } catch {
    return null;
  }
}

/**
 * What the CEO sees of the security of the office. Everything is read when it
 * is asked for, from where it is really decided. Nothing is estimated, and the
 * only thing that it changes is that alerts were reviewed.
 */
export function createSecurityCenter({
  audit,
  approvals,
  roster,
  backups,
  isPaused,
  now = Date.now,
}: SecurityCenterOptions) {
  async function readBackups(): Promise<BackupOverview | null> {
    try {
      return (await backups?.overview()) ?? null;
    } catch {
      return null;
    }
  }

  return {
    async overview(): Promise<SecurityOverview> {
      // First, because everything after it is of the same moment.
      const saved = await readBackups();
      const at = now();
      const log = attempt(() => audit.look());
      const damaged = attempt(() => roster.damagedPermissions());
      const problems: SecurityProblem[] = [];
      const add = (
        isTrue: boolean,
        type: SecurityProblemType,
        severity: Severity,
      ) => {
        if (isTrue) problems.push({ type, severity });
      };

      if (!log) add(true, 'audit-unreadable', 'critical');
      else {
        const { changed, missing, foreign, marker } = log.damage;
        add(
          changed + missing + foreign > 0 || marker,
          'audit-damaged',
          'critical',
        );
        add(!log.saving, 'audit-not-saving', 'critical');
      }
      add(!damaged, 'permissions-unreadable', 'critical');
      for (const agentId of damaged ?? []) {
        problems.push({
          type: 'permissions-damaged',
          severity: 'critical',
          agentId,
        });
      }
      if (!saved) add(true, 'backups-unreadable', 'warning');
      else {
        const { lastSuccessAt, hasRecoveryKey, destination } = saved;
        const newest = saved.backups.find(
          ({ createdAt, state }) =>
            state === 'ok' && createdAt === lastSuccessAt,
        );
        add(!hasRecoveryKey, 'recovery-key-missing', 'warning');
        add(saved.failing, 'backup-failing', 'warning');
        add(lastSuccessAt === null, 'backup-missing', 'warning');
        add(
          lastSuccessAt !== null && at - lastSuccessAt > OLD_BACKUP,
          'backup-old',
          'warning',
        );
        // Made before there was a recovery key.
        add(
          hasRecoveryKey && newest?.portable === false,
          'backup-only-here',
          'warning',
        );
        add(
          destination !== null && !saved.destinationReady,
          'backup-folder-missing',
          'notice',
        );
      }

      return {
        at,
        audit: log && {
          damage: log.damage,
          saving: log.saving,
          entries: log.entries.length,
          since: log.entries[0]?.at ?? null,
        },
        permissions: damaged && { damaged, employees: roster.all().length },
        paused: isPaused(),
        pending: approvals.pending().length,
        execution: RUNS_CODE.some((tool) => ENABLED_TOOLS.has(tool)),
        backups: saved && {
          hasRecoveryKey: saved.hasRecoveryKey,
          lastSuccessAt: saved.lastSuccessAt,
          failing: saved.failing,
        },
        recovery: log && recoveryIn(log.entries),
        problems,
        events:
          log &&
          log.entries.slice(-MOST_EVENTS).toReversed().map(toSecurityEvent),
        alerts: log && alertListOf(log.entries),
      };
    },

    /** The latest first. `before` is the number where the last page ended. */
    log(
      { agentId, category, outcome, from, to }: LogFilter,
      before?: number,
    ): SecurityLog {
      const found = audit
        .find(
          (entry) => {
            const { at, event } = entry;
            if (from !== undefined && at < from) return false;
            if (to !== undefined && at >= to) return false;
            if (
              agentId !== undefined &&
              !('agentId' in event && event.agentId === agentId)
            ) {
              return false;
            }
            const kind = toSecurityEvent(entry);
            return (
              (category === undefined || kind.category === category) &&
              (outcome === undefined || kind.outcome === outcome)
            );
          },
          SECURITY_PAGE + 1,
          before,
        )
        .map(toSecurityEvent);
      const entries = found.slice(0, SECURITY_PAGE);
      return {
        entries,
        next:
          found.length > SECURITY_PAGE
            ? (entries.at(-1)?.sequence ?? null)
            : null,
      };
    },

    /** Undefined if the page before it is not there any more. */
    approvals(after?: string): ApprovalHistory | undefined {
      const all = approvals.decided();
      const start =
        after === undefined ? 0 : all.findIndex(({ id }) => id === after) + 1;
      if (after !== undefined && start === 0) return undefined;
      const records = all.slice(start, start + SECURITY_PAGE).map(toRecord);
      return {
        records,
        next:
          start + SECURITY_PAGE < all.length
            ? (records.at(-1)?.id ?? null)
            : null,
      };
    },

    /**
     * Saved as an entry of the audit log, which is sealed and says when. Only
     * for alerts that are there and not reviewed yet. Throws if it can't be
     * saved.
     */
    review({ first, last }: AlertReview): boolean {
      const { entries } = audit.look();
      const isThere = alertsIn(entries).some(
        ({ sequence, reviewed }) =>
          !reviewed && first <= sequence && sequence <= last,
      );
      // Nothing that comes later may be reviewed in advance.
      if (!isThere || last > (entries.at(-1)?.sequence ?? 0)) return false;
      audit.demand({ type: 'alerts-reviewed', first, last });
      return true;
    },
  };
}

export type SecurityCenter = ReturnType<typeof createSecurityCenter>;
