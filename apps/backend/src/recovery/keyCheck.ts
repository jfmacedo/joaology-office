import { join } from 'node:path';
import type { BackupProblem } from '@office/shared';
import { backupFolder } from '../backups/backups.ts';
import {
  backupNames,
  problemOf,
  readHeader,
  type Header,
} from '../backups/format.ts';
import { testRestore } from '../backups/restore.ts';
import type { KeyStore } from '../storage/keychain.ts';
import {
  openKeyFile,
  openKeyFileWithRecoveryKey,
  readKeyFile,
  type KeyFile,
} from '../storage/keys.ts';

/** Undefined if the key is not the right one. Only reads. */
export function checkKey(
  file: KeyFile,
  store: KeyStore,
  recoveryKey: string,
): { keychain: boolean } | undefined {
  if (!openKeyFileWithRecoveryKey(file, recoveryKey)) return undefined;
  try {
    openKeyFile(file, store);
    return { keychain: true };
  } catch {
    return { keychain: false };
  }
}

/** The keys of this office, or what has to be done first. */
export function keysToCheck(base: string): KeyFile {
  const file = readKeyFile(join(base, 'database'));
  if (!file) {
    throw new Error(
      'There is no office on this Mac yet. To bring one from a backup, run: npm run restore-backup',
    );
  }
  if (file.recovery === undefined) {
    throw new Error(
      'There is no recovery key yet. To make one, run: npm run recovery-key',
    );
  }
  return file;
}

export interface BackupCheck {
  /** Backups on this Mac whose header can be read. */
  all: number;
  /** How many of them this recovery key opens. */
  opened: number;
  /** The newest one, restored for a test with nothing but this key. */
  newest?: { name: string; header: Header; problem?: BackupProblem | 'key' };
}

/** As on another Mac. The Keychain, the office and the backups don't change. */
export async function checkBackups(
  base: string,
  recoveryKey: string,
): Promise<BackupCheck> {
  const root = backupFolder(base);
  const found: { name: string; header: Header; opens: boolean }[] = [];
  for (const name of await backupNames(root)) {
    try {
      const header = await readHeader(join(root, name));
      const cipher = openKeyFileWithRecoveryKey(header.keys, recoveryKey);
      found.push({ name, header, opens: cipher !== undefined });
    } catch {
      // The Security Center shows damaged ones.
    }
  }
  const result = {
    all: found.length,
    opened: found.filter(({ opens }) => opens).length,
  };
  const newest = found.toSorted(
    (one, other) => other.header.createdAt - one.header.createdAt,
  )[0];
  if (!newest) return result;
  const { name, header, opens } = newest;
  if (!opens) return { ...result, newest: { name, header, problem: 'key' } };
  try {
    await testRestore({ base, path: join(root, name), recoveryKey });
    return { ...result, newest: { name, header } };
  } catch (error) {
    return { ...result, newest: { name, header, problem: problemOf(error) } };
  }
}
