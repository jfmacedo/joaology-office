import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Cipher } from './cipher.ts';
import { keepCopy, protectCopies } from './copies.ts';
import { preparePrivateFile } from './files.ts';
import type { KeyStore } from './keychain.ts';
import { openKeys } from './keys.ts';
import { MIGRATIONS, type Migration } from './migrations.ts';

/** From this version on, texts in the database are encrypted. */
const ENCRYPTED_SINCE = 3;

/** Runs everything or nothing. */
export function inTransaction<Result>(
  database: DatabaseSync,
  work: () => Result,
): Result {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    // SQLite has already undone it after some errors, such as a full disk.
    if (database.isTransaction) database.exec('ROLLBACK');
    throw error;
  }
}

/** Milliseconds to wait for another program that writes to the database. */
const PATIENCE = 5_000;
const IMPATIENCE = 250;

/** Without it, work on a blocked database fails soon instead of waiting. */
export function setPatience(database: DatabaseSync, isPatient: boolean): void {
  database.exec(`PRAGMA busy_timeout = ${isPatient ? PATIENCE : IMPATIENCE}`);
}

const versionOf = (database: DatabaseSync) =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

/** Whether it can be opened without an upgrade. Only reads. */
export function isPresentVersion(folder: string): boolean {
  let database: DatabaseSync | undefined;
  try {
    database = new DatabaseSync(join(folder, 'office.db'), { readOnly: true });
    return versionOf(database) === MIGRATIONS.length;
  } catch {
    return false;
  } finally {
    database?.close();
  }
}

function refuseNewer(version: number, migrations: readonly Migration[]): void {
  if (version > migrations.length) {
    throw new Error('The database was made by a newer version of the office');
  }
}

/** Applies the migrations that this database doesn't have yet. */
export function migrate(
  database: DatabaseSync,
  cipher: Cipher,
  migrations: readonly Migration[] = MIGRATIONS,
): void {
  inTransaction(database, () => {
    const version = versionOf(database);
    refuseNewer(version, migrations);
    for (const change of migrations.slice(version)) {
      if (typeof change === 'string') database.exec(change);
      else change(database, cipher);
    }
    if (database.prepare('PRAGMA foreign_key_check').get()) {
      throw new Error('The database has entries that belong to nothing');
    }
    database.exec(`PRAGMA user_version = ${migrations.length}`);
  });
}

function checkIntegrity(database: DatabaseSync): void {
  const result = database.prepare('PRAGMA quick_check(1)').get();
  if (result?.quick_check !== 'ok') throw new Error('The database is damaged');
}

/** Before anything is read or written with a key that isn't the right one. */
function checkKey(database: DatabaseSync, cipher: Cipher): void {
  const row = database.prepare('SELECT key_id, proof FROM encryption').get();
  if (
    row?.key_id !== cipher.keyId ||
    cipher.open(['encryption', 'proof'], row.proof) !== cipher.keyId
  ) {
    throw new Error(
      'office-keys.json belongs to another database. Nothing was changed',
    );
  }
}

/** Rewrites the file, so that no old unencrypted text is left inside it. */
function removeLeftovers(database: DatabaseSync): void {
  const row = database.prepare('SELECT cleaned FROM encryption').get();
  if (row?.cleaned === 1) return;
  database.exec('VACUUM');
  const result = database.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
  // While another program reads the database, it is tried at the next start.
  if (result?.busy === 0) {
    database.exec('UPDATE encryption SET cleaned = 1');
  }
}

function prepare(database: DatabaseSync): void {
  database.exec(`
    PRAGMA busy_timeout = ${PATIENCE};
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA secure_delete = ON;
    PRAGMA trusted_schema = OFF;
    PRAGMA temp_store = MEMORY;
  `);
}

/** An empty database for tests, only in memory. */
export function openMemoryDatabase(cipher: Cipher): DatabaseSync {
  const database = new DatabaseSync(':memory:');
  prepare(database);
  migrate(database, cipher);
  return database;
}

export interface Storage {
  database: DatabaseSync;
  cipher: Cipher;
}

/** Opens the database in a folder, with the keys that belong to it. */
export function openDatabase(
  folder: string,
  store: KeyStore,
  migrations: readonly Migration[] = MIGRATIONS,
): Storage {
  const path = join(folder, 'office.db');
  // The files that SQLite adds beside it get the same access.
  preparePrivateFile(path);
  const database = new DatabaseSync(path);
  try {
    prepare(database);
    checkIntegrity(database);
    const version = versionOf(database);
    refuseNewer(version, migrations);
    const encrypted = version >= ENCRYPTED_SINCE;
    // Never a new key for data that needs the old one.
    const cipher = openKeys(folder, store, !encrypted);
    if (encrypted) checkKey(database, cipher);
    if (version > 0 && version < migrations.length) {
      keepCopy(database, folder, version, cipher);
    }
    migrate(database, cipher, migrations);
    if (migrations.length >= ENCRYPTED_SINCE) removeLeftovers(database);
    protectCopies(folder, cipher);
    return { database, cipher };
  } catch (error) {
    database.close();
    throw error;
  }
}
