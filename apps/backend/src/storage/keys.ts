import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createCipher,
  createKey,
  decrypt,
  DecryptionError,
  deriveKey,
  encrypt,
  KEY_BYTES,
  type Cipher,
} from './cipher.ts';
import { writePrivateFile } from './files.ts';
import type { KeyStore } from './keychain.ts';

/**
 * One random data key encrypts everything. It is stored only in encrypted
 * form: once with a key from the Keychain, and once with the recovery key
 * that the owner keeps. So this file alone opens nothing.
 */
export interface KeyFile {
  format: 1;
  /** Belongs to the data key. */
  id: string;
  /** The entry in the Keychain that opens `keychain`. */
  entry: string;
  keychain: string;
  recovery?: string;
}

const pathOf = (folder: string) => join(folder, 'office-keys.json');

const HOW_TO_RECOVER =
  'Nothing was changed. To use your recovery key, run: npm run use-recovery-key';

/** Undefined if it is something else. */
export function parseKeyFile(value: unknown): KeyFile | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { format, id, entry, keychain, recovery } = value as Partial<
    Record<string, unknown>
  >;
  if (
    format !== 1 ||
    typeof id !== 'string' ||
    typeof entry !== 'string' ||
    typeof keychain !== 'string' ||
    (recovery !== undefined && typeof recovery !== 'string')
  ) {
    return undefined;
  }
  return {
    format,
    id,
    entry,
    keychain,
    ...(recovery !== undefined && { recovery }),
  };
}

/** What is stored for a folder. All keys in it are encrypted themselves. */
export function readKeyFile(folder: string): KeyFile | undefined {
  if (!existsSync(pathOf(folder))) return undefined;
  let file: KeyFile | undefined;
  try {
    file = parseKeyFile(JSON.parse(readFileSync(pathOf(folder), 'utf8')));
  } catch {
    // The same as something else.
  }
  if (!file) throw new Error('office-keys.json is damaged');
  return file;
}

export const writeKeyFile = (folder: string, file: KeyFile, replace: boolean) =>
  writePrivateFile(pathOf(folder), `${JSON.stringify(file, null, 2)}\n`, {
    replace,
  });

type Way = 'keychain' | 'recovery';

const wrap = (id: string, way: Way, key: Buffer, dataKey: Buffer) =>
  encrypt(key, ['data-key', id, way], dataKey).toString('base64');

const unwrap = (id: string, way: Way, key: Buffer, wrapped: string) =>
  decrypt(key, ['data-key', id, way], Buffer.from(wrapped, 'base64'));

/** Opens the data key with the Keychain. Throws, and never makes a new one. */
function readDataKey(file: KeyFile, store: KeyStore): Buffer {
  const key = store.read(file.entry);
  if (!key) {
    throw new Error(
      `The encryption key is missing from the Keychain. ${HOW_TO_RECOVER}`,
    );
  }
  try {
    // A key of another length can't be right either.
    if (key.length !== KEY_BYTES) throw new DecryptionError();
    return unwrap(file.id, 'keychain', key, file.keychain);
  } catch (error) {
    if (!(error instanceof DecryptionError)) throw error;
    throw new Error(
      `The key in the Keychain does not fit this data. ${HOW_TO_RECOVER}`,
      { cause: error },
    );
  }
}

function makeKeys(folder: string, store: KeyStore): void {
  const id = randomUUID();
  const entry = randomUUID();
  const key = createKey();
  store.add(entry, key);
  const file: KeyFile = {
    format: 1,
    id,
    entry,
    keychain: wrap(id, 'keychain', key, createKey()),
  };
  let written = false;
  try {
    written = writeKeyFile(folder, file, false);
  } finally {
    // Another start was faster, or the disk is full: the entry has no use.
    if (!written) store.remove(entry);
  }
}

/** The cipher for this folder. New keys are made only if `mayCreate`. */
export function openKeys(
  folder: string,
  store: KeyStore,
  mayCreate: boolean,
): Cipher {
  if (!existsSync(pathOf(folder))) {
    if (!mayCreate) {
      throw new Error(
        'office-keys.json is missing, and the data cannot be opened without it. Nothing was changed. Put the file back into the database folder',
      );
    }
    makeKeys(folder, store);
  }
  const file = readKeyFile(folder);
  if (!file) throw new Error('office-keys.json is missing');
  return createCipher(file.id, readDataKey(file, store));
}

