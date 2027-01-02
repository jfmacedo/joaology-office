/** What the Security Center shows. Only for the CEO, and never for an agent. */
export const SECURITY_PATH = '/api/security';
export const SECURITY_LOG_PATH = `${SECURITY_PATH}/log`;
export const SECURITY_APPROVALS_PATH = `${SECURITY_PATH}/approvals`;
export const SECURITY_REVIEW_PATH = `${SECURITY_PATH}/alerts/review`;

/** So many entries are on one page of a list. */
export const SECURITY_PAGE = 25;

/** Every kind of entry in the audit log. */
export const AUDIT_EVENT_TYPES = [
  'audit-started',
  'audit-damaged',
  'audit-interrupted',
  'alerts-reviewed',
  'password-set',
  'password-changed',
  'password-reset',
  'signed-in',
  'signed-out',
  'signed-out-everywhere',
  'sign-in-refused',
  'password-refused',
  'request-refused',
  'permissions-changed',
  'permissions-refused',
  'permissions-damaged',
  'profile-changed',
  'models-changed',
  'tool-refused',
  'work-stopped',
  'file-read',
  'approval-requested',
  'approval-approved',
  'approval-denied',
  'approval-expired',
  'approval-cancelled',
  'approval-consumed',
  'approval-finished',
  'approvals-damaged',
  'clock-set-back',
  'office-paused',
  'office-paused-in-terminal',
  'stop-unconfirmed',
  'office-resumed',
  'backup-created',
  'backup-failed',
  'backup-refused',
  'backup-deleted',
  'backup-tested',
  'backup-restored',
  'restore-failed',
  'copy-restored',
  'recovery-key-changed',
  'recovery-key-checked',
  'recovery-key-refused',
  'keychain-renewed',
  'data-exported',
  'data-deleted',
  'retention-enabled',
  'retention-disabled',
  'copies-deleted',
] as const;
export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

/** Every reason that an entry can give. Codes, and never the text of an error. */
export const AUDIT_REASONS = [
  'access_revoked',
  'file_revoked',
  'memory_revoked',
  'not_allowed',
  'not_shared',
  'paused',
  'signed_out',
  'restarted',
  'restored',
  'changed',
  'clock_changed',
  'approval_required',
  'forbidden_tool',
  'invalid_parameters',
  'invalid_proposal',
  'no_task',
  'out_of_scope',
  'tool_disabled',
  'tool_not_granted',
  'unknown_agent',
  'unknown_tool',
  'invalid_password',
  'invalid_setup_code',
  'too_many_attempts',
  'forbidden_origin',
  'not_authenticated',
  'csrf_failed',
  'not_available',
  'not_confirmed',
  'damaged',
  'other_key',
  'too_new',
  'no_space',
  'no_access',
  'unreachable',
  'in_use',
  'failed',
] as const;
export type AuditReason = (typeof AUDIT_REASONS)[number];

