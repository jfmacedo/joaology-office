// The upgrade to version 17. Synthetic data only, in temporary folders.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { INITIAL_RESPONSIBILITIES_PT } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { createOldRoster } from '../testPermissions.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import {
  MIGRATIONS,
  profilePlace,
  resultPlace,
  taskPlace,
} from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 16);
const UPGRADED = MIGRATIONS.slice(0, 17);
const NEW_COLUMNS = new Set([
  'responsibilities_pt',
  'restored_from',
  'model_provider',
  'model_name',
]);
const TASK = '00000000-0000-4000-8000-000000000001';
const DUTY = 'Water the synthetic plants';
const SECRET_WORDS = [
  'à vontade',
  DUTY,
  'Synthetic result',
  'Planejar estudos',
];
const id = (number: number) => `00000000-0000-4000-8000-00000000000${number}`;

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

/** Everything that version 16 has, in its exact encrypted bytes. */
function everything(database: DatabaseSync) {
  return database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map(({ name }) => String(name))
    .toSorted()
    .map((table) => [
      table,
      database
        .prepare(`SELECT * FROM ${table}`)
        .all()
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(
              ([column]) =>
                !NEW_COLUMNS.has(column) &&
                !(column === 'provider' && table !== 'conversation_turns') &&
                !(column === 'model' && table === 'ai_requests'),
            ),
          ),
        ),
    ]);
}

/** A changed employee, a damaged earlier profile, and work from before. */
function fill({ database, cipher }: Storage) {
  createOldRoster({ database, cipher });
  const add = database.prepare(
    `INSERT INTO agent_profiles (agent_id, version, personality,
       responsibilities, preferred_language, teaches, created_at)
     VALUES (?, ?, ?, ?, 'pt-BR', '[]', 7)`,
  );
  const profile = (agentId: string, number: number, duties: string) => {
    const seal = (column: 'personality' | 'responsibilities', text: string) =>
      cipher.seal(profilePlace(agentId, number, column), text);
    add.run(
      agentId,
      number,
      seal('personality', 'calm and à vontade'),
      seal('responsibilities', duties),
    );
  };
  profile('agent-02', 2, JSON.stringify([DUTY]));
  profile('agent-04', 2, JSON.stringify([DUTY]));
  database.exec(`
    UPDATE agent_profiles SET responsibilities = zeroblob(40)
      WHERE agent_id = 'agent-04' AND version = 1;
  `);
  database
    .prepare(
      `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
         description, language, priority, status, version, created_at,
         updated_at)
       VALUES (?, 'ceo', 'agent-02', ?, ?, 'pt-BR', 'low', 'completed', 2, 1, 3)`,
    )
    .run(
      TASK,
      cipher.seal(taskPlace(TASK, 'title'), 'Synthetic task'),
      cipher.seal(taskPlace(TASK, 'description'), ''),
    );
  const attempt = database.prepare(
    `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
       repeatable, kind, started_at, ended_at, problem, result, model,
       simulated) VALUES (?, ?, 'agent-02', ?, ?, 1, 'text', 1, 2, ?, ?, ?, ?)`,
  );
  attempt.run(id(2), TASK, 1, 'failed', 'timeout', null, null, null);
  const result = cipher.seal(resultPlace(id(3)), 'Synthetic result');
  attempt.run(id(3), TASK, 2, 'completed', null, result, 'old:1', 0);
}

function makeOld() {
  const storage = openDatabase(folder, keys, OLD);
  fill(storage);
  const before = everything(storage.database);
  storage.database.close();
  return before;
}

function expectUpgraded(storage: Storage) {
  expect(version(storage.database)).toBe(MIGRATIONS.length);
  const roster = createRoster(storage);
  expect(roster.find('agent-01')).toMatchObject({
    version: 1,
    responsibilitiesPt: INITIAL_RESPONSIBILITIES_PT['agent-01'],
  });
  // No translation is invented for what the CEO has written.
  expect(roster.find('agent-02')).toMatchObject({
    version: 2,
    personality: 'calm and à vontade',
    responsibilities: [DUTY],
    responsibilitiesPt: [],
  });
  expect(
    roster
      .versionsOf('agent-02')
      ?.map((one) => [one.version, one.responsibilitiesPt]),
  ).toEqual([
    [2, []],
    [1, INITIAL_RESPONSIBILITIES_PT['agent-02']],
  ]);
  const tasks = createTaskStore(storage, {
    now: () => 9,
  } as Parameters<typeof createTaskStore>[1]);
  const { task, executions } = tasks.details(TASK)!;
  expect(task.title).toBe('Synthetic task');
  expect(task.model).toBeUndefined();
  const [done, failed] = executions;
  expect(done).toMatchObject({ model: 'old:1', result: 'Synthetic result' });
  // Nobody has written it down, so it stays unknown.
  for (const one of [failed, done]) expect(one?.provider).toBeUndefined();
  expect(failed?.model).toBeUndefined();
}

