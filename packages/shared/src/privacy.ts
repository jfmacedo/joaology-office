/** What the office has stored. Only for the CEO, and never for an agent. */
export const PRIVACY_PATH = '/api/privacy';
export const PRIVACY_EXPORT_PATH = `${PRIVACY_PATH}/export`;

/** Says how many entries of an export could not be read. */
export const DAMAGED_ENTRIES_HEADER = 'x-damaged-entries';

/** Every kind of data about the CEO and the work, in the order of the page. */
export const DATA_KINDS = [
  'conversations',
  'tasks',
  'meetings',
  'memories',
  'files',
  'employees',
  'approvals',
  'audit',
  'activity',
  'settings',
] as const;
export type DataKind = (typeof DATA_KINDS)[number];

export interface StoredData {
  kind: DataKind;
  /** Of what the kind is named after, such as conversations. */
  count: number;
  /** When the oldest of them was made. Null if there is none. */
  since: number | null;
}

/** Each kind once. */
export interface PrivacyOverview {
  data: readonly StoredData[];
}

export interface ExportRequest {
  kinds: readonly DataKind[];
  password: string;
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;
const isCount = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0;
const isDataKind = (value: unknown): value is DataKind =>
  DATA_KINDS.some((one) => one === value);

/** Validates an untrusted value before it is used. */
export function isPrivacyOverview(value: unknown): value is PrivacyOverview {
  if (!isObject(value) || !Array.isArray(value.data)) return false;
  const data: unknown[] = value.data;
  return (
    data.length === DATA_KINDS.length &&
    DATA_KINDS.every((kind) =>
      data.some(
        (one) =>
          isObject(one) &&
          one.kind === kind &&
          isCount(one.count) &&
          (one.since === null ||
            (isCount(one.since) && Number(one.since) <= 8.64e15)),
      ),
    )
  );
}

/** Validates an untrusted value before it is used. */
export function isExportRequest(value: unknown): value is ExportRequest {
  return (
    isObject(value) &&
    Object.keys(value).length === 2 &&
    typeof value.password === 'string' &&
    value.password.length <= 1_000 &&
    Array.isArray(value.kinds) &&
    value.kinds.length > 0 &&
    value.kinds.every(isDataKind) &&
    new Set(value.kinds).size === value.kinds.length
  );
}
