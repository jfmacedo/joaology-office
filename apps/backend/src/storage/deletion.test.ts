// The upgrade to version 21, which lets a memory and a saved result outlive
// their task. Synthetic data only, in temporary folders.
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createAudit } from '../audit/audit.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createMemories } from '../memories/memories.ts';
import { keepCopy, listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import {
  filePlace,
  memoryPlace,
  MIGRATIONS,
  resultPlace,
  taskPlace,
} from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 20);
const UPGRADED = MIGRATIONS.slice(0, 21);
const COPY = 'office-version-20.db';
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const [TASK, ATTEMPT, FILE, CHAT] = [1, 2, 3, 4].map(id) as [
  string,
  string,
  string,
  string,
];
/** From a task, from a conversation, and written by the CEO. */
const MEMORIES = [13, 11, 12].map(id);

let base: string;
let folder: string;
let keys: ReturnType<typeof createKeyMemory>;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'office-test-'));
  folder = join(base, 'database');
  mkdirSync(folder);
  mkdirSync(join(base, 'files'), { mode: 0o700 });
  keys = createKeyMemory();
});
afterEach(() => {
  rmSync(base, { recursive: true });
});

const version = (database: DatabaseSync) =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

/** Every row of version 20 in its order, in its exact encrypted bytes. */
const everything = (database: DatabaseSync) =>
  database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map(({ name }) => String(name))
    .toSorted()
    .map((table) => [
      table,
      database
        .prepare(`SELECT * FROM ${table} ORDER BY rowid`)
        .all()
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(([name]) => !name.startsWith('kept_')),
          ),
        ),
    ]);

function fill({ database, cipher }: Storage) {
  createRoster({ database, cipher });
  database
    .prepare(
      `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
         description, language, priority, status, version, created_at,
         updated_at, ended_at)
       VALUES (?, 'ceo', 'agent-02', ?, ?, 'pt-BR', 'low', 'completed', 1, 1, 1,
         1)`,
    )
    .run(
      TASK,
      cipher.seal(taskPlace(TASK, 'title'), 'Synthetic task'),
      cipher.seal(taskPlace(TASK, 'description'), ''),
    );
  database
    .prepare(
      `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
         repeatable, started_at, ended_at, result, model, simulated)
       VALUES (?, ?, 'agent-02', 1, 'completed', 1, 1, 2, ?, 'test:1', 1)`,
    )
    .run(ATTEMPT, TASK, cipher.seal(resultPlace(ATTEMPT), 'Synthetic result'));
  database
    .prepare(
      `INSERT INTO files (id, created_by, agent_id, area, path, type, size,
         checksum, origin, execution_id, state, version, created_at, updated_at)
       VALUES (?, 'ceo', 'agent-02', 'own-workspace', ?, 'text', 5, ?,
         'generated', ?, 'stored', 1, 1, 1)`,
    )
    .run(
      FILE,
      cipher.seal(filePlace(FILE, 'path'), 'synthetic.txt'),
      cipher.seal(filePlace(FILE, 'checksum'), 'synthetic'),
      ATTEMPT,
    );
  const memory = database.prepare(
    `INSERT INTO memories (id, created_by, owner_agent_id, everyone, kind,
       content, origin, suggested_by, source, task_id, model, simulated, edited,
       version, created_at, updated_at)
     VALUES (?, 'ceo', ?, 0, 'fact', ?, ?, ?, ?, ?, ?, ?, 0, 1, 1, 1)`,
  );
  for (const [index, source] of ['task', 'conversation', null].entries()) {
    const one = MEMORIES[index]!;
    memory.run(
      one,
      // The last one is for somebody whom the CEO has chosen.
      source ? 'agent-02' : null,
      cipher.seal(memoryPlace(one), `Synthetic memory ${String(index)}`),
      source ? 'suggestion' : 'ceo',
      source && 'agent-01',
      source,
      source === 'task' ? TASK : null,
      source && 'test:1',
      source && 1,
    );
  }
  database.exec(`
    INSERT INTO memory_grants VALUES ('${MEMORIES[2]!}', 'agent-03', NULL);
    INSERT INTO memory_grants VALUES ('${MEMORIES[2]!}', NULL, 'finance');
    INSERT INTO conversations (id, created_by, agent_id, read_from, version,
      created_at, updated_at) VALUES ('${CHAT}', 'ceo', 'agent-02', 0, 1, 1, 1);
    INSERT INTO conversation_turns (id, conversation_id, agent_id, usual, state,
      memories, created_at, ended_at)
      VALUES (5, '${CHAT}', 'agent-02', 'en', 'complete', 2, 1, 2);
    INSERT INTO turn_memories VALUES (5, '${MEMORIES[0]!}', 1);
    INSERT INTO turn_memories VALUES (5, '${MEMORIES[2]!}', 1);
  `);
  createAudit({ storage: { database, cipher } }).append({
    type: 'office-paused',
  });
}

function makeOld() {
  const storage = openDatabase(folder, keys, OLD);
  fill(storage);
  const before = everything(storage.database);
  storage.database.close();
  return before;
}

const memoriesOf = (storage: Storage) =>
  createMemories({
    storage,
    roster: createRoster(storage),
    ai: { generate: () => Promise.reject(new Error('not used')) },
    live: { publish: () => undefined, add: () => undefined },
    wordsOf: () => undefined,
  });

