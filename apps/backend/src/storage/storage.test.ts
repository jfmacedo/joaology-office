import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate, openDatabase } from './database.ts';
import { openDatabaseFolder } from './dataDirectory.ts';
import { MIGRATIONS } from './migrations.ts';

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'office-test-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true });
});

const access = (path: string) => statSync(path).mode & 0o777;
const version = (database: DatabaseSync) =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

describe('private folder', () => {
  it('is readable by the owner only, also if it was open before', () => {
    mkdirSync(join(folder, 'database'));
    chmodSync(join(folder, 'database'), 0o755);
    const path = openDatabaseFolder(folder);
    expect(access(path)).toBe(0o700);
    const database = openDatabase(path);
    const files = readdirSync(path);
    expect(files).toContain('office.db');
    for (const file of files) {
      expect(access(join(path, file)), file).toBe(0o600);
    }
    database.close();
  });

  it('is never inside the source tree', () => {
    const source = fileURLToPath(new URL('../../../../', import.meta.url));
    const link = join(folder, 'link');
    symlinkSync(source, link);
    for (const path of [
      source,
      join(source, 'private', 'new'),
      join(link, 'new'),
      join(folder, 'link', 'apps', '..'),
    ]) {
      expect(() => openDatabaseFolder(path), path).toThrow('source tree');
    }
    expect(() => openDatabaseFolder('data')).toThrow('absolute');
  });
});

describe('migrations', () => {
  it('make a new database, and change nothing the second time', () => {
    openDatabase(folder).close();
    const database = openDatabase(folder);
    expect(version(database)).toBe(MIGRATIONS.length);
    const tables = database
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name",
      )
      .all();
    expect(tables.map(({ name }) => name)).toEqual(['sessions', 'users']);
    database.close();
  });

  it('keep data, and undo everything if one step fails', () => {
    const database = new DatabaseSync(':memory:');
    const first =
      'CREATE TABLE one (id INTEGER) STRICT; INSERT INTO one VALUES (1);';
    migrate(database, [first]);
    expect(() => {
      migrate(database, [first, 'CREATE TABLE two (id INTEGER)', 'wrong']);
    }).toThrow();
    expect(version(database)).toBe(1);
    expect(database.prepare('SELECT * FROM one').all()).toHaveLength(1);
    expect(() => database.prepare('SELECT * FROM two')).toThrow();
    database.close();
  });

  it('refuse a database from a newer version', () => {
    const database = new DatabaseSync(':memory:');
    migrate(database, ['', '']);
    expect(() => {
      migrate(database, ['']);
    }).toThrow('newer version');
    database.close();
  });

  it('never leave a session without its user', () => {
    const database = openDatabase();
    expect(() => {
      database.exec(
        "INSERT INTO sessions VALUES ('a', 'nobody', 'b', 1, 2, 3)",
      );
    }).toThrow('FOREIGN KEY');
    database.close();
  });
});
