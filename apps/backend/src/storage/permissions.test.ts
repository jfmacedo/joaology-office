// The upgrade to version 16, with permissions of version 15. Synthetic data
// and invented keys only.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { INITIAL_TEAM } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createGrantStore } from '../security/grants.ts';
import { INITIAL_POLICY, type Grants } from '../security/policy.ts';
import { createOldRoster } from '../testPermissions.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import { MIGRATIONS, permissionsPlace } from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 15);
const UPGRADED = MIGRATIONS.slice(0, 16);
const [SOPHIE, WILL, JULIA, ALEX] = INITIAL_TEAM.employees.map(
  ({ id }) => id,
) as [string, string, string, string];
const NEWCOMER = 'agent-42';

let base: string;
let folder: string;
let keys: ReturnType<typeof createKeyMemory>;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'office-test-'));
  folder = join(base, 'database');
  mkdirSync(folder);
  mkdirSync(join(base, 'files'));
  keys = createKeyMemory();
});
afterEach(() => {
  rmSync(base, { recursive: true });
});

const version = (database: DatabaseSync) =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

/** Everything in all tables that version 15 has, without the permissions. */
function everythingElse(database: DatabaseSync) {
  const tables = database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map(({ name }) => String(name))
    .filter((name) => !/permission/.test(name))
    .toSorted();
  return tables.map((table) => {
    const rows = database.prepare(`SELECT * FROM ${table}`).all();
    return [
      table,
      rows.map((row) =>
        Object.fromEntries(
          Object.entries(row).filter(([column]) => column !== 'clean_from'),
        ),
      ),
    ];
  });
}
const oldRows = (database: DatabaseSync) =>
  database
    .prepare('SELECT * FROM agent_permissions ORDER BY agent_id, tool, scope')
    .all();

/** Some permissions were taken away, and some never counted. */
function makeOld() {
  const storage = openDatabase(folder, keys, OLD);
  const { database, cipher } = storage;
  createOldRoster(storage);
  database.exec(`
    DELETE FROM agent_permissions
      WHERE agent_id = '${WILL}' AND scope = 'finance-documents';
    UPDATE agent_permissions SET permission = 'approval'
      WHERE agent_id = '${SOPHIE}' AND scope = 'education';
    DELETE FROM agent_permissions WHERE agent_id = '${JULIA}';
    INSERT INTO agent_permissions VALUES
      ('${WILL}', 'file.read', 'security-logs', 'allowed', 1),
      ('${WILL}', 'shell.run', 'everything', 'allowed', 1),
      ('${WILL}', 'constructor', 'name', 'allowed', 1);
    UPDATE agent_permissions SET permission = 'allowed'
      WHERE agent_id = '${SOPHIE}' AND tool = 'email.send';
    INSERT INTO agents
      SELECT '${NEWCOMER}', 'Newcomer', 'Tester', department_id, 'spare-1',
        'spare', 1, 1 FROM agents WHERE id = '${WILL}';
    INSERT INTO agent_permissions
      VALUES ('${NEWCOMER}', 'file.read', 'own-workspace', 'allowed', 1);
    INSERT INTO conversations (id, created_by, agent_id, title, context,
        read_from, archived_at, version, created_at, updated_at)
      VALUES ('00000000-0000-4000-8000-000000000001', 'ceo', '${WILL}',
        zeroblob(40), zeroblob(40), 0, NULL, 1, 1, 1);
  `);
  const kept = { rest: everythingElse(database), rows: oldRows(database) };
  database.close();
  return { ...kept, cipher };
}

const without = (grants: Grants, tool: keyof Grants, scope: string) =>
  Object.fromEntries(
    Object.entries(grants).map(([one, scopes]) => [
      one,
      one === tool
        ? Object.fromEntries(
            Object.entries(scopes).filter(([each]) => each !== scope),
          )
        : scopes,
    ]),
  );

/** What counted in version 15, written down by hand. */
const EXPECTED: [string, Grants][] = [
  [WILL, without(INITIAL_POLICY.get(WILL)!, 'file.read', 'finance-documents')],
  [
    SOPHIE,
    {
      ...INITIAL_POLICY.get(SOPHIE)!,
      'task.create': {
        ...INITIAL_POLICY.get(SOPHIE)!['task.create'],
        education: 'approval',
      },
    },
  ],
  [JULIA, {}],
  [ALEX, INITIAL_POLICY.get(ALEX)!],
  [NEWCOMER, {}],
];

