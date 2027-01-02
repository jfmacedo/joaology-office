import { spawnSync } from 'node:child_process';

/** Keeps one key per ID, outside the folder with the data. */
export interface KeyStore {
  /** Undefined only if there is certainly no such key. */
  read(id: string): Buffer | undefined;
  /** Never replaces a key that exists. */
  add(id: string, key: Buffer): void;
  remove(id: string): void;
}

const TOOL = '/usr/bin/security';
const SERVICE = 'Joaology Office';
/** The answer of the tool when there is no such entry. */
const NOT_FOUND = 44;
/** macOS may ask the owner to unlock the Keychain. */
const TIMEOUT = 120_000;

const unavailable = () =>
  new Error(
    'The macOS Keychain could not be used. Unlock it, allow the access and try again',
  );

/**
 * Entries in the macOS Keychain, through the tool that belongs to macOS. A
 * key goes to it through its input, because other programs can see arguments.
 * Its messages are not passed on.
 */
export function createKeychain(
  /** Another Keychain file, for tests. */
  file = process.env.OFFICE_KEYCHAIN,
): KeyStore {
  if (process.platform !== 'darwin') {
    throw new Error('The encryption key needs the Keychain of macOS');
  }
  if (file && !/^\/[\w./-]+$/.test(file)) {
    throw new Error('OFFICE_KEYCHAIN must be an absolute path');
  }
  const run = (args: readonly string[], input?: string) => {
    const { status, stdout, error } = spawnSync(TOOL, args, {
      input,
      encoding: 'utf8',
      timeout: TIMEOUT,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    if (error) throw unavailable();
    return { status, stdout };
  };
  const checkId = (id: string) => {
    if (!/^[\w-]+$/.test(id)) throw new Error('Invalid key ID');
    return id;
  };
  const entry = (id: string) => ['-a', checkId(id), '-s', SERVICE];
  const where = file ? [file] : [];

  const read = (id: string): Buffer | undefined => {
    const { status, stdout } = run([
      'find-generic-password',
      ...entry(id),
      '-w',
      ...where,
    ]);
    if (status === NOT_FOUND) return undefined;
    if (status !== 0) throw unavailable();
    return Buffer.from(stdout.trim(), 'base64');
  };

  return {
    read,
    add(id, key) {
      const command = [
        'add-generic-password',
        `-a "${checkId(id)}"`,
        `-s "${SERVICE}"`,
        '-D "encryption key"',
        '-j "Opens the private data of Joaology Office. Do not delete."',
        `-w "${key.toString('base64')}"`,
        ...(file ? [`"${file}"`] : []),
      ].join(' ');
      const { status } = run(['-i'], `${command}\n`);
      // Nothing may depend on a key that can't be read again.
      if (status !== 0 || !read(id)?.equals(key)) throw unavailable();
    },
    remove(id) {
      run(['delete-generic-password', ...entry(id), ...where]);
    },
  };
}

/** For tests, and to try a recovery key. The keys are gone when it is. */
export function createKeyMemory(): KeyStore & { keys: Map<string, Buffer> } {
  const keys = new Map<string, Buffer>();
  return {
    keys,
    read: (id) => keys.get(id),
    add(id, key) {
      if (keys.has(id)) throw unavailable();
      keys.set(id, key);
    },
    remove: (id) => void keys.delete(id),
  };
}
