// The upgrade to version 14, with a mission of version 13. Synthetic data only.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createOldRoster } from '../testPermissions.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import { MIGRATIONS, planPlace, resultPlace, taskPlace } from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 13);
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const ROOT = id(1);
const PARTS = [id(2), id(3)] as const;
const PLAN = id(9);
const options = {
  now: () => 1_000,
  onProblem: (problem: string) => {
    throw new Error(problem);
  },
};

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

/** All parts were completed, and the CEO was asked to read them. */
function makeOld(): void {
  const { database, cipher, ...storage } = openDatabase(folder, keys, OLD);
  createOldRoster({ database, cipher, ...storage });
  const addTask = (one: string, state: string, position: number | null) => {
    const isPart = position !== null;
    database
      .prepare(
        `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
           description, language, priority, status, queued_at, coordinate,
           parent_id, mission_id, depth, plan_id, plan_position, version,
           created_at, updated_at, ended_at)
         VALUES (?, 'ceo', ?, ?, ?, 'pt-BR', 'high', ?, 1, ?, ?, ?, ?, ?, ?, 3,
           1, 2, ?)`,
      )
      .run(
        one,
        isPart ? 'agent-02' : 'agent-01',
        cipher.seal(taskPlace(one, 'title'), `Título ${one.at(-1)}`),
        cipher.seal(taskPlace(one, 'description'), ''),
        state,
        Number(!isPart),
        isPart ? ROOT : null,
        isPart ? ROOT : null,
        Number(isPart),
        isPart ? PLAN : null,
        position,
        isPart ? 2 : null,
      );
  };
  const addAttempt = (
    one: string,
    task: string,
    attempt: number,
    status: string,
    text: string,
  ) =>
    database
      .prepare(
        `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
           repeatable, started_at, ended_at, problem, result, model, simulated)
         VALUES (?, ?, 'agent-01', ?, ?, 1, 1, 2, ?, ?, 'test:1', 1)`,
      )
      .run(
        one,
        task,
        attempt,
        status,
        status === 'failed' ? 'cut_off' : null,
        cipher.seal(resultPlace(one), text),
      );
  addTask(ROOT, 'waiting_input', null);
  addAttempt(id(4), ROOT, 1, 'failed', 'Half a plan');
  addAttempt(id(5), ROOT, 2, 'completed', 'The plan');
  const parts = PARTS.map((_, position) => ({
    position,
    assigneeId: 'agent-02',
    title: `Título ${position + 2}`,
    description: 'x',
  }));
  database
    .prepare(
      `INSERT INTO task_plans VALUES (?, ?, ?, 'accepted', 'review', ?, 'ceo',
         2, 1)`,
    )
    .run(
      PLAN,
      ROOT,
      id(5),
      cipher.seal(planPlace(PLAN), JSON.stringify({ parts, questions: [] })),
    );
  for (const [position, part] of PARTS.entries()) {
    addTask(part, 'completed', position);
    addAttempt(id(6 + position), part, 1, 'completed', `Texto ${position}`);
  }
  database.close();
}

const kindsIn = ({ database }: Storage) =>
  database
    .prepare('SELECT kind FROM task_executions ORDER BY id')
    .all()
    .map(({ kind }) => kind);

function expectAll(storage: Storage) {
  // No plan, finished or not, can be taken for a result.
  expect(kindsIn(storage)).toEqual(['plan', 'plan', 'text', 'text']);
  const store = createTaskStore(storage, options);
  // Nothing starts by itself because of the upgrade.
  expect(store.find(ROOT)?.state).toBe('waiting_input');
  expect(
    store.outcomesOf(ROOT).map(({ finished }) => finished?.result),
  ).toEqual(['Texto 0', 'Texto 1']);
  expect(storage.database.prepare('PRAGMA foreign_key_check').all()).toEqual(
    [],
  );
  return store;
}

describe('the upgrade that adds final reports', () => {
  it('knows plans from results, and a waiting mission can be combined', () => {
    makeOld();
    const after = openDatabase(folder, keys);
    const store = expectAll(after);
    const { version } = store.find(ROOT)!;
    expect(
      store.combine(ROOT, {
        version,
        partial: false,
        without: [],
        cancels: [],
      }),
    ).toMatchObject({
      task: { state: 'queued' },
      partial: false,
    });
    after.database.close();
  });

  it('changes nothing if it fails, and works the next time', () => {
    makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => openDatabase(folder, keys, [...MIGRATIONS, broken])).toThrow(
      'power failure',
    );
    const { database } = openDatabase(folder, keys, OLD);
    expect(
      database
        .prepare(
          "SELECT count(*) AS n FROM sqlite_schema WHERE name LIKE 'task_report%'",
        )
        .get()?.n,
    ).toBe(0);
    database.close();
    const after = openDatabase(folder, keys);
    expectAll(after);
    after.database.close();
  });

  it('makes an encrypted copy, which can go back and be upgraded again', () => {
    makeOld();
    const first = openDatabase(folder, keys);
    first.database.close();
    expect(listCopies(folder)).toContain('office-version-13.db');
    restoreCopy(folder, 'office-version-13.db', first.cipher);
    const after = openDatabase(folder, keys);
    expectAll(after);
    after.database.close();
  });
});

describe('a backup of a report that was being written', () => {
  it('keeps what it is based on, and doesn’t go on by itself', async () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const store = createTaskStore(storage, options);
    const { version } = store.find(ROOT)!;
    store.combine(ROOT, {
      version,
      partial: true,
      without: [PARTS[1]],
      cancels: [],
    });
    const parts = store.outcomesOf(ROOT).map(({ task, finished }, index) => ({
      taskId: task.id,
      agentId: finished!.agentId,
      state: task.state,
      ...(index === 0
        ? { sourceId: finished!.executionId }
        : { problem: 'not_shared' as const }),
    }));
    store.begin(ROOT, true, {
      kind: 'report',
      memories: [],
      files: [],
      messages: [],
      report: { partial: true, parts },
    });
    const root = join(base, 'backups');
    const { name } = await createBackup({
      base,
      storage,
      root,
      kind: 'manual',
      now: Date.UTC(2030, 0, 1),
    });
    storage.database.close();
    const path = join(root, name);
    replaceData(base, await prepareRestore({ base, path, store: keys }), {
      keepAside: false,
    });
    const after = openDatabase(folder, keys);
    const restored = createTaskStore(after, options);
    const task = restored.find(ROOT)!;
    expect(task.state).toBe('waiting_input');
    expect(restored.details(ROOT)?.executions[0]).toMatchObject({
      kind: 'report',
      state: 'interrupted',
      report: {
        partial: true,
        approvedAt: 1_000,
        parts: [
          { title: 'Título 2', used: true },
          { title: 'Título 3', used: false, problem: 'not_shared' },
        ],
      },
    });
    // The approval belonged to the report that was interrupted.
    expect(restored.approvedWithout(ROOT)).toBeUndefined();
    after.database.close();
  });
});
