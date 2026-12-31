export const INTERFACE_SETTINGS_PATH = '/api/interface-settings';

/** Room for a small logo, which is the only long value. */
export const LONGEST_INTERFACE_SETTINGS = 300_000;

/**
 * What the CEO has chosen in the browser, such as language, colours and the
 * company's name. The office keeps a copy, so that backups include it.
 */
export type InterfaceValues = Readonly<Record<string, string>>;

export interface InterfaceSettings {
  /** Null if nothing was saved yet. */
  values: InterfaceValues | null;
  /** They come from a backup, and the browser should take them over. */
  restored: boolean;
}

const KEY = /^office\.[a-z-]{1,40}$/;
const MOST_VALUES = 40;

export function isInterfaceValues(value: unknown): value is InterfaceValues {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const entries = Object.entries(value);
  return (
    entries.length <= MOST_VALUES &&
    entries.every(([key, text]) => KEY.test(key) && typeof text === 'string')
  );
}

/** Validates an untrusted response body before it is used. */
export function isInterfaceSettings(
  value: unknown,
): value is InterfaceSettings {
  if (typeof value !== 'object' || value === null) return false;
  const { values, restored } = value as Partial<Record<string, unknown>>;
  return (
    (values === null || isInterfaceValues(values)) &&
    typeof restored === 'boolean'
  );
}