describe('the upgrade that adds profiles in two languages and models', () => {
  it('keeps everything, in exactly the same bytes', () => {
    const before = makeOld();
    const { database } = openDatabase(folder, keys, UPGRADED);
    expect(version(database)).toBe(17);
    expect(everything(database)).toEqual(before);
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(database.prepare('PRAGMA integrity_check').get()).toEqual({
      integrity_check: 'ok',
    });
    database.close();
    const latest = openDatabase(folder, keys);
    expectUpgraded(latest);
    latest.database.close();
  });

  it('leaves nothing readable', () => {
    makeOld();
    const { database } = openDatabase(folder, keys);
    database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    database.close();
    const bytes = readFileSync(join(folder, 'office.db'));
    for (const words of SECRET_WORDS) {
      expect(bytes.includes(Buffer.from(words)), words).toBe(false);
    }
  });

  it('binds each text to its employee, version and language', () => {
    makeOld();
    const { database, cipher } = openDatabase(folder, keys);
    const sealed = database
      .prepare(
        `SELECT responsibilities_pt AS text FROM agent_profiles
         WHERE agent_id = 'agent-01'`,
      )
      .get()?.text;
    expect(() =>
      cipher.open(profilePlace('agent-01', 1, 'responsibilities_pt'), sealed),
    ).not.toThrow();
    for (const place of [
      profilePlace('agent-02', 1, 'responsibilities_pt'),
      profilePlace('agent-01', 2, 'responsibilities_pt'),
      profilePlace('agent-01', 1, 'responsibilities'),
    ]) {
      expect(() => cipher.open(place, sealed)).toThrow();
    }
    database.close();
  });

  it('changes nothing if it is interrupted, and works the next time', () => {
    const before = makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => openDatabase(folder, keys, [...UPGRADED, broken])).toThrow(
      'power failure',
    );
    const old = openDatabase(folder, keys, OLD);
    expect(version(old.database)).toBe(16);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const after = openDatabase(folder, keys);
    expectUpgraded(after);
    after.database.close();
  });

  it('makes an encrypted copy, which brings back version 16', () => {
    const before = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    const name = 'office-version-16.db';
    expect(listCopies(folder)).toContain(name);
    const bytes = readFileSync(join(folder, `${name}.encrypted`));
    expect(bytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    restoreCopy(folder, name, cipher);
    const old = openDatabase(folder, keys, OLD);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const again = openDatabase(folder, keys);
    expectUpgraded(again);
    again.database.close();
  });

  it('is also made for a backup of version 16', async () => {
    const storage = openDatabase(folder, keys, OLD);
    fill(storage);
    const root = join(base, 'backups');
    const now = Date.UTC(2030, 0, 1);
    const { name } = await createBackup({
      base,
      storage,
      root,
      kind: 'manual',
      now,
    });
    storage.database.close();
    const path = join(root, name);
    const prepared = await prepareRestore({ base, path, store: keys });
    replaceData(base, prepared, { keepAside: false });
    const restored = openDatabase(folder, keys);
    expectUpgraded(restored);
    restored.database.close();
  });

  it('refuses what makes no sense, whatever the code does', () => {
    makeOld();
    const { database } = openDatabase(folder, keys);
    for (const wrong of [
      "UPDATE tasks SET model_provider = 'local'",
      "UPDATE tasks SET model_name = 'a:1'",
      "UPDATE tasks SET model_provider = '', model_name = ''",
      'UPDATE agent_profiles SET restored_from = version',
      'UPDATE agent_profiles SET responsibilities_pt = zeroblob(3)',
    ]) {
      expect(() => {
        database.exec(wrong);
      }, wrong).toThrow(/CHECK/);
    }
    database.close();
  });
});
