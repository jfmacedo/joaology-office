import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { carryAudit } from '../audit/carry.ts';
import type { KeptLog } from '../audit/events.ts';
import type { Cipher } from '../storage/cipher.ts';
import { closeForRestore } from '../storage/copies.ts';
import { openDatabase, type Storage } from '../storage/database.ts';
import { createKeyMemory, type KeyStore } from '../storage/keychain.ts';
import {
  openKeyFile,
  readKeyFile,
  useRecoveryKey,
  writeKeyFile,
  type KeyFile,
} from '../storage/keys.ts';
import {
  commitRestore,
  isRestorePending,
  STAGING,
} from '../storage/restoreJournal.ts';
import { createMeetingStore } from '../meetings/meetingStore.ts';
import { endApprovals } from '../supervision/endApprovals.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { CONFIG_FILES, inspect } from './create.ts';
import {
  BackupError,
  CONFIG_PART,
  copyPart,
  DATABASE_PART,
  fileOfPart,
  openPart,
  readHeader,
  readPart,
  syncFolder,
  verifyBackup,
  writePart,
  type Manifest,
} from './format.ts';

interface PrepareOptions {
  /** The private folder of the office. */
  base: string;
  /** The folder of the backup. */
  path: string;
  store: KeyStore;
  /** For a backup whose key isn't on this Mac. */
  recoveryKey?: string;
  now?: number;
}

export interface PreparedRestore {
  manifest: Manifest;
  /** Settings files that the backup doesn't have. */
  remove: readonly string[];
  /** Forgets everything that was prepared. */
  discard: () => Promise<void>;
}

const SQLITE_FULL = 13;
/** Folders of test restores, in the private folder of the office. */
const TEST = 'restore-test-';

const attempt = <Result>(work: () => Result): Result | undefined => {
  try {
    return work();
  } catch {
    return undefined;
  }
};

/**
 * The keys that open a backup without the recovery key. Those of this office
 * go first if they fit, because its Keychain entry works here.
 */
export function findKeys(
  base: string,
  own: KeyFile,
  store: KeyStore,
): { file: KeyFile; cipher: Cipher } | undefined {
  const present = attempt(() => readKeyFile(join(base, 'database')));
  for (const file of [present, own]) {
    if (file?.id !== own.id) continue;
    const cipher = attempt(() => openKeyFile(file, store));
    if (cipher) return { file, cipher };
  }
  return undefined;
}

/**
 * Puts the keys into the folder of the restored data. A new Keychain entry is
 * made only with the recovery key. Returns the entry that was added, if any.
 */
function prepareKeys(
  { base, store, recoveryKey }: PrepareOptions,
  own: KeyFile,
  folder: string,
): { cipher: Cipher; added?: string } {
  const found = findKeys(base, own, store);
  if (found) {
    writeKeyFile(folder, found.file, false);
    return { cipher: found.cipher };
  }
  if (recoveryKey === undefined || own.recovery === undefined) {
    throw new BackupError('other_key');
  }
  writeKeyFile(folder, own, false);
  if (!useRecoveryKey(folder, store, recoveryKey)) {
    throw new BackupError('other_key');
  }
  const file = readKeyFile(folder);
  if (!file) throw new BackupError('failed');
  return { cipher: openKeyFile(file, store), added: file.entry };
}

/** Puts right what must not go on as it was at that moment. */
function settle(folder: string, store: KeyStore, now: number): Set<string> {
  // This checks the database, its key and every link, and upgrades it.
  const storage = openDatabase(folder, store);
  const { database } = storage;
  try {
    // Whoever was signed in then signs in again.
    database.exec('DELETE FROM sessions');
    // Waiting work starts only when the CEO starts it.
    const options = { now: () => now, onProblem: () => undefined };
    createTaskStore(storage, options).recover(true);
    createMeetingStore(storage, options).holdAll('paused');
    database.exec('UPDATE interface_settings SET restored = 1');
    // Without entries, because the present log is the one that goes on.
    endApprovals(storage, () => now, { recorded: false });
    return new Set(
      database
        .prepare(`SELECT id FROM files WHERE state = 'stored'`)
        .all()
        .map(({ id }) => String(id)),
    );
  } finally {
    database.close();
  }
}

