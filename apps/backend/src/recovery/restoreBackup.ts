// Restores a backup in the terminal: on another Mac, or when the office itself
// no longer starts. Only here is the recovery key ever asked for.
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { BackupProblem } from '@office/shared';
import { createBackup } from '../backups/create.ts';
import { backupFolder } from '../backups/backups.ts';
import {
  backupNames,
  isBackupName,
  BackupError,
  openManifest,
  problemOf,
  readHeader,
} from '../backups/format.ts';
import { createRecords } from '../backups/records.ts';
import {
  findKeys,
  keepAudit,
  prepareRestore,
  replaceData,
} from '../backups/restore.ts';
import { closeForRestore } from '../storage/copies.ts';
import { openDatabase, type Storage } from '../storage/database.ts';
import { officeFolder, openDatabaseFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';
import { ask, runCommand } from './terminal.ts';

const PROBLEMS: Record<BackupProblem, string> = {
  damaged: 'This backup is damaged. Choose another one',
  other_key: 'The key does not open this backup',
  too_new: 'This backup is from a newer version of the office. Update it first',
  no_space: 'There is not enough space on the disk',
  no_access: 'This folder may not be read or written',
  unreachable: 'There is no backup in this place',
  in_use: 'Stop the backend first',
  failed: 'It did not work',
};

/** Finder and the terminal add quotes and backslashes when a path is copied. */
const plainPath = (typed: string) =>
  typed
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .replaceAll(/\\(.)/g, '$1');

/**
 * Keeps the present data, or says that it can't be opened. Then the audit log
 * goes on in the restored data.
 */
async function keepPresent(
  base: string,
  folder: string,
  path: string,
): Promise<boolean> {
  const store = createKeychain();
  const name = basename(path);
  const keep = (present?: Storage) =>
    keepAudit({
      base,
      store,
      present,
      backupId: isBackupName(name) ? name : undefined,
      onProblem: (problem) => {
        console.error(problem);
      },
    });
  let isKept = false;
  if (!existsSync(join(folder, 'office.db'))) {
    await keep();
    return true;
  }
  try {
    const storage = openDatabase(folder, store);
    try {
      await createBackup({
        base,
        storage,
        root: backupFolder(base),
        kind: 'before-restore',
        now: Date.now(),
      });
      isKept = true;
      await keep(storage);
    } finally {
      storage.database.close();
    }
    return true;
  } catch (error) {
    // Nothing was replaced yet.
    if (isKept) throw error;
    await keep();
    return false;
  }
}

await runCommand(async () => {
  const folder = openDatabaseFolder();
  const base = officeFolder();
  const store = createKeychain();
  const records = createRecords(base, Date.now);
  try {
    closeForRestore(join(folder, 'office.db'));
  } catch {
    throw new Error('Stop the backend first. Nothing was changed');
  }
  try {
    const names = (await backupNames(backupFolder(base))).toSorted().reverse();
    names.forEach((name, index) => {
      console.log(`${String(index + 1)}. ${name}`);
    });
    const typed = plainPath(
      await ask(
        names.length > 0
          ? 'Number of the backup, or the path of its folder: '
          : 'Path of the backup folder: ',
      ),
    );
    const listed = /^\d+$/.test(typed) ? names[Number(typed) - 1] : undefined;
    const path = listed ? join(backupFolder(base), listed) : typed;
    const header = await readHeader(path);
    console.log(`Made: ${new Date(header.createdAt).toLocaleString()}`);

    let recoveryKey: string | undefined;
    const found = findKeys(base, header.keys, store);
    if (found) openManifest(header, found.cipher);
    else {
      if (header.keys.recovery === undefined) {
        throw new Error(
          'The key of this backup is not on this Mac, and no recovery key existed when it was made. Nothing was changed',
        );
      }
      console.log('The key of this backup is not in the Keychain of this Mac.');
      recoveryKey = await ask('Your recovery key: ', { secret: true });
    }
    console.log('Checking the backup…');
    const prepared = await prepareRestore({
      base,
      path,
      store,
      ...(recoveryKey !== undefined && { recoveryKey }),
    });
    try {
      const { employees, tasks, memories, files, conversations } =
        prepared.manifest.contents;
      console.log(
        `It is complete: ${String(employees)} employees, ${String(tasks)} tasks, ${String(memories)} memories, ${String(files)} files${conversations === undefined ? '' : `, ${String(conversations)} conversations`}.`,
      );
      console.log(
        'It replaces everything in the office on this Mac. The present data is kept beside it. Afterwards you sign in with the password from the time of the backup.',
      );
      if ((await ask('Type "yes" to restore it: ')).trim() !== 'yes') {
        throw new Error('Nothing was changed');
      }
      const kept = await keepPresent(base, folder, path);
      replaceData(base, prepared, { keepAside: !kept });
      if (!kept) {
        console.log(
          'The present data could not be opened. It was moved unchanged into a folder "replaced-…" beside the restored data.',
        );
      }
    } catch (error) {
      await prepared.discard();
      throw error;
    }
    records.add({
      type: 'restored',
      kind: header.kind,
      backupAt: header.createdAt,
    });
    console.log('Done. Start the office again.');
  } catch (error) {
    if (
      error instanceof BackupError ||
      (error as NodeJS.ErrnoException).code !== undefined
    ) {
      throw new Error(`${PROBLEMS[problemOf(error)]}. Nothing was changed`, {
        cause: error,
      });
    }
    throw error;
  }
});
