import {
  chmodSync,
  closeSync,
  openSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from './migrations.ts';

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

const versionOf = (database: DatabaseSync) =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

/** Applies the migrations that this database doesn't have yet. */
export function migrate(
  database: DatabaseSync,
  migrations: readonly string[] = MIGRATIONS,
): void {
  inTransaction(database, () => {
    const version = versionOf(database);
    if (version > migrations.length) {
      throw new Error('The database was made by a newer version of the office');
    }
    for (const sql of migrations.slice(version)) database.exec(sql);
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

/** Nobody else may read it, not even while it is being written. */
function preparePrivateFile(path: string): void {
  closeSync(openSync(path, 'a', 0o600));
  chmodSync(path, 0o600);
}

const COPY = /^office-version-\d+\.db$/;

/**
 * Keeps the database as it was, beside the real one, before it is changed.
 * Only the latest copy stays, because it holds private data too.
 */
function keepCopy(database: DatabaseSync, folder: string): void {
  const name = `office-version-${versionOf(database)}.db`;
  const unfinished = join(folder, 'office-copy.tmp');
  rmSync(unfinished, { force: true });
  preparePrivateFile(unfinished);
  database.prepare('VACUUM INTO ?').run(unfinished);
  renameSync(unfinished, join(folder, name));
  for (const file of readdirSync(folder)) {
    if (COPY.test(file) && file !== name) rmSync(join(folder, file));
  }
}

/** Opens the database in a folder, or in memory for tests. */
export function openDatabase(
  folder?: string,
  migrations: readonly string[] = MIGRATIONS,
): DatabaseSync {
  const path = folder === undefined ? ':memory:' : join(folder, 'office.db');
  // The files that SQLite adds beside it get the same access.
  if (folder !== undefined) preparePrivateFile(path);
  const database = new DatabaseSync(path);
  try {
    database.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA secure_delete = ON;
      PRAGMA trusted_schema = OFF;
    `);
    checkIntegrity(database);
    const version = versionOf(database);
    if (folder !== undefined && version > 0 && version < migrations.length) {
      keepCopy(database, folder);
    }
    migrate(database, migrations);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