/** Works, or the present data must stay. */
async function prepare(
  options: PrepareOptions,
  staging: string,
  onKey: (entry: string) => void,
): Promise<Omit<PreparedRestore, 'discard'>> {
  const { path, store, now = Date.now() } = options;
  const database = join(staging, 'database');
  await mkdir(database, { recursive: true, mode: 0o700 });
  await mkdir(join(staging, 'files'), { mode: 0o700 });
  const header = await readHeader(path);
  const { cipher, added } = prepareKeys(options, header.keys, database);
  if (added !== undefined) onKey(added);
  const manifest = await verifyBackup(path, cipher);

  const readOwn = async (name: string) => {
    const part = manifest.parts.find((one) => one.name === name);
    if (!part) throw new BackupError('damaged');
    const content = await readPart(join(path, name), part.size);
    return openPart(manifest, name, content, cipher);
  };
  const restored = join(database, 'office.db');
  await writePart(restored, await readOwn(DATABASE_PART));
  let known: Set<string>;
  try {
    known = settle(database, store, now);
    closeForRestore(restored);
  } catch (error) {
    const isFull = (error as { errcode?: number }).errcode === SQLITE_FULL;
    throw new BackupError(isFull ? 'no_space' : 'damaged', { cause: error });
  }

  const damaged = new Set(manifest.damagedFiles);
  const contents = new Set<string>();
  for (const { name } of manifest.parts) {
    const id = fileOfPart(name);
    if (id === undefined) continue;
    contents.add(id);
    const to = join(staging, 'files', `${id}.encrypted`);
    await copyPart(join(path, name), to);
    if (damaged.has(id)) continue;
    const sealed = await readFile(to);
    if (!attempt(() => cipher.openFile(id, sealed))) {
      throw new BackupError('damaged');
    }
  }
  // Database and files belong together.
  const complete =
    [...known].every((id) => contents.has(id) || damaged.has(id)) &&
    [...contents].every((id) => known.has(id));
  if (!complete) throw new BackupError('damaged');

  const config = JSON.parse((await readOwn(CONFIG_PART)).toString()) as Record<
    string,
    unknown
  >;
  const remove: string[] = [];
  for (const name of CONFIG_FILES) {
    const text = config[name];
    if (typeof text === 'string') await writePart(join(staging, name), text);
    else remove.push(name);
  }
  for (const folder of [database, join(staging, 'files'), staging]) {
    await syncFolder(folder);
  }
  return { manifest, remove };
}

/**
 * Builds the restored office completely beside the present one and checks it.
 * Nothing of the present data is changed.
 */
export async function prepareRestore(
  options: PrepareOptions,
): Promise<PreparedRestore> {
  const staging = join(options.base, STAGING);
  let entry: string | undefined;
  const discard = async () => {
    // From then on it is the restored data, and must not be lost.
    if (isRestorePending(options.base)) return;
    await rm(staging, { recursive: true, force: true });
    // Only the one that was made here a moment ago.
    if (entry !== undefined) options.store.remove(entry);
    entry = undefined;
  };
  await rm(staging, { recursive: true, force: true });
  try {
    const prepared = await prepare(options, staging, (added) => {
      entry = added;
    });
    return { ...prepared, discard };
  } catch (error) {
    await discard();
    throw error;
  }
}

/**
 * Restores a backup for a test, in a folder of its own that is deleted again.
 * It does the same as a real restore, except the exchange. The data of the
 * office, its keys and the backup are only read.
 */
export async function testRestore({
  base,
  path,
  now = Date.now(),
  ...key
}: {
  base: string;
  path: string;
  now?: number;
} & (
  | { store: KeyStore }
  /** As on another Mac: the Keychain isn't used at all. */
  | { recoveryKey: string }
)): Promise<Manifest> {
  const folder = await mkdtemp(join(base, TEST));
  try {
    const keys = 'store' in key ? key : { ...key, store: createKeyMemory() };
    const { manifest } = await prepare(
      { base, path, now, ...keys },
      folder,
      () => undefined,
    );
    const { contents } = inspect(join(folder, 'database', 'office.db'));
    const isComplete = Object.entries(manifest.contents).every(
      ([kind, count]) => contents[kind as keyof typeof contents] === count,
    );
    if (!isComplete) throw new BackupError('damaged');
    return manifest;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** What an interrupted test has left. */
export async function removeTests(base: string): Promise<void> {
  for (const name of await readdir(base)) {
    if (name.startsWith(TEST)) {
      await rm(join(base, name), { recursive: true, force: true });
    }
  }
}

/**
 * The last step before the data are replaced: the audit log goes on. The
 * office is closed, so nothing is added to the present one any more. Until the
 * data are replaced, this changes only what was prepared, except that open
 * requests for approval end in the present data too.
 */
export async function keepAudit({
  base,
  store,
  present,
  backupId,
  now,
  onProblem,
}: {
  base: string;
  store: KeyStore;
  /** Undefined if it can't be opened. */
  present: Storage | undefined;
  /** Undefined if the folder has another name. */
  backupId?: string | undefined;
  now?: () => number;
  onProblem?: (problem: string) => void;
}): Promise<KeptLog> {
  const folder = join(base, STAGING, 'database');
  const prepared = openDatabase(folder, store);
  let log: KeptLog;
  try {
    // First, so that the log that goes on says how they ended.
    if (present) endApprovals(present, now ?? Date.now, { recorded: true });
  } catch {
    onProblem?.('Open requests could not be withdrawn in the earlier data');
  }
  try {
    log = carryAudit(
      present,
      prepared,
      (kept) => ({
        type: 'backup-restored',
        log: kept,
        ...(backupId !== undefined && { backupId }),
      }),
      { ...(now && { now }), ...(onProblem && { onProblem }) },
    );
  } finally {
    prepared.database.close();
  }
  closeForRestore(join(folder, 'office.db'));
  await syncFolder(folder);
  return log;
}

/**
 * Replaces the present data with what was prepared. The office must be closed.
 * It happens completely, if necessary at the next start.
 */
export function replaceData(
  base: string,
  { remove }: PreparedRestore,
  { keepAside, now = Date.now() }: { keepAside: boolean; now?: number },
): void {
  try {
    closeForRestore(join(base, 'database', 'office.db'));
  } catch (error) {
    throw new BackupError('in_use', { cause: error });
  }
  commitRestore(base, { keepAside, remove, now });
}
