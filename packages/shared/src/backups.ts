export const BACKUPS_PATH = '/api/backups';

/** How often a backup is made by itself while the office runs. */
export const BACKUP_FREQUENCIES = ['twice-daily', 'daily', 'weekly'] as const;
export type BackupFrequency = (typeof BACKUP_FREQUENCIES)[number];

export const BACKUP_LIMITS = {
  keepDaily: { min: 1, max: 60 },
  keepWeekly: { min: 0, max: 52 },
} as const;

export interface BackupSettings {
  automatic: boolean;
  frequency: BackupFrequency;
  /** The newest automatic backup of each of so many days is kept. */
  keepDaily: number;
  /** And the newest one of each of so many weeks. */
  keepWeekly: number;
}

export const DEFAULT_BACKUP_SETTINGS: BackupSettings = {
  automatic: true,
  frequency: 'daily',
  keepDaily: 7,
  keepWeekly: 4,
};

export interface BackupChoices extends BackupSettings {
  /** A folder of the CEO, such as one on an external disk. Null for none. */
  destination: string | null;
}

export const LONGEST_DESTINATION = 1_000;

/** Only automatic ones are ever deleted by themselves. */
export const BACKUP_KINDS = ['automatic', 'manual', 'before-restore'] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];

/**
 * `other_key`: it belongs to other data, such as an office on another Mac, and
 * opens only in the terminal. `too_new`: from a later version of the office.
 */
export const BACKUP_STATES = ['ok', 'damaged', 'other_key', 'too_new'] as const;
export type BackupState = (typeof BACKUP_STATES)[number];

export interface BackupContents {
  employees: number;
  tasks: number;
  memories: number;
  files: number;
  /** Missing in backups from before conversations were saved. */
  conversations?: number;
}

export interface Backup {
  /** Also the name of its folder. */
  id: string;
  createdAt: number;
  kind: BackupKind;
  state: BackupState;
  /** Bytes, before copies on the same disk share their place. */
  size: number;
  /** Where it is. */
  local: boolean;
  external: boolean;
  /** Missing if it can't be opened here. */
  contents?: BackupContents;
  /** Files that were already damaged when it was made. */
  damagedFiles: number;
  /** Whether the recovery key opens it, also on another Mac. */
  portable: boolean;
}

export const BACKUP_PROBLEMS = [
  'damaged',
  'other_key',
  'too_new',
  'no_space',
  'no_access',
  /** The chosen folder is not there, for example a disk that isn't connected. */
  'unreachable',
  /** Another program uses the database. */
  'in_use',
  'failed',
] as const;
export type BackupProblem = (typeof BACKUP_PROBLEMS)[number];

export const BACKUP_EVENT_TYPES = [
  'created',
  'failed',
  'copied',
  'copy-failed',
  'verified',
  'verify-failed',
  /** Restored for a test. */
  'tested',
  'deleted',
  'expired',
  'restored',
  'restore-failed',
] as const;
export type BackupEventType = (typeof BACKUP_EVENT_TYPES)[number];

/** One line of the history, which is kept outside the database. */
export interface BackupEvent {
  id: string;
  at: number;
  type: BackupEventType;
  /** When the backup that it is about was made. */
  backupAt?: number;
  kind?: BackupKind;
  problem?: BackupProblem;
}

export const BACKUP_JOBS = [
  'backup',
  'verify',
  'test',
  'restore',
  'cleanup',
] as const;
export type BackupJob = (typeof BACKUP_JOBS)[number];

export interface BackupOverview {
  settings: BackupSettings;
  destination: string | null;
  /** Whether the chosen folder can be used now. */
  destinationReady: boolean;
  /** Newest first. */
  backups: readonly Backup[];
  /** Newest first. */
  history: readonly BackupEvent[];
  /** What is being done now. */
  job: BackupJob | null;
  /** Of the newest backup that is complete, whoever asked for it. */
  lastSuccessAt: number | null;
  /** The latest attempt to make one failed. */
  failing: boolean;
  hasRecoveryKey: boolean;
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;

const isOneOf = <Choice>(choices: readonly Choice[], value: unknown) =>
  choices.some((choice) => choice === value);

const isWhole = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) &&
  (value as number) >= min &&
  (value as number) <= max;

const isMissingOr = (value: unknown, isRight: (value: unknown) => boolean) =>
  value === undefined || isRight(value);

export function isBackupSettings(value: unknown): value is BackupSettings {
  const { keepDaily, keepWeekly } = BACKUP_LIMITS;
  return (
    isObject(value) &&
    typeof value.automatic === 'boolean' &&
    isOneOf(BACKUP_FREQUENCIES, value.frequency) &&
    isWhole(value.keepDaily, keepDaily.min, keepDaily.max) &&
    isWhole(value.keepWeekly, keepWeekly.min, keepWeekly.max)
  );
}

export const isBackupKind = (value: unknown): value is BackupKind =>
  isOneOf(BACKUP_KINDS, value);

export const isBackupContents = (value: unknown): value is BackupContents =>
  isObject(value) &&
  isWhole(value.employees) &&
  isWhole(value.tasks) &&
  isWhole(value.memories) &&
  isWhole(value.files) &&
  (value.conversations === undefined || isWhole(value.conversations));

export const isBackupEvent = (value: unknown): value is BackupEvent =>
  isObject(value) &&
  typeof value.id === 'string' &&
  isWhole(value.at) &&
  isOneOf(BACKUP_EVENT_TYPES, value.type) &&
  isMissingOr(value.backupAt, (at) => isWhole(at)) &&
  isMissingOr(value.kind, isBackupKind) &&
  isMissingOr(value.problem, (problem) => isOneOf(BACKUP_PROBLEMS, problem));

const isBackup = (value: unknown): value is Backup =>
  isObject(value) &&
  typeof value.id === 'string' &&
  isWhole(value.createdAt) &&
  isBackupKind(value.kind) &&
  isOneOf(BACKUP_STATES, value.state) &&
  isWhole(value.size) &&
  typeof value.local === 'boolean' &&
  typeof value.external === 'boolean' &&
  isMissingOr(value.contents, isBackupContents) &&
  isWhole(value.damagedFiles) &&
  typeof value.portable === 'boolean';

/** Validates an untrusted response body before it is used. */
export const isBackupOverview = (value: unknown): value is BackupOverview =>
  isObject(value) &&
  isBackupSettings(value.settings) &&
  (value.destination === null || typeof value.destination === 'string') &&
  typeof value.destinationReady === 'boolean' &&
  Array.isArray(value.backups) &&
  value.backups.every(isBackup) &&
  Array.isArray(value.history) &&
  value.history.every(isBackupEvent) &&
  (value.job === null || isOneOf(BACKUP_JOBS, value.job)) &&
  (value.lastSuccessAt === null || isWhole(value.lastSuccessAt)) &&
  typeof value.failing === 'boolean' &&
  typeof value.hasRecoveryKey === 'boolean';
