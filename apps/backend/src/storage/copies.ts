import {
  existsSync,
  linkSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { UpgradeCopy } from '@office/shared';
import type { Cipher } from './cipher.ts';
import { preparePrivateFile, saveFolder, writePrivateFile } from './files.ts';
import { RETENTION_FILE } from './restoreJournal.ts';

const ENDING = '.encrypted';
/** Copies from before a migration, and databases that were put aside. */
const PLAIN = /^office-(version|replaced)-[\d-]+\.db(-wal)?$/;
const PROTECTED = /^(office-(?:version|replaced)-[\d-]+\.db)\.encrypted$/;

/** The unencrypted file is removed only after its copy could be opened. */
function protect(folder: string, file: string, name: string, cipher: Cipher) {
  const content = readFileSync(join(folder, file));
  const path = join(folder, name + ENDING);
  writePrivateFile(path, cipher.sealFile(name, content), { replace: true });
  if (!cipher.openFile(name, readFileSync(path)).equals(content)) {
    throw new Error('A copy of the database could not be checked');
  }
  rmSync(join(folder, file));
}

const TEMPORARY = 'office-copy.tmp';

/** Nothing is changed before there is a complete copy to go back to. */
function checkCopy(path: string, version: number): void {
  const copy = new DatabaseSync(path, { readOnly: true });
  try {
    if (
      copy.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok' ||
      copy.prepare('PRAGMA user_version').get()?.user_version !== version
    ) {
      throw new Error('A copy of the database could not be checked');
    }
  } finally {
    copy.close();
  }
}

/** Keeps the database as it was, encrypted, before it is changed. */
export function keepCopy(
  database: DatabaseSync,
  folder: string,
  version: number,
  cipher: Cipher,
): void {
  const temporary = join(folder, TEMPORARY);
  rmSync(temporary, { force: true });
  preparePrivateFile(temporary);
  try {
    database.prepare('VACUUM INTO ?').run(temporary);
    checkCopy(temporary, version);
    protect(folder, TEMPORARY, `office-version-${String(version)}.db`, cipher);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** Encrypts what earlier versions of the office left unencrypted. */
export function protectCopies(folder: string, cipher: Cipher): void {
  rmSync(join(folder, TEMPORARY), { force: true });
  for (const file of readdirSync(folder)) {
    if (!PLAIN.test(file)) continue;
    // Never over a copy that is already there.
    let name = file;
    for (let n = 2; existsSync(join(folder, name + ENDING)); n++) {
      name = file.replace('.db', `-${String(n)}.db`);
    }
    protect(folder, file, name, cipher);
  }
}

export const listCopies = (folder: string): string[] =>
  readdirSync(folder)
    .flatMap((file) => PROTECTED.exec(file)?.[1] ?? [])
    .sort();

/** Not databases that were put aside. They can hold the latest work. */
const FROM_UPGRADE = /^office-version-(\d+)(?:-\d+)?\.db$/;
/** So many of the newest copies always stay. */
const KEPT_COPIES = 2;

export interface SortedCopies {
  old: UpgradeCopy[];
  kept: UpgradeCopy[];
  unreadable: number;
}

/**
 * Which copies from before upgrades are no longer needed. One that can't be
 * opened neither counts as one of the newest, nor is it deleted.
 */
export function sortCopies(folder: string, cipher: Cipher): SortedCopies {
  let unreadable = 0;
  const copies = listCopies(folder).flatMap((name) => {
    const version = Number(FROM_UPGRADE.exec(name)?.[1]);
    if (Number.isNaN(version)) return [];
    const path = join(folder, name + ENDING);
    try {
      cipher.openFile(name, readFileSync(path));
      const { mtimeMs, size } = statSync(path);
      return [{ name, version, at: Math.floor(mtimeMs), size }];
    } catch {
      unreadable++;
      return [];
    }
  });
  // Usually the same ones. After going back to a copy they can be others.
  const newest = new Set([
    ...copies
      .toSorted(
        (one, other) => other.version - one.version || other.at - one.at,
      )
      .slice(0, KEPT_COPIES),
    ...copies
      .toSorted(
        (one, other) => other.at - one.at || other.version - one.version,
      )
      .slice(0, KEPT_COPIES),
  ]);
  const shown = (isKept: boolean) =>
    copies
      .filter((one) => newest.has(one) === isKept)
      .toSorted((one, other) => other.version - one.version)
      .map(({ name, at, size }) => ({ name, at, size }));
  return { old: shown(false), kept: shown(true), unreadable };
}

export function removeCopy(folder: string, name: string): void {
  const path = join(folder, name + ENDING);
  rmSync(path);
  saveFolder(path);
}

/** Refuses while the office is running. A damaged database is not in use. */
export function closeForRestore(path: string): void {
  if (!existsSync(path)) return;
  const database = new DatabaseSync(path);
  try {
    database.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT');
    // Moves everything into the main file, so that it is complete alone.
    database.exec('PRAGMA journal_mode = DELETE');
  } catch (error) {
    if (/locked|busy/.test(String(error))) {
      throw new Error('Stop the backend first', { cause: error });
    }
  } finally {
    database.close();
  }
}

/**
 * Puts a copy in the place of the database, which is kept beside it. Returns
 * the name of the database that was put aside.
 */
export function restoreCopy(
  folder: string,
  name: string,
  cipher: Cipher,
  now = new Date(),
  /** With both files, just before the copy takes the place of the other. */
  beforeReplacing?: (present: string, copy: string) => void,
): string | undefined {
  if (!listCopies(folder).includes(name)) throw new Error('No such copy');
  const content = cipher.openFile(
    name,
    readFileSync(join(folder, name + ENDING)),
  );
  const path = join(folder, 'office.db');
  const restored = join(folder, 'office-restore.tmp');
  try {
    writePrivateFile(restored, content, { replace: true });
    const check = new DatabaseSync(restored, { readOnly: true });
    try {
      const result = check.prepare('PRAGMA quick_check(1)').get();
      if (result?.quick_check !== 'ok') throw new Error('The copy is damaged');
    } finally {
      check.close();
    }
    closeForRestore(path);
    if (existsSync(path)) beforeReplacing?.(path, restored);
    // As for a backup: nothing is deleted by itself from older data.
    rmSync(join(dirname(folder), RETENTION_FILE), { force: true });
    let aside: string | undefined;
    if (existsSync(path)) {
      aside = `office-replaced-${now.toISOString().replaceAll(/\D/g, '')}.db`;
      // Only a damaged one still has a second file.
      if (existsSync(`${path}-wal`)) {
        renameSync(`${path}-wal`, join(folder, `${aside}-wal`));
      }
      // There is a database at every moment, also if the power fails.
      linkSync(path, join(folder, aside));
    }
    rmSync(`${path}-wal`, { force: true });
    rmSync(`${path}-shm`, { force: true });
    renameSync(restored, path);
    protectCopies(folder, cipher);
    return aside;
  } finally {
    for (const end of ['', '-wal', '-shm']) {
      rmSync(restored + end, { force: true });
    }
  }
}