/** For keys that are not in a folder yet, such as those in a backup. */
export const openKeyFile = (file: KeyFile, store: KeyStore): Cipher =>
  createCipher(file.id, readDataKey(file, store));

export const hasKeys = (folder: string) => existsSync(pathOf(folder));

export const hasRecoveryKey = (folder: string) =>
  readKeyFile(folder)?.recovery !== undefined;

/** Crockford's letters for codes: none of them look alike. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_LENGTH = 32;

/** 160 random bits, in groups that can be written down. */
export function createRecoveryKey(): string {
  const letters = Array.from(
    randomBytes(RECOVERY_LENGTH),
    // 256 is a multiple of 32, so every letter is equally likely.
    (byte) => LETTERS[byte % LETTERS.length],
  ).join('');
  return letters.replaceAll(/(.{4})(?=.)/g, '$1-');
}

/** Letter case, spaces, dashes and letters that look alike don't matter. */
function plainRecoveryKey(typed: string): string | undefined {
  const plain = typed
    .toUpperCase()
    .replaceAll(/[\s-]/g, '')
    .replaceAll('O', '0')
    .replaceAll(/[IL]/g, '1');
  return plain.length === RECOVERY_LENGTH &&
    [...plain].every((letter) => LETTERS.includes(letter))
    ? plain
    : undefined;
}

export const sameRecoveryKey = (one: string, other: string) => {
  const plain = plainRecoveryKey(one);
  return plain !== undefined && plain === plainRecoveryKey(other);
};

/** It has full strength already, unlike a password, so this can be fast. */
const recoveryWrapper = (id: string, plain: string) =>
  deriveKey(Buffer.from(plain), 'recovery', id);

/** From now on this recovery key works, and an earlier one no longer does. */
export function saveRecoveryKey(
  folder: string,
  store: KeyStore,
  recoveryKey: string,
): void {
  const file = readKeyFile(folder);
  const plain = plainRecoveryKey(recoveryKey);
  if (!file || !plain) throw new Error('There is no key to recover');
  const wrapper = recoveryWrapper(file.id, plain);
  const dataKey = readDataKey(file, store);
  const recovery = wrap(file.id, 'recovery', wrapper, dataKey);
  if (!unwrap(file.id, 'recovery', wrapper, recovery).equals(dataKey)) {
    throw new Error('The recovery key could not be checked');
  }
  writeKeyFile(folder, { ...file, recovery }, true);
}

/** The data key, or undefined if this is not the right recovery key. */
function openWithRecoveryKey(
  { id, recovery }: KeyFile,
  recoveryKey: string,
): Buffer | undefined {
  const plain = plainRecoveryKey(recoveryKey);
  if (!plain || recovery === undefined) return undefined;
  try {
    return unwrap(id, 'recovery', recoveryWrapper(id, plain), recovery);
  } catch (error) {
    if (error instanceof DecryptionError) return undefined;
    throw error;
  }
}

/** Only reads. Undefined if this is not the right recovery key. */
export function openKeyFileWithRecoveryKey(
  file: KeyFile,
  recoveryKey: string,
): Cipher | undefined {
  const dataKey = openWithRecoveryKey(file, recoveryKey);
  return dataKey && createCipher(file.id, dataKey);
}

/**
 * Makes a new Keychain entry with the recovery key. Data and recovery key stay
 * as they are. Returns false if it is not the right one.
 */
export function useRecoveryKey(
  folder: string,
  store: KeyStore,
  recoveryKey: string,
): boolean {
  const file = readKeyFile(folder);
  if (!file) throw new Error('office-keys.json is missing');
  if (file.recovery === undefined) {
    throw new Error('No recovery key was set up for this data');
  }
  const dataKey = openWithRecoveryKey(file, recoveryKey);
  if (!dataKey) return false;
  const entry = randomUUID();
  const key = createKey();
  store.add(entry, key);
  let written = false;
  try {
    const keychain = wrap(file.id, 'keychain', key, dataKey);
    written = writeKeyFile(folder, { ...file, entry, keychain }, true);
  } finally {
    if (!written) store.remove(entry);
  }
  return true;
}
