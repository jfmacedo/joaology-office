// The upgrade to version 11, with everything that version 10 can hold.
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createOldRoster } from '../testPermissions.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { openTestStorage } from '../testing.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import { MIGRATIONS, resultPlace, taskPlace } from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 10);
/** The code of today needs the later ones too. */
const NEW = MIGRATIONS;
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const STATES = [
  'draft',
  'queued',
  'running',
  'waiting_input',
  'completed',
  'failed',
  'cancelled',
] as const;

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

/** One task in every state, as version 10 has saved them. */
function makeOld(): void {
  const storage = openDatabase(folder, keys, OLD);
  const { database, cipher } = storage;
  createOldRoster(storage);
  STATES.forEach((state, index) => {
    const task = id(index + 1);
    database
      .prepare(
        `INSERT INTO tasks VALUES (?, 'ceo', 'agent-02', ?, ?, 'pt-BR', 'high',
           ?, NULL, 99, 5, 7, 3, 4, ?)`,
      )
      .run(
        task,
        cipher.seal(taskPlace(task, 'title'), `Synthetic ${state}`),
        cipher.seal(taskPlace(task, 'description'), 'Synthetic ação'),
        state,
        ['completed', 'failed', 'cancelled'].includes(state) ? 4 : null,
      );
  });
  const attempt = database.prepare(
    `INSERT INTO task_executions VALUES (?, ?, 'agent-02', 1, ?, 1, 3, ?, NULL,
       ?, 'test:1', 0)`,
  );
  attempt.run(id(20), id(3), 'running', null, null);
  const result = cipher.seal(resultPlace(id(21)), 'Synthetic result');
  attempt.run(id(21), id(5), 'completed', 4, result);
  database.close();
}

function open(migrations = NEW) {
  const storage = openDatabase(folder, keys, migrations);
  const problems: string[] = [];
  const store = createTaskStore(storage, {
    now: () => 1_000,
    onProblem: (problem) => problems.push(problem),
  });
  return { ...storage, store, problems, close: () => storage.database.close() };
}

function expectAll({ store, problems }: ReturnType<typeof open>): void {
  STATES.forEach((state, index) => {
    expect(store.find(id(index + 1))).toEqual({
      id: id(index + 1),
      title: `Synthetic ${state}`,
      description: 'Synthetic ação',
      assigneeId: 'agent-02',
      priority: 'high',
      dueAt: 99,
      state,
      version: 7,
      createdAt: 3,
      updatedAt: 4,
    });
  });
  expect(store.details(id(5))?.executions[0]?.result).toBe('Synthetic result');
  expect(store.list()).toHaveLength(STATES.length);
  expect(problems).toEqual([]);
}

describe('the upgrade that adds plans', () => {
  it('keeps every task as it was, with nothing readable', () => {
    makeOld();
    const after = open();
    expect(after.database.prepare('PRAGMA user_version').get()).toEqual({
      user_version: MIGRATIONS.length,
    });
    expect(after.database.prepare('PRAGMA integrity_check').get()).toEqual({
      integrity_check: 'ok',
    });
    expect(after.database.prepare('PRAGMA foreign_key_check').all()).toEqual(
      [],
    );
    expectAll(after);
    // The one that ran waits for the CEO, as always.
    expect(after.store.recover(false)).toMatchObject([
      {
        event: 'task-interrupted',
        task: { id: id(3), state: 'waiting_input' },
      },
    ]);
    after.close();
    open().close();
    for (const file of readdirSync(folder)) {
      expect(readFileSync(join(folder, file)).includes('Synthetic'), file).toBe(
        false,
      );
    }
  });

  it('changes nothing if it fails, and works the next time', () => {
    makeOld();
    expect(() =>
      open([
        ...NEW,
        () => {
          throw new Error('power failure');
        },
      ]),
    ).toThrow('power failure');
    const { database } = openDatabase(folder, keys, OLD);
    expect(
      database
        .prepare(
          "SELECT count(*) AS count FROM sqlite_schema WHERE name = 'task_plans'",
        )
        .get(),
    ).toEqual({ count: 0 });
    expect(database.prepare('SELECT * FROM tasks').columns()).toHaveLength(15);
    database.close();
    const after = open();
    expectAll(after);
    after.close();
  });

  it('makes an encrypted copy, which can go back and be upgraded again', () => {
    makeOld();
    const first = open();
    first.store.cancel(id(1));
    first.close();
    expect(listCopies(folder)).toContain('office-version-10.db');
    restoreCopy(folder, 'office-version-10.db', first.cipher);
    const after = open();
    expectAll(after);
    after.close();
  });

  it('is also made for a backup of version 10', async () => {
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
    expect(manifest.schema).toBe(10);
    open().close();
    const path = join(root, name);
    replaceData(base, await prepareRestore({ base, path, store: keys }), {
      keepAside: false,
    });
    const after = open();
    // Whatever would go on waits for the CEO after a restore.
    expect(after.store.find(id(2))).toMatchObject({ state: 'waiting_input' });
    expect(after.store.find(id(3))).toMatchObject({ state: 'waiting_input' });
    expect(after.store.find(id(5))).toMatchObject({ state: 'completed' });
    after.close();
  });
});

describe('plans in the database', () => {
  it('refuse what makes no sense, whatever the code does', () => {
    const storage = openTestStorage();
    createRoster(storage);
    const { database, cipher } = storage;
    const store = createTaskStore(storage, {
      now: () => 1,
      onProblem: () => {},
    });
    const add = (number: number) =>
      store.add({
        id: id(number),
        title: 'Synthetic',
        description: '',
        assigneeId: 'agent-01',
        priority: 'low',
        dueAt: null,
        language: 'en-GB',
        start: true,
        coordinate: true,
      });
    add(1);
    const attempt = store.begin(id(1), true)!;
    store.finishPlan(
      attempt,
      {
        questions: [],
        parts: [0, 1].map((position) => ({
          position,
          assigneeId: 'agent-02',
          title: `Part ${position}`,
          description: 'x',
        })),
      },
      'review',
      { result: 'x' },
    );
    const planId = store.details(id(1))!.plan!.id;
    store.acceptPlan(id(1), { planId, parts: [0, 1] }, () => true);
    const refused = (sql: string) => {
      expect(() => database.exec(sql), sql).toThrow(/constraint failed/);
    };
    // A second task of the same part, and a second accepted plan.
    refused('UPDATE tasks SET plan_position = 0 WHERE plan_position = 1');
    refused('UPDATE tasks SET parent_id = NULL WHERE plan_position = 1');
    refused('UPDATE tasks SET parent_id = id WHERE plan_position = 1');
    refused('UPDATE tasks SET depth = 11 WHERE plan_position = 1');
    refused('UPDATE tasks SET plan_position = NULL WHERE plan_position = 1');
    refused("UPDATE task_plans SET status = 'proposed'");
    refused("UPDATE task_plans SET autonomy = 'none'");
    refused('UPDATE task_plans SET decided_by = NULL');
    const [part] = store.details(id(1))!.parts!;
    const other = store.begin(part!.id, true)!;
    const sealed = cipher.seal(['x'], 'Synthetic').toString('hex');
    refused(
      `INSERT INTO task_plans VALUES ('${id(9)}', '${id(1)}',
         '${other.executionId}', 'accepted', 'review', x'${sealed}', 'ceo', 1, 1)`,
    );
    database.close();
  });
});
