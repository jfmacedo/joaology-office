// The upgrade to version 12, in the middle of a mission of version 11.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createOldRoster } from '../testPermissions.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import {
  messagePlace,
  MIGRATIONS,
  planPlace,
  resultPlace,
  taskPlace,
} from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 11);
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const [ROOT, DONE, QUEUED, ATTEMPT, WRITTEN, PLAN] = [1, 2, 3, 4, 5, 6].map(
  id,
) as [string, string, string, string, string, string];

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

/** A mission with a completed part and one in the queue. */
function makeOld(): void {
  const storage = openDatabase(folder, keys, OLD);
  const { database, cipher } = storage;
  createOldRoster(storage);
  const task = (one: string, state: string, position: number | null) => {
    const isPart = position !== null;
    database
      .prepare(
        `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
           description, language, priority, status, queued_at, coordinate,
           parent_id, mission_id, depth, plan_id, plan_position, version,
           created_at, updated_at, ended_at)
         VALUES (?, ?, 'agent-01', ?, ?, 'pt-BR', 'high', ?, 1, ?, ?, ?, ?, ?,
           ?, 3, 1, 2, ?)`,
      )
      .run(
        one,
        isPart ? 'agent-01' : 'ceo',
        cipher.seal(taskPlace(one, 'title'), `Synthetic ${state}`),
        cipher.seal(taskPlace(one, 'description'), 'ação'),
        state,
        Number(!isPart),
        isPart ? ROOT : null,
        isPart ? ROOT : null,
        Number(isPart),
        isPart ? PLAN : null,
        position,
        state === 'completed' ? 2 : null,
      );
  };
  const attempt = (one: string, of: string) =>
    database
      .prepare(
        `INSERT INTO task_executions VALUES (?, ?, 'agent-01', 1, 'completed',
           1, 1, 2, NULL, ?, 'test:1', 0)`,
      )
      .run(one, of, cipher.seal(resultPlace(one), 'Synthetic result'));
  task(ROOT, 'waiting_dependency', null);
  attempt(ATTEMPT, ROOT);
  const parts = [0, 1].map((position) => ({
    position,
    assigneeId: 'agent-01',
    title: 'Synthetic',
    description: 'ação',
  }));
  database
    .prepare(
      `INSERT INTO task_plans VALUES (?, ?, ?, 'accepted', 'review', ?, 'ceo',
         2, 1)`,
    )
    .run(
      PLAN,
      ROOT,
      ATTEMPT,
      cipher.seal(planPlace(PLAN), JSON.stringify({ parts, questions: [] })),
    );
  task(DONE, 'completed', 0);
  attempt(WRITTEN, DONE);
  task(QUEUED, 'queued', 1);
  database.close();
}

function open(migrations = MIGRATIONS) {
  const storage = openDatabase(folder, keys, migrations);
  const problems: string[] = [];
  const store = createTaskStore(storage, {
    now: () => 1_000,
    onProblem: (problem) => problems.push(problem),
  });
  return { ...storage, store, problems, close: () => storage.database.close() };
}

function expectAll({ store, database, problems }: ReturnType<typeof open>) {
  const details = store.details(ROOT);
  expect(details).toMatchObject({
    task: { state: 'waiting_dependency', plan: 'accepted' },
    plan: { id: PLAN, state: 'accepted' },
    parts: [
      { id: DONE, state: 'completed' },
      { id: QUEUED, state: 'queued' },
    ],
  });
  // Old parts need nothing.
  for (const { part } of details?.parts ?? []) {
    expect(part).not.toHaveProperty('needs');
  }
  expect(store.details(DONE)?.executions[0]?.result).toBe('Synthetic result');
  expect(store.next(new Set())?.id).toBe(QUEUED);
  expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  expect(problems).toEqual([]);
}

describe('the upgrade that adds dependencies', () => {
  it('keeps a mission that is under way, which then goes on', () => {
    makeOld();
    const after = open();
    expectAll(after);
    const attempt = after.store.begin(QUEUED, true);
    after.store.finish(attempt!, 'completed', { result: 'Done' });
    // Its final report comes next.
    expect(after.store.find(ROOT)).toMatchObject({ state: 'queued' });
    after.close();
  });

  it('changes nothing if it fails, and works the next time', () => {
    makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => open([...MIGRATIONS, broken])).toThrow('power failure');
    const { database } = openDatabase(folder, keys, OLD);
    expect(
      database
        .prepare(
          `SELECT count(*) AS count FROM sqlite_schema WHERE name IN
             ('task_dependencies', 'execution_memories', 'agent_messages')`,
        )
        .get(),
    ).toEqual({ count: 0 });
    database.close();
    const after = open();
    expectAll(after);
    after.close();
  });

  it('makes an encrypted copy, which can go back and be upgraded again', () => {
    makeOld();
    const first = open();
    first.store.cancel(ROOT);
    first.close();
    expect(listCopies(folder)).toContain('office-version-11.db');
    restoreCopy(folder, 'office-version-11.db', first.cipher);
    const after = open();
    expectAll(after);
    after.close();
  });

  it('is also made for a backup of version 11, where all waits', async () => {
    makeOld();
    const storage = openDatabase(folder, keys, OLD);
    const root = join(base, 'backups');
    const { name, manifest } = await createBackup({
      base,
      storage,
      root,
      kind: 'manual',
      now: Date.UTC(2030, 0, 1),
    });
    storage.database.close();
    expect(manifest.schema).toBe(11);
    const path = join(root, name);
    replaceData(base, await prepareRestore({ base, path, store: keys }), {
      keepAside: false,
    });
    const after = open();
    expect(after.store.find(ROOT)?.state).toBe('waiting_input');
    expect(after.store.find(QUEUED)?.state).toBe('waiting_input');
    expect(after.store.find(DONE)?.state).toBe('completed');
    after.close();
  });
});

describe('dependencies and messages in the database', () => {
  it('refuse what makes no sense, whatever the code does', () => {
    makeOld();
    const { database, cipher, close } = open();
    const refused = (sql: string) => {
      expect(() => database.exec(sql), sql).toThrow(/constraint failed/);
    };
    const need = (one: string, other: string) =>
      `INSERT INTO task_dependencies VALUES ('${one}', '${other}')`;
    refused(need(DONE, DONE));
    refused(need(DONE, id(99)));
    database.exec(need(QUEUED, DONE));
    refused(need(QUEUED, DONE));
    const message = (number: number, from: string, to: string, more = {}) => {
      const { kind, content } = {
        kind: 'result',
        content: `x'${cipher.seal(messagePlace(id(number)), 'x').toString('hex')}'`,
        ...more,
      };
      return `INSERT INTO agent_messages VALUES ('${id(number)}', '${from}',
        '${to}', '${kind}', ${content}, 0, 1)`;
    };
    refused(message(20, WRITTEN, WRITTEN));
    refused(message(20, WRITTEN, id(99)));
    refused(message(20, WRITTEN, ATTEMPT, { kind: 'order' }));
    refused(message(20, WRITTEN, ATTEMPT, { content: "x'00'" }));
    database.exec(message(20, WRITTEN, ATTEMPT));
    refused(message(21, WRITTEN, ATTEMPT));
    close();
  });
});
