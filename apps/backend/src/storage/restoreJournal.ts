import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { saveFolder, writePrivateFile } from './files.ts';

/** Holds everything that is about to be put in place, already checked. */
export const STAGING = 'restore-staging';
/** What is deleted by itself. Never in a backup, and gone after a restore. */
export const RETENTION_FILE = 'retention.json';
const JOURNAL = 'restore.json';

interface Journal {
  format: 1;
  /** Folder for what is replaced, beside it. */
  aside: string;
  /** Keep that folder, because no backup of its content could be made. */
  keepAside: boolean;
  /** Belongs to the office, and wasn't in the backup. */
  remove: readonly string[];
}

/** Everything that a restore replaces. The database goes first. */
const DATABASE = join('database', 'office.db');
const REPLACED = [
  DATABASE,
  join('database', 'office-keys.json'),
  'files',
  'ai-settings.json',
  'backup-settings.json',
  RETENTION_FILE,
];
const ASIDE = /^replaced-[\d-]+$/;

/** It was decided and only has to be finished. */
export const isRestorePending = (base: string) =>
  existsSync(join(base, JOURNAL));

function readJournal(base: string): Journal | undefined {
  const path = join(base, JOURNAL);
  if (!existsSync(path)) return undefined;
  const value = JSON.parse(readFileSync(path, 'utf8')) as Partial<Journal>;
  if (
    value.format !== 1 ||
    typeof value.aside !== 'string' ||
    !ASIDE.test(value.aside) ||
    typeof value.keepAside !== 'boolean' ||
    !Array.isArray(value.remove) ||
    !value.remove.every((name) => REPLACED.includes(name as string))
  ) {
    throw new Error(
      'restore.json is damaged. Nothing was changed. The restored data is in restore-staging',
    );
  }
  return value as Journal;
}

/**
 * Puts the prepared data in place. Every step can be repeated, so if the
 * computer stops in between, the next start finishes it. The office never
 * opens with a part of the old and a part of the new data. Returns false if
 * there was nothing to do.
 */
export function finishRestore(base: string): boolean {
  const journal = readJournal(base);
  if (!journal) return false;
  const aside = join(base, journal.aside);
  const putAside = (name: string) => {
    const from = join(base, name);
    const to = join(aside, name);
    if (!existsSync(from) || existsSync(to)) return;
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    renameSync(from, to);
  };
  for (const name of REPLACED) {
    const prepared = join(base, STAGING, name);
    if (!existsSync(prepared)) {
      if (journal.remove.includes(name)) putAside(name);
      continue;
    }
    if (name === DATABASE) {
      // It belongs only to the old database, and would damage the new one.
      putAside(`${name}-wal`);
      rmSync(join(base, `${name}-shm`), { force: true });
    }
    putAside(name);
    mkdirSync(dirname(join(base, name)), { recursive: true, mode: 0o700 });
    renameSync(prepared, join(base, name));
    saveFolder(join(base, name));
  }
  rmSync(join(base, STAGING), { recursive: true, force: true });
  if (!journal.keepAside) rmSync(aside, { recursive: true, force: true });
  rmSync(join(base, JOURNAL));
  saveFolder(join(base, JOURNAL));
  return true;
}

/** From here on the restore happens, now or at the next start. */
export function commitRestore(
  base: string,
  {
    keepAside,
    remove,
    now,
  }: { keepAside: boolean; remove: readonly string[]; now: number },
): void {
  const time = new Date(now).toISOString().replaceAll(/\D/g, '');
  const journal: Journal = {
    format: 1,
    aside: `replaced-${time}`,
    keepAside,
    // Older data must not meet a decision that was made about other data.
    remove: [...remove, RETENTION_FILE],
  };
  writePrivateFile(join(base, JOURNAL), JSON.stringify(journal), {
    replace: false,
  });
  finishRestore(base);
}
