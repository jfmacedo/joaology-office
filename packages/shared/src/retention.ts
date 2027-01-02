import { BACKUP_KINDS, type BackupKind } from './backups.ts';
import { PRIVACY_PATH } from './privacy.ts';

/**
 * `GET` says which rules count. `POST` turns on exactly the rules of a preview,
 * and `DELETE` turns everything off.
 */
export const RETENTION_PATH = `${PRIVACY_PATH}/retention`;
/** `POST` says what these rules would delete now, and changes nothing. */
export const RETENTION_PREVIEW_PATH = `${RETENTION_PATH}/preview`;
/** `POST` deletes the copies from before upgrades that a preview has shown. */
export const COPIES_PATH = `${PRIVACY_PATH}/copies`;
export const COPIES_PREVIEW_PATH = `${COPIES_PATH}/preview`;

/**
 * What can be deleted by age. `work` is finished tasks, missions and meetings,
 * each with everything that belongs to it.
 */
export const RETENTION_KINDS = [
  'conversations',
  'work',
  'activity',
  'backups',
] as const;
export type RetentionKind = (typeof RETENTION_KINDS)[number];

/** Nothing younger than the first one is ever deleted by itself. */
export const RETENTION_DAYS = [30, 90, 180, 365, 730] as const;
export type RetentionDays = (typeof RETENTION_DAYS)[number];

/** Null means that it is kept until the CEO deletes it. */
export type RetentionRules = Record<RetentionKind, RetentionDays | null>;

export interface RetentionState {
  /** Null while nothing is deleted by itself. */
  rules: RetentionRules | null;
}

interface Named {
  id: string;
  /** Null if it can't be read. */
  name: string | null;
}

export interface RetentionPreview {
  /** Changes with the rules and with everything that they would delete. */
  digest: string;
  conversations: readonly Named[];
  tasks: readonly Named[];
  meetings: readonly Named[];
  /** So many requests to the AI, which have no name. */
  activity: number;
  backups: readonly { id: string; createdAt: number; kind: BackupKind }[];
  /** Old enough, but kept because a saved result belongs to it. */
  kept: number;
}

export interface RetentionRequest {
  rules: RetentionRules;
  digest: string;
  password: string;
}

export interface UpgradeCopy {
  name: string;
  /** When it was written. */
  at: number;
  /** Bytes. */
  size: number;
}

export interface CopiesPreview {
  digest: string;
  old: readonly UpgradeCopy[];
  /** The newest ones, which always stay. */
  kept: readonly UpgradeCopy[];
  /** So many can't be opened here. They are left alone. */
  unreadable: number;
}

export interface CopiesRequest {
  digest: string;
  password: string;
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;
const isTime = (value: unknown) => isCount(value) && value <= 8.64e15;
const isShort = (value: unknown, longest = 100): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= longest;
const isPassword = (value: unknown) =>
  typeof value === 'string' && value.length <= 1_000;
const hasOnly = (value: Unknown, names: readonly string[]) =>
  Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name));
const areAll = (value: unknown, isRight: (one: unknown) => boolean) =>
  Array.isArray(value) && value.every(isRight);

/** Validates an untrusted value before it is used. At least one rule is set. */
export const isRetentionRules = (value: unknown): value is RetentionRules =>
  isObject(value) &&
  hasOnly(value, RETENTION_KINDS) &&
  RETENTION_KINDS.every(
    (kind) =>
      value[kind] === null || RETENTION_DAYS.some((one) => one === value[kind]),
  ) &&
  RETENTION_KINDS.some((kind) => value[kind] !== null);

/** Validates an untrusted value before it is used. */
export const isRetentionRequest = (value: unknown): value is RetentionRequest =>
  isObject(value) &&
  hasOnly(value, ['rules', 'digest', 'password']) &&
  isRetentionRules(value.rules) &&
  isShort(value.digest) &&
  isPassword(value.password);

/** Validates an untrusted value before it is used. */
export const isCopiesRequest = (value: unknown): value is CopiesRequest =>
  isObject(value) &&
  hasOnly(value, ['digest', 'password']) &&
  isShort(value.digest) &&
  isPassword(value.password);

/** Validates an untrusted value before it is used. */
export const isRetentionState = (value: unknown): value is RetentionState =>
  isObject(value) && (value.rules === null || isRetentionRules(value.rules));

const isNamed = (value: unknown) =>
  isObject(value) &&
  typeof value.id === 'string' &&
  (value.name === null || typeof value.name === 'string');

/** Validates an untrusted value before it is used. */
export const isRetentionPreview = (value: unknown): value is RetentionPreview =>
  isObject(value) &&
  isShort(value.digest) &&
  areAll(value.conversations, isNamed) &&
  areAll(value.tasks, isNamed) &&
  areAll(value.meetings, isNamed) &&
  isCount(value.activity) &&
  isCount(value.kept) &&
  areAll(
    value.backups,
    (one) =>
      isObject(one) &&
      typeof one.id === 'string' &&
      isTime(one.createdAt) &&
      BACKUP_KINDS.some((kind) => kind === one.kind),
  );

const isCopy = (value: unknown) =>
  isObject(value) &&
  typeof value.name === 'string' &&
  isTime(value.at) &&
  isCount(value.size);

/** Validates an untrusted value before it is used. */
export const isCopiesPreview = (value: unknown): value is CopiesPreview =>
  isObject(value) &&
  isShort(value.digest) &&
  areAll(value.old, isCopy) &&
  areAll(value.kept, isCopy) &&
  isCount(value.unreadable);