function expectUpgraded(storage: Storage, before: unknown) {
  const { database } = storage;
  expect(version(database)).toBe(MIGRATIONS.length);
  expect(everything(database)).toEqual(before);
  expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  expect(database.prepare('PRAGMA integrity_check').get()).toEqual({
    integrity_check: 'ok',
  });
  const memories = memoriesOf(storage);
  expect(memories.list().memories.map(({ text }) => text)).toEqual([
    'Synthetic memory 2',
    'Synthetic memory 1',
    'Synthetic memory 0',
  ]);
  const mayUse = (agentId: string) =>
    MEMORIES.map((one) => memories.mayUseAll(agentId, [one]));
  expect(mayUse('agent-01')).toEqual([false, false, false]);
  expect(mayUse('agent-02')).toEqual([true, true, true]);
  expect(mayUse('agent-03')).toEqual([false, false, true]);
}

describe('the upgrade that lets tasks be deleted', () => {
  it('keeps every row, its order and its encrypted bytes', () => {
    const before = makeOld();
    const storage = openDatabase(folder, keys, UPGRADED);
    expect(version(storage.database)).toBe(21);
    expect(everything(storage.database)).toEqual(before);
    storage.database.close();
    const latest = openDatabase(folder, keys);
    expectUpgraded(latest, before);
    latest.database.close();
  });

  it('has the same indexes and references as before', () => {
    const shape = (database: DatabaseSync) => [
      database
        .prepare(
          `SELECT name, tbl_name FROM sqlite_schema WHERE type <> 'table'
           ORDER BY name`,
        )
        .all(),
      ...['memory_grants', 'turn_memories', 'files'].map((table) =>
        database.prepare(`PRAGMA foreign_key_list(${table})`).all(),
      ),
    ];
    const old = openDatabase(folder, keys, OLD);
    const before = shape(old.database);
    old.database.close();
    const storage = openDatabase(folder, keys, UPGRADED);
    expect(shape(storage.database)).toEqual(before);
    storage.database.close();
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
    expect(version(old.database)).toBe(20);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const after = openDatabase(folder, keys);
    expectUpgraded(after, before);
    after.database.close();
  });

  it('first makes an encrypted copy, which brings back version 20', () => {
    const before = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    expect(listCopies(folder)).toContain(COPY);
    const bytes = readFileSync(join(folder, `${COPY}.encrypted`));
    for (const words of ['SQLite format 3', 'Synthetic', TASK]) {
      expect(bytes.includes(Buffer.from(words)), words).toBe(false);
    }
    // Nothing unencrypted is left beside it.
    expect(readdirSync(folder).filter((name) => /copy|tmp/.test(name))).toEqual(
      [],
    );
    restoreCopy(folder, COPY, cipher);
    const old = openDatabase(folder, keys, OLD);
    expect(version(old.database)).toBe(20);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const again = openDatabase(folder, keys);
    expectUpgraded(again, before);
    again.database.close();
  });

  it('does not start without a copy that could be checked', () => {
    const before = makeOld();
    // No copy can be written where a folder is.
    mkdirSync(join(folder, `${COPY}.encrypted`));
    writeFileSync(join(folder, `${COPY}.encrypted`, 'one'), '');
    expect(() => openDatabase(folder, keys)).toThrow();
    const old = openDatabase(folder, keys, OLD);
    expect(version(old.database)).toBe(20);
    expect(everything(old.database)).toEqual(before);
    // The copy has to be what it says.
    expect(() => {
      keepCopy(old.database, folder, 19, old.cipher);
    }).toThrow('could not be checked');
    expect(existsSync(join(folder, 'office-version-19.db.encrypted'))).toBe(
      false,
    );
    old.database.close();
  });

  it('is also made for a backup of version 20', async () => {
    const before = makeOld();
    const storage = openDatabase(folder, keys, OLD);
    const root = join(base, 'backups');
    const now = Date.UTC(2030, 0, 1);
    const { name } = await createBackup({
      base,
      storage,
      root,
      kind: 'manual',
      now,
    });
    storage.database.exec('DELETE FROM turn_memories');
    storage.database.close();
    const path = join(root, name);
    const prepared = await prepareRestore({ base, path, store: keys });
    replaceData(base, prepared, { keepAside: false });
    const restored = openDatabase(folder, keys);
    expectUpgraded(restored, before);
    restored.database.close();
  });
});

describe('the new references', () => {
  const open = () => {
    makeOld();
    return openDatabase(folder, keys);
  };

  it('let a memory say that its task was deleted', () => {
    const storage = open();
    const { database } = storage;
    database.exec(`
      UPDATE files SET execution_id = NULL;
      DELETE FROM task_executions;
      DELETE FROM tasks;
    `);
    const found = memoriesOf(storage)
      .list()
      .memories.find((one) => one.id === MEMORIES[0]);
    expect(found?.suggested?.source).toEqual({ type: 'task', taskId: null });
    database.close();
  });

  it('refuse what makes no sense', () => {
    const { database } = open();
    for (const sql of [
      `UPDATE memories SET task_id = '${TASK}'`,
      `UPDATE memories SET task_id = '${randomUUID()}' WHERE source = 'task'`,
      'UPDATE memories SET source = NULL',
      'UPDATE files SET kept_complete = 1',
      'UPDATE files SET kept_complete = 2, execution_id = NULL',
      'UPDATE files SET kept_simulated = 2',
      'DELETE FROM tasks',
    ]) {
      expect(() => {
        database.exec(sql);
      }, sql).toThrow(/constraint/i);
    }
    database.close();
  });
});