export const AUDIT_CATEGORIES = [
  'access',
  'employees',
  'work',
  'approvals',
  'office',
  'backups',
  'audit',
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

/**
 * `stopped`: it was allowed, and ended before it was done. `problem`: damage,
 * or nobody knows how it ended.
 */
export const AUDIT_OUTCOMES = [
  'done',
  'refused',
  'stopped',
  'failed',
  'problem',
] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

/** From the most to the least serious. */
export const SEVERITIES = ['critical', 'warning', 'notice'] as const;
export type Severity = (typeof SEVERITIES)[number];

/** An ID, a small number or a word from a fixed list. Never a text. */
export const SECURITY_DETAILS = [
  'agentId',
  'taskId',
  'missionId',
  'tool',
  'scope',
  'reason',
  'kind',
  'data',
  'outcome',
  'version',
  'count',
  'changed',
  'missing',
  'foreign',
  'added',
  'removed',
  'test',
  'automatic',
] as const;
export type SecurityDetail = (typeof SECURITY_DETAILS)[number];

export interface SecurityEvent {
  /** Its number in the audit log. */
  sequence: number;
  at: number;
  type: AuditEventType;
  category: AuditCategory;
  outcome: AuditOutcome;
  details: Readonly<Partial<Record<SecurityDetail, string | number>>>;
}

/** An entry that the CEO should look at. */
export interface SecurityAlert extends SecurityEvent {
  severity: Severity;
  reviewed: boolean;
}

/** What is wrong now. It goes when it is solved, and not when it is read. */
export const SECURITY_PROBLEMS = [
  'audit-damaged',
  'audit-unreadable',
  'audit-not-saving',
  'permissions-damaged',
  'permissions-unreadable',
  'recovery-key-missing',
  'backups-unreadable',
  'backup-missing',
  'backup-failing',
  'backup-old',
  'backup-only-here',
  'backup-folder-missing',
] as const;
export type SecurityProblemType = (typeof SECURITY_PROBLEMS)[number];
export interface SecurityProblem {
  type: SecurityProblemType;
  severity: Severity;
  /** Only for `permissions-damaged`. */
  agentId?: string;
}

/** What doesn't fit in the audit log. */
export interface AuditDamageCounts {
  changed: number;
  missing: number;
  foreign: number;
  marker: boolean;
}

/** Null is always "could not be checked", and never "in order". */
export interface SecurityOverview {
  at: number;
  audit: {
    damage: AuditDamageCounts;
    /** False while entries wait because they can't be saved. */
    saving: boolean;
    entries: number;
    /** When the oldest entry was made. */
    since: number | null;
  } | null;
  permissions: {
    /** Whose stored permissions can't be trusted. They have none. */
    damaged: readonly string[];
    employees: number;
  } | null;
  paused: boolean;
  /** Requests that wait for the CEO. */
  pending: number;
  /** Whether employees can run code. */
  execution: boolean;
  backups: {
    hasRecoveryKey: boolean;
    lastSuccessAt: number | null;
    failing: boolean;
  } | null;
  /** From the audit log, so of the last 90 days. */
  recovery: {
    /** The present recovery key was typed and was right. */
    keyCheckedAt: number | null;
    /** A backup was restored for a test. */
    restoreTestedAt: number | null;
  } | null;
  problems: readonly SecurityProblem[];
  /** The latest ones first. Null if the log can't be read. */
  events: readonly SecurityEvent[] | null;
  alerts: {
    /** Of those that are kept. Maybe more than the ones in `shown`. */
    unreviewed: number;
    /** First those to review, then the latest reviewed ones. */
    shown: readonly SecurityAlert[];
  } | null;
}

/** One page. `next` continues it, and is null at the end. */
export interface SecurityLog {
  entries: readonly SecurityEvent[];
  next: number | null;
}

export const APPROVAL_RECORD_STATES = [
  'approved',
  'denied',
  'expired',
  'withdrawn',
  'consumed',
] as const;
export type ApprovalRecordState = (typeof APPROVAL_RECORD_STATES)[number];
export const APPROVAL_RESULTS = ['succeeded', 'failed', 'unknown'] as const;
export type ApprovalResult = (typeof APPROVAL_RESULTS)[number];

/** A request that was decided or has ended. Its details are erased. */
export interface ApprovalRecord {
  id: string;
  agentId: string;
  taskId: string | null;
  tool: string;
  scope: string;
  state: ApprovalRecordState;
  /** Only if it was withdrawn. */
  reason: string | null;
  /** Of the attempt that used it. Null while it runs. */
  outcome: ApprovalResult | null;
  requestedAt: number;
  decidedAt: number | null;
  endedAt: number | null;
  /** The CEO only tried the controls. */
  test: boolean;
}

export interface ApprovalHistory {
  records: readonly ApprovalRecord[];
  next: string | null;
}

/** Numbers of entries, from and to, as they were shown. */
export interface AlertReview {
  first: number;
  last: number;
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;
const isOneOf = (choices: readonly string[], value: unknown) =>
  choices.some((one) => one === value);
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;
const isTime = (value: unknown) => isCount(value) && value <= 8.64e15;
const isNullOr = (value: unknown, isRight: (value: unknown) => boolean) =>
  value === null || isRight(value);
const isText = (value: unknown) => typeof value === 'string';
const isListOf = (value: unknown, isRight: (value: unknown) => boolean) =>
  Array.isArray(value) && value.every(isRight);

function isSecurityEvent(value: unknown): value is SecurityEvent {
  return (
    isObject(value) &&
    isCount(value.sequence) &&
    isTime(value.at) &&
    isOneOf(AUDIT_EVENT_TYPES, value.type) &&
    isOneOf(AUDIT_CATEGORIES, value.category) &&
    isOneOf(AUDIT_OUTCOMES, value.outcome) &&
    isObject(value.details) &&
    Object.entries(value.details).every(
      ([name, one]) =>
        isOneOf(SECURITY_DETAILS, name) && (isText(one) || isCount(one)),
    )
  );
}

const isAlert = (value: unknown) =>
  isSecurityEvent(value) &&
  'severity' in value &&
  isOneOf(SEVERITIES, value.severity) &&
  'reviewed' in value &&
  typeof value.reviewed === 'boolean';

const isProblem = (value: unknown) =>
  isObject(value) &&
  isOneOf(SECURITY_PROBLEMS, value.type) &&
  isOneOf(SEVERITIES, value.severity) &&
  (value.agentId === undefined || isText(value.agentId));

const isAuditState = (value: unknown) =>
  isObject(value) &&
  isObject(value.damage) &&
  isCount(value.damage.changed) &&
  isCount(value.damage.missing) &&
  isCount(value.damage.foreign) &&
  typeof value.damage.marker === 'boolean' &&
  typeof value.saving === 'boolean' &&
  isCount(value.entries) &&
  isNullOr(value.since, isTime);

/** Validates an untrusted value before it is used. */
export function isSecurityOverview(value: unknown): value is SecurityOverview {
  return (
    isObject(value) &&
    isTime(value.at) &&
    isNullOr(value.audit, isAuditState) &&
    isNullOr(
      value.permissions,
      (one) =>
        isObject(one) &&
        isListOf(one.damaged, isText) &&
        isCount(one.employees),
    ) &&
    typeof value.paused === 'boolean' &&
    isCount(value.pending) &&
    typeof value.execution === 'boolean' &&
    isNullOr(
      value.backups,
      (one) =>
        isObject(one) &&
        typeof one.hasRecoveryKey === 'boolean' &&
        isNullOr(one.lastSuccessAt, isTime) &&
        typeof one.failing === 'boolean',
    ) &&
    isNullOr(
      value.recovery,
      (one) =>
        isObject(one) &&
        isNullOr(one.keyCheckedAt, isTime) &&
        isNullOr(one.restoreTestedAt, isTime),
    ) &&
    isListOf(value.problems, isProblem) &&
    isNullOr(value.events, (one) => isListOf(one, isSecurityEvent)) &&
    isNullOr(
      value.alerts,
      (one) =>
        isObject(one) &&
        isCount(one.unreviewed) &&
        isListOf(one.shown, isAlert),
    )
  );
}

/** Validates an untrusted value before it is used. */
export function isSecurityLog(value: unknown): value is SecurityLog {
  return (
    isObject(value) &&
    isListOf(value.entries, isSecurityEvent) &&
    isNullOr(value.next, isCount)
  );
}

/** Validates an untrusted value before it is used. */
export function isApprovalHistory(value: unknown): value is ApprovalHistory {
  return (
    isObject(value) &&
    isNullOr(value.next, isText) &&
    isListOf(
      value.records,
      (one) =>
        isObject(one) &&
        [one.id, one.agentId, one.tool, one.scope].every(isText) &&
        isNullOr(one.taskId, isText) &&
        isOneOf(APPROVAL_RECORD_STATES, one.state) &&
        isNullOr(one.reason, isText) &&
        isNullOr(one.outcome, (it) => isOneOf(APPROVAL_RESULTS, it)) &&
        isTime(one.requestedAt) &&
        isNullOr(one.decidedAt, isTime) &&
        isNullOr(one.endedAt, isTime) &&
        typeof one.test === 'boolean',
    )
  );
}

/** Validates an untrusted value before it is used. */
export function isAlertReview(value: unknown): value is AlertReview {
  return (
    isObject(value) &&
    Object.keys(value).length === 2 &&
    isCount(value.first) &&
    isCount(value.last) &&
    value.first > 0 &&
    value.first <= value.last
  );
}
