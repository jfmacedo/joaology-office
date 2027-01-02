import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  inTransaction,
  migrate,
  openDatabase as openWithKeys,
  openMemoryDatabase,
} from './database.ts';
import { createCipher, createKey } from './cipher.ts';
import { openDatabaseFolder } from './dataDirectory.ts';
import { createKeyMemory } from './keychain.ts';
import { MIGRATIONS, type Migration } from './migrations.ts';

let folder: string;
let store: ReturnType<typeof createKeyMemory>;
const cipher = createCipher('test', createKey());

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'office-test-'));
  store = createKeyMemory();
});

afterEach(() => {
  rmSync(folder, { recursive: true });
});

const openDatabase = (path: string, migrations?: readonly Migration[]) =>
  openWithKeys(path, store, migrations).database;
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
    expect(tables.map(({ name }) => name)).toEqual([
      'agent_messages',
      'agent_profiles',
      'agents',
      'ai_requests',
      'approval_state',
      'approvals',
      'audit_events',
      'audit_state',
      'conversation_turns',
      'conversations',
      'credentials',
      'current_permissions',
      'departments',
      'encryption',
      'execution_files',
      'execution_memories',
      'files',
      'interface_settings',
      'meeting_answers',
      'meeting_executions',
      'meeting_memories',
      'meeting_participants',
      'meeting_remarks',
      'meeting_tasks',
      'meetings',
      'memories',
      'memory_grants',
      'memory_settings',
      'message_parts',
      'messages',
      'permission_sets',
      'sessions',
      'task_attachments',
      'task_dependencies',
      'task_executions',
      'task_files',
      'task_plans',
      'task_report_parts',
      'task_reports',
      'tasks',
      'turn_memories',
      'users',
    ]);
    expect(readdirSync(folder).filter((file) => /version/.test(file))).toEqual(
      [],
    );
    database.close();
  });

  it('keep data, and undo everything if one step fails', () => {
    const database = new DatabaseSync(':memory:');
    const first =
      'CREATE TABLE one (id INTEGER) STRICT; INSERT INTO one VALUES (1);';
    migrate(database, cipher, [first]);
    expect(() => {
      migrate(database, cipher, [
        first,
        'CREATE TABLE two (id INTEGER)',
        'wrong',
      ]);
    }).toThrow();
    expect(version(database)).toBe(1);
    expect(database.prepare('SELECT * FROM one').all()).toHaveLength(1);
    expect(() => database.prepare('SELECT * FROM two')).toThrow();
    database.close();
  });

  it('refuse a database from a newer version', () => {
    const database = new DatabaseSync(':memory:');
    migrate(database, cipher, ['', '']);
    expect(() => {
      migrate(database, cipher, ['']);
    }).toThrow('newer version');
    database.close();
  });

  it('never leave a session without its user', () => {
    const database = openMemoryDatabase(cipher);
    expect(() => {
      database.exec(
        "INSERT INTO sessions VALUES ('a', 'nobody', 'b', 1, 2, 3)",
      );
    }).toThrow('FOREIGN KEY');
    database.close();
  });
});

describe('a database that is already in use', () => {
  /** As it was before the employees were stored. */
  function openOld() {
    const database = openDatabase(folder, MIGRATIONS.slice(0, 1));
    database.exec(`
      INSERT INTO users VALUES ('ceo', 'Synthetic', 'hash', 1);
      INSERT INTO sessions VALUES ('s1', 'ceo', 'token', 1, 2, NULL);
    `);
    return database;
  }
  const content = (database: DatabaseSync) => [
    database.prepare('SELECT * FROM users').all(),
    database.prepare('SELECT * FROM sessions').all(),
  ];
  const copies = () =>
    readdirSync(folder).filter(
      (file) => !/^office(\.db|-keys\.json)/.test(file),
    );

  it('keeps the password and sessions, and a private copy', () => {
    const old = openOld();
    const before = content(old);
    old.close();
    const database = openDatabase(folder);
    expect(version(database)).toBe(MIGRATIONS.length);
    expect(content(database)).toEqual(before);
    database.close();
    expect(copies()).toEqual(['office-version-1.db.encrypted']);
    const path = join(folder, 'office-version-1.db.encrypted');
    expect(access(path)).toBe(0o600);
    // Nothing to do, so no other copy either.
    const { mtimeMs } = statSync(path);
    openDatabase(folder).close();
    expect(statSync(path).mtimeMs).toBe(mtimeMs);
  });

  it('is unchanged after a failed migration, and can try again', () => {
    const old = openOld();
    const before = content(old);
    old.close();
    for (const wrong of [
      'DELETE FROM sessions; DELETE FROM users; wrong',
      // Leaves an entry that belongs to nothing.
      `CREATE TABLE lost (user_id TEXT REFERENCES users (id)
         DEFERRABLE INITIALLY DEFERRED);
       INSERT INTO lost VALUES ('nobody');`,
    ]) {
      expect(() => openDatabase(folder, [MIGRATIONS[0]!, wrong])).toThrow();
      const same = openDatabase(folder, MIGRATIONS.slice(0, 1));
      expect(version(same)).toBe(1);
      expect(content(same)).toEqual(before);
      same.close();
    }
    const database = openDatabase(folder);
    expect(content(database)).toEqual(before);
    database.close();
  });

  it('keeps a copy for each version, all encrypted', () => {
    openOld().close();
    const two = [...MIGRATIONS.slice(0, 1), 'CREATE TABLE two (id INTEGER)'];
    openDatabase(folder, two).close();
    const three = [...two, MIGRATIONS[1]!, MIGRATIONS[2]!];
    openDatabase(folder, three).close();
    expect(copies()).toEqual([
      'office-version-1.db.encrypted',
      'office-version-2.db.encrypted',
    ]);
  });

  it.each(MIGRATIONS.slice(1).map((_, index) => index + 1))(
    'is upgraded from version %i without a loss',
    (from) => {
      const old = openDatabase(folder, MIGRATIONS.slice(0, from));
      old.exec(`
        INSERT INTO users VALUES ('ceo', 'Synthetic', 'hash', 1);
        INSERT INTO sessions VALUES ('s1', 'ceo', 'token', 1, 2, NULL);
      `);
      const before = content(old);
      old.close();
      const database = openDatabase(folder);
      const rows = (sql: string) => database.prepare(sql).all();
      expect(version(database)).toBe(MIGRATIONS.length);
      expect(content(database)).toEqual(before);
      expect(rows('PRAGMA integrity_check')).toEqual([
        { integrity_check: 'ok' },
      ]);
      expect(rows('PRAGMA foreign_key_check')).toEqual([]);
      database.close();
      expect(copies()).toEqual([`office-version-${String(from)}.db.encrypted`]);
    },
  );

  it('is not touched if it is damaged', () => {
    writeFileSync(join(folder, 'office.db'), 'not a database '.repeat(100));
    expect(() => openDatabase(folder)).toThrow();
    expect(copies()).toEqual([]);
  });
});

describe('transactions', () => {
  it('happen completely or not at all', () => {
    const database = openMemoryDatabase(cipher);
    const add = database.prepare(
      "INSERT INTO departments VALUES (?, ?, '', 1)",
    );
    expect(() => {
      inTransaction(database, () => {
        add.run('one', 'One');
        add.run('one', 'Again');
      });
    }).toThrow('UNIQUE');
    expect(database.isTransaction).toBe(false);
    expect(database.prepare('SELECT * FROM departments').all()).toEqual([]);
    database.close();
  });
});
