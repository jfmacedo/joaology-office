import { chmodSync, closeSync, openSync } from 'node:fs';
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
    database.exec('ROLLBACK');
    throw error;
  }
}

/** Applies the migrations that this database doesn't have yet. */
export function migrate(
  database: DatabaseSync,
  migrations: readonly string[] = MIGRATIONS,
): void {
  inTransaction(database, () => {
    const row = database.prepare('PRAGMA user_version').get();
    const version = Number(row?.user_version);
    if (version > migrations.length) {
      throw new Error('The database was made by a newer version of the office');
    }
    for (const sql of migrations.slice(version)) database.exec(sql);
    database.exec(`PRAGMA user_version = ${migrations.length}`);
  });
}

/** Opens the database in a folder, or in memory for tests. */
export function openDatabase(folder?: string): DatabaseSync {
  const path = folder === undefined ? ':memory:' : join(folder, 'office.db');
  if (folder !== undefined) {
    // Created before SQLite writes, so it is never readable by others. The
    // files that SQLite adds beside it get the same access.
    closeSync(openSync(path, 'a', 0o600));
    chmodSync(path, 0o600);
  }
  const database = new DatabaseSync(path);
  try {
    database.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA secure_delete = ON;
    `);
    migrate(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