describe('the upgrade that seals the permissions', () => {
  it('keeps exactly what counted, and gives nobody more', () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    // Before any other code of the office has touched it.
    expect(
      database
        .prepare(
          'SELECT DISTINCT version, origin FROM permission_sets ORDER BY 1',
        )
        .all(),
    ).toEqual([{ version: 1, origin: 'upgrade' }]);
    const store = createGrantStore(database, storage.cipher);
    for (const [agentId, grants] of EXPECTED) {
      expect(store.read(agentId), agentId).toEqual({
        version: 1,
        grants,
        damaged: false,
        ignored: 0,
      });
    }
    database.close();
  });

  it('changes nothing else, and leaves nothing readable', () => {
    const { rest } = makeOld();
    const { database } = openDatabase(folder, keys);
    expect(version(database)).toBe(MIGRATIONS.length);
    expect(everythingElse(database)).toEqual(rest);
    expect(
      database.prepare('SELECT clean_from FROM conversations').all(),
    ).toEqual([{ clean_from: 0 }]);
    expect(
      database
        .prepare("SELECT 1 FROM sqlite_schema WHERE name = 'agent_permissions'")
        .all(),
    ).toEqual([]);
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(database.prepare('PRAGMA integrity_check').get()).toEqual({
      integrity_check: 'ok',
    });
    database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const bytes = readFileSync(join(folder, 'office.db'));
    expect(bytes.includes(Buffer.from('finance-documents'))).toBe(false);
    database.close();
  });

  it('changes nothing if it is interrupted, and works the next time', () => {
    const { rest, rows } = makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => openDatabase(folder, keys, [...UPGRADED, broken])).toThrow(
      'power failure',
    );
    const old = openDatabase(folder, keys, OLD);
    expect(version(old.database)).toBe(15);
    expect(everythingElse(old.database)).toEqual(rest);
    expect(oldRows(old.database)).toEqual(rows);
    old.database.close();
    const after = openDatabase(folder, keys);
    expect(version(after.database)).toBe(MIGRATIONS.length);
    after.database.close();
  });

  it('makes an encrypted copy, which brings back version 15', () => {
    const { rest, rows } = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    const name = 'office-version-15.db';
    expect(listCopies(folder)).toContain(name);
    const bytes = readFileSync(join(folder, `${name}.encrypted`));
    expect(bytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    restoreCopy(folder, name, cipher);
    const old = openDatabase(folder, keys, OLD);
    expect(everythingElse(old.database)).toEqual(rest);
    expect(oldRows(old.database)).toEqual(rows);
    old.database.close();
    // And it can be upgraded once more.
    openDatabase(folder, keys).database.close();
  });

  it('is also made for a backup of version 15', async () => {
    const storage = openDatabase(folder, keys, OLD);
    createOldRoster(storage);
    storage.database.exec(
      `DELETE FROM agent_permissions
       WHERE agent_id = '${WILL}' AND scope = 'finance-documents'`,
    );
    const root = join(base, 'backups');
    const { name } = await createBackup({
      base,
      storage,
      root,
      kind: 'manual',
      now: Date.UTC(2030, 0, 1),
    });
    storage.database.close();
    const prepared = await prepareRestore({
      base,
      path: join(root, name),
      store: keys,
    });
    replaceData(base, prepared, { keepAside: false });
    const restored = openDatabase(folder, keys);
    const roster = createRoster(restored);
    expect(roster.grantsOf(WILL)).toEqual(EXPECTED[0]![1]);
    expect(roster.grantsOf(ALEX)).toEqual(INITIAL_POLICY.get(ALEX));
    restored.database.close();
  });

  it('can’t be followed by a set for somebody else', () => {
    makeOld();
    const { database, cipher } = openDatabase(folder, keys);
    const row = database
      .prepare('SELECT content FROM permission_sets WHERE agent_id = ?')
      .get(SOPHIE);
    expect(() =>
      cipher.open(permissionsPlace(WILL, 1, 'upgrade'), row?.content),
    ).toThrow();
    database.close();
  });
});
