import {
  DATA_KINDS,
  FILE_AREAS,
  INITIAL_TEAM,
  type ApiErrorCode,
  type AuditEventType,
  type AuditReason,
  type BackupKind,
  type BackupProblem,
} from '@office/shared';
import type { DenialReason } from '../security/gateway.ts';
import { fixedScopes } from '../security/grants.ts';
import { isToolName, TOOLS, type ToolName } from '../security/tools.ts';
import type {
  ApprovalOutcome,
  WithdrawalReason,
} from '../supervision/approvalStore.ts';

/** Why work had to stop that was allowed before, or is no longer safe. */
const STOPS = [
  'access_revoked',
  'file_revoked',
  'memory_revoked',
  'not_allowed',
  'not_shared',
] as const;
export type StopReason = (typeof STOPS)[number];

/** Not for other ends, such as a model that doesn't answer. */
export const isStopReason = (problem: unknown): problem is StopReason =>
  STOPS.some((one) => one === problem);

/** Why a request for approval was withdrawn. */
const WITHDRAWALS = [
  'paused',
  'signed_out',
  'restarted',
  'restored',
  'not_allowed',
  'changed',
  'clock_changed',
] as const satisfies WithdrawalReason[];

const OUTCOMES = [
  'succeeded',
  'failed',
  'unknown',
] as const satisfies ApprovalOutcome[];

/** Why something was refused. Only codes, never the text of an error. */
export const REASONS: readonly AuditReason[] = [
  ...STOPS,
  ...WITHDRAWALS,
  'approval_required',
  ...([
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
  ] satisfies (DenialReason | ApiErrorCode)[]),
  ...([
    'damaged',
    'other_key',
    'too_new',
    'no_space',
    'no_access',
    'unreachable',
    'in_use',
    'failed',
  ] satisfies BackupProblem[]),
];

const SCOPES: ReadonlySet<string> = new Set([
  ...(Object.keys(TOOLS) as ToolName[]).flatMap(fixedScopes),
  // Also the one that nobody can be given, because that is refused.
  ...FILE_AREAS,
  ...INITIAL_TEAM.departments.map(({ id }) => id),
]);

const BACKUP_KINDS = [
  'automatic',
  'manual',
  'before-restore',
] satisfies BackupKind[];
/** The present one, both, or the one from the backup. */
const KEPT_LOGS = ['present', 'joined', 'restored'] as const;
export type KeptLog = (typeof KEPT_LOGS)[number];

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const isId = (text: string) => UUID.test(text);

/**
 * Everything that an entry can hold. Each one is an ID or a word from a fixed
 * list, so there is no place for a name, a text, a path or a password.
 */
const TEXTS = {
  agentId: (text: string) => /^agent-\d{2,4}$/.test(text) || isId(text),
  taskId: isId,
  /** The task of the CEO to which a part belongs. */
  missionId: isId,
  conversationId: isId,
  meetingId: isId,
  fileId: isId,
  approvalId: isId,
  backupId: (text: string) =>
    /^office-backup-\d{8}-\d{6}-[\da-f]{8}$/.test(text),
  kind: (text: string) => BACKUP_KINDS.some((one) => one === text),
  /** Which kind of data was exported or deleted. */
  data: (text: string) => DATA_KINDS.some((one) => one === text),
  outcome: (text: string) => OUTCOMES.some((one) => one === text),
  /** Which audit log counts after a restore. */
  log: (text: string) => KEPT_LOGS.some((one) => one === text),
  tool: isToolName,
  scope: (text: string) => SCOPES.has(text),
  reason: (text: string) => REASONS.some((one) => one === text),
} as const;

/** Too small for a card or telephone number. */
const LARGEST = 1_000_000_000;
const NUMBERS = [
  'version',
  'count',
  'changed',
  'missing',
  'foreign',
  'marker',
  'added',
  'removed',
  'restoredFrom',
  'first',
  'last',
  /** 1 if the CEO only tried the controls. */
  'test',
  /** 1 if it was old, and the CEO has chosen that such data goes. */
  'automatic',
] as const;

type TextField = keyof typeof TEXTS;
type NumberField = (typeof NUMBERS)[number];
type Field = TextField | NumberField;

interface Shape {
  needs: readonly Field[];
  may: readonly Field[];
}

/** What a piece of work belongs to, so that its entries can be found. */
const WORK = ['taskId', 'missionId', 'conversationId', 'meetingId'] as const;
const APPROVAL = {
  needs: ['approvalId', 'agentId', 'tool', 'scope'],
  may: ['taskId', 'missionId', 'fileId', 'reason', 'test'],
} as const;

/**
 * What can be recorded. The first three are about the log itself. In the
 * others, `count` says how often the same has happened again.
 */
