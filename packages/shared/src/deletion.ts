import { PRIVACY_PATH } from './privacy.ts';

/** `POST` deletes for good exactly what a preview has shown. */
export const DELETION_PATH = `${PRIVACY_PATH}/deletion`;
/** `POST` says what would be deleted, and changes nothing. */
export const DELETION_PREVIEW_PATH = `${DELETION_PATH}/preview`;

/**
 * What the CEO wants to delete. A task always goes with its whole mission, and
 * a meeting with the tasks that were made from it. Without a version, `profile`
 * means every earlier version, and never the present one.
 */
export type DeletionTarget =
  | { type: 'task'; id: string }
  | { type: 'meeting'; id: string }
  | { type: 'profile'; agentId: string; version: number | null };

interface Named {
  id: string;
  /** Null if it can't be read. It can still be deleted. */
  name: string | null;
}

/** Everything that goes, and what happens with what belongs to it. */
export interface DeletionPreview {
  /** Changes with everything below, so nothing else can be deleted with it. */
  digest: string;
  /** Something still goes on, and the CEO has to cancel it first. */
  running: boolean;
  tasks: readonly Named[];
  meetings: readonly Named[];
  /** Saved results. They stay for the CEO alone, or are deleted too. */
  files: readonly Named[];
  /** So many memories stay, without saying from which task they come. */
  memories: number;
  /** Requests for approval that are over. They go too. */
  approvals: number;
  /** Of a profile. */
  versions: readonly number[];
}

export interface DeletionRequest {
  target: DeletionTarget;
  digest: string;
  /** Also the saved results. */
  deleteFiles: boolean;
  password: string;
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;
const isShort = (value: unknown, longest = 100): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= longest;
const hasOnly = (value: Unknown, names: readonly string[]) =>
  Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name));

/** Validates an untrusted value before it is used. */
export function isDeletionTarget(value: unknown): value is DeletionTarget {
  if (!isObject(value)) return false;
  switch (value.type) {
    case 'task':
    case 'meeting':
      return hasOnly(value, ['type', 'id']) && isShort(value.id);
    case 'profile':
      return (
        hasOnly(value, ['type', 'agentId', 'version']) &&
        isShort(value.agentId) &&
        (value.version === null ||
          (isCount(value.version) && value.version > 0))
      );
    default:
      return false;
  }
}

/** Validates an untrusted value before it is used. */
export const isDeletionRequest = (value: unknown): value is DeletionRequest =>
  isObject(value) &&
  hasOnly(value, ['target', 'digest', 'deleteFiles', 'password']) &&
  isDeletionTarget(value.target) &&
  isShort(value.digest) &&
  typeof value.deleteFiles === 'boolean' &&
  typeof value.password === 'string' &&
  value.password.length <= 1_000;

const areNamed = (value: unknown) =>
  Array.isArray(value) &&
  value.every(
    (one) =>
      isObject(one) &&
      typeof one.id === 'string' &&
      (one.name === null || typeof one.name === 'string'),
  );

/** Validates an untrusted value before it is used. */
export const isDeletionPreview = (value: unknown): value is DeletionPreview =>
  isObject(value) &&
  isShort(value.digest) &&
  typeof value.running === 'boolean' &&
  areNamed(value.tasks) &&
  areNamed(value.meetings) &&
  areNamed(value.files) &&
  isCount(value.memories) &&
  isCount(value.approvals) &&
  Array.isArray(value.versions) &&
  value.versions.every(isCount);
