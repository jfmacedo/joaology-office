import {
  SECURITY_DETAILS,
  type AuditCategory,
  type AuditEventType,
  type AuditOutcome,
  type SecurityEvent,
  type Severity,
} from '@office/shared';
import type { AuditEntry } from '../audit/audit.ts';
import type { AuditEvent } from '../audit/events.ts';

const KINDS: Record<AuditEventType, readonly [AuditCategory, AuditOutcome]> = {
  'audit-started': ['audit', 'done'],
  'audit-damaged': ['audit', 'problem'],
  'audit-interrupted': ['audit', 'problem'],
  'alerts-reviewed': ['audit', 'done'],
  'password-set': ['access', 'done'],
  'password-changed': ['access', 'done'],
  'password-reset': ['access', 'done'],
  'signed-in': ['access', 'done'],
  'signed-out': ['access', 'done'],
  'signed-out-everywhere': ['access', 'done'],
  'sign-in-refused': ['access', 'refused'],
  'password-refused': ['access', 'refused'],
  'request-refused': ['access', 'refused'],
  'permissions-changed': ['employees', 'done'],
  'permissions-refused': ['employees', 'refused'],
  'permissions-damaged': ['employees', 'problem'],
  'profile-changed': ['employees', 'done'],
  'models-changed': ['employees', 'done'],
  'tool-refused': ['work', 'refused'],
  'work-stopped': ['work', 'stopped'],
  'file-read': ['work', 'done'],
  'approval-requested': ['approvals', 'done'],
  'approval-approved': ['approvals', 'done'],
  'approval-denied': ['approvals', 'refused'],
  'approval-expired': ['approvals', 'stopped'],
  'approval-cancelled': ['approvals', 'stopped'],
  'approval-consumed': ['approvals', 'done'],
  'approval-finished': ['approvals', 'done'],
  'approvals-damaged': ['approvals', 'problem'],
  'clock-set-back': ['approvals', 'problem'],
  'office-paused': ['office', 'done'],
  'office-paused-in-terminal': ['office', 'done'],
  'stop-unconfirmed': ['office', 'problem'],
  'office-resumed': ['office', 'done'],
  'backup-created': ['backups', 'done'],
  'backup-failed': ['backups', 'failed'],
  'backup-refused': ['backups', 'refused'],
  'backup-deleted': ['backups', 'done'],
  'backup-tested': ['backups', 'done'],
  'backup-restored': ['backups', 'done'],
  'restore-failed': ['backups', 'failed'],
  'copy-restored': ['backups', 'done'],
  'recovery-key-changed': ['backups', 'done'],
  'recovery-key-checked': ['backups', 'done'],
  'recovery-key-refused': ['backups', 'refused'],
  'keychain-renewed': ['backups', 'done'],
  'data-exported': ['access', 'done'],
  'data-deleted': ['access', 'done'],
  'retention-enabled': ['access', 'done'],
  'retention-disabled': ['access', 'done'],
  'copies-deleted': ['backups', 'done'],
};

function outcomeOf(event: AuditEvent): AuditOutcome {
  if (event.type === 'approval-finished') {
    if (event.outcome === 'failed') return 'failed';
    if (event.outcome === 'unknown') return 'problem';
  }
  return KINDS[event.type][1];
}

/** What nobody may ever do, or what no employee has a reason to try. */
const NEVER: readonly string[] = [
  'forbidden_tool',
  'tool_disabled',
  'unknown_agent',
  'unknown_tool',
];

/**
 * How serious an entry is, or undefined if it is nothing to look at. Fixed
 * rules, so that the same always means the same. A refusal is a control that
 * has worked. It is a warning only if it can be an attack.
 */
export function severityOf(event: AuditEvent): Severity | undefined {
  switch (event.type) {
    case 'audit-damaged':
    case 'permissions-damaged':
    case 'approvals-damaged':
      return 'critical';
    case 'audit-interrupted':
    case 'clock-set-back':
    case 'stop-unconfirmed':
    case 'backup-failed':
    case 'backup-refused':
    case 'restore-failed':
      return 'warning';
    case 'sign-in-refused':
    case 'password-refused':
      return event.reason === 'too_many_attempts' ? 'warning' : 'notice';
    case 'request-refused':
      // A page that was open when the session ended has no session either.
      return event.reason === 'not_authenticated' ? undefined : 'warning';
    case 'tool-refused':
      return NEVER.includes(event.reason) ? 'warning' : undefined;
    // The office has done it by itself, and the CEO decides again.
    case 'retention-disabled':
      return event.reason === undefined ? undefined : 'notice';
    // Done in the terminal, where this page doesn't show who it was.
    case 'password-reset':
    case 'recovery-key-changed':
    case 'recovery-key-refused':
    case 'keychain-renewed':
    case 'copy-restored':
      return 'notice';
    // Everything is as it was at another time, also permissions.
    case 'backup-restored':
      return 'notice';
    default:
      return undefined;
  }
}

/** Only the fields that the page shows, one by one. */
export function toSecurityEvent({
  sequence,
  at,
  event,
}: AuditEntry): SecurityEvent {
  const { type, ...fields } = event;
  const given: Readonly<Record<string, string | number>> = fields;
  return {
    sequence,
    at,
    type,
    category: KINDS[type][0],
    outcome: outcomeOf(event),
    details: Object.fromEntries(
      SECURITY_DETAILS.flatMap((name) => {
        const value = given[name];
        return value === undefined ? [] : [[name, value]];
      }),
    ),
  };
}