export const AUDIT_EVENTS = {
  'audit-started': { needs: [], may: [] },
  'audit-damaged': {
    needs: ['changed', 'missing', 'foreign', 'marker'],
    may: [],
  },
  /** For a while nothing could be saved. So many entries were lost by it. */
  'audit-interrupted': { needs: ['count'], may: [] },
  /** The CEO has seen the alerts with these numbers, from and to. */
  'alerts-reviewed': { needs: ['first', 'last'], may: [] },

  'password-set': { needs: [], may: [] },
  'password-changed': { needs: [], may: [] },
  'password-reset': { needs: [], may: [] },
  'signed-in': { needs: [], may: [] },
  'signed-out': { needs: [], may: [] },
  'signed-out-everywhere': { needs: [], may: [] },
  'sign-in-refused': { needs: ['reason'], may: ['count'] },
  /** Asked for again before something important. */
  'password-refused': { needs: ['reason'], may: ['count'] },
  /** From another page or program, or without a session. */
  'request-refused': { needs: ['reason'], may: ['count'] },

  'permissions-changed': {
    needs: ['agentId', 'version', 'added', 'removed'],
    may: [],
  },
  'permissions-refused': { needs: ['agentId', 'reason'], may: ['count'] },
  'permissions-damaged': { needs: ['agentId'], may: [] },
  'profile-changed': { needs: ['agentId', 'version'], may: ['restoredFrom'] },
  'models-changed': { needs: [], may: [] },

  'tool-refused': {
    needs: ['agentId', 'reason'],
    may: [...WORK, 'tool', 'scope', 'fileId', 'count'],
  },
  'work-stopped': {
    needs: ['agentId', 'reason'],
    may: [...WORK, 'count'],
  },
  'file-read': {
    needs: ['agentId', 'fileId', 'version'],
    may: [...WORK, 'scope'],
  },

  'approval-requested': APPROVAL,
  'approval-approved': APPROVAL,
  'approval-denied': APPROVAL,
  'approval-expired': APPROVAL,
  /** Withdrawn, with the reason. */
  'approval-cancelled': APPROVAL,
  'approval-consumed': APPROVAL,
  'approval-finished': {
    needs: [...APPROVAL.needs, 'outcome'],
    may: ['taskId', 'missionId', 'fileId'],
  },
  /** Changed from outside, or missing. They no longer count. */
  'approvals-damaged': { needs: ['count'], may: [] },
  'clock-set-back': { needs: [], may: [] },

  'office-paused': { needs: [], may: [] },
  'office-paused-in-terminal': { needs: [], may: [] },
  /** Once for each pause. The report says what it is about. */
  'stop-unconfirmed': { needs: [], may: [] },
  'office-resumed': { needs: [], may: [] },

  'backup-created': { needs: ['backupId', 'kind'], may: [] },
  'backup-failed': { needs: ['kind', 'reason'], may: [] },
  'backup-refused': { needs: ['backupId', 'reason'], may: ['count'] },
  'backup-deleted': { needs: ['backupId'], may: [] },
  /** Restored for a test. Nothing was replaced. */
  'backup-tested': { needs: ['backupId'], may: [] },
  'backup-restored': { needs: ['log'], may: ['backupId'] },
  'restore-failed': { needs: [], may: ['backupId', 'reason'] },
  'copy-restored': { needs: ['log'], may: [] },
  'recovery-key-changed': { needs: [], may: [] },
  /** Tried in the terminal, without changing anything. */
  'recovery-key-checked': { needs: [], may: [] },
  'recovery-key-refused': { needs: [], may: [] },
  'keychain-renewed': { needs: [], may: [] },
  /** One for each kind. `count` is the number of its entries. */
  'data-exported': { needs: ['data', 'count'], may: [] },
  /** For good. The same, and what the CEO has chosen to delete. */
  'data-deleted': {
    needs: ['data', 'count'],
    may: ['taskId', 'meetingId', 'agentId', 'version', 'automatic'],
  },
  /** Old data is deleted by itself from now on. `count` is the number of rules. */
  'retention-enabled': { needs: ['count'], may: [] },
  /** With a reason if the office did that by itself. */
  'retention-disabled': { needs: [], may: ['reason'] },
  /** Copies from before upgrades. */
  'copies-deleted': { needs: ['count'], may: [] },
} as const satisfies Record<AuditEventType, Shape>;

/** What can happen very often, and is then counted. */
export const isRepeatable = ({ type }: AuditEvent): boolean =>
  (AUDIT_EVENTS[type] as Shape).may.includes('count');

type Events = typeof AUDIT_EVENTS;
type Value<One> = One extends NumberField ? number : string;

export type AuditEvent = {
  [Type in keyof Events]: { type: Type } & {
    [One in Events[Type]['needs'][number]]: Value<One>;
  } & { [One in Events[Type]['may'][number]]?: Value<One> };
}[keyof Events];

const isNumberField = (field: Field): field is NumberField =>
  NUMBERS.some((one) => one === field);

function isValue(field: Field, value: unknown): value is string | number {
  if (isNumberField(field)) {
    return (
      Number.isInteger(value) && Number(value) >= 0 && Number(value) <= LARGEST
    );
  }
  return typeof value === 'string' && TEXTS[field](value);
}

/**
 * The checked entry, or undefined if anything is missing, wrong or extra. Used
 * before an entry is saved, and again when it is read.
 */
export function readAuditEvent(given: unknown): AuditEvent | undefined {
  if (typeof given !== 'object' || given === null) return undefined;
  const { type, ...fields } = given as Record<string, unknown>;
  if (typeof type !== 'string' || !Object.hasOwn(AUDIT_EVENTS, type)) {
    return undefined;
  }
  const { needs, may }: Shape = AUDIT_EVENTS[type as keyof Events];
  const allowed = [...needs, ...may];
  const names = Object.keys(fields);
  if (
    !needs.every((name) => names.includes(name)) ||
    !names.every((name) => {
      const field = allowed.find((one) => one === name);
      return field !== undefined && isValue(field, fields[name]);
    })
  ) {
    return undefined;
  }
  return { type, ...fields } as AuditEvent;
}
