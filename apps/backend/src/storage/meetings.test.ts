// The upgrade from version 12, with data of version 12. Synthetic data only.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createOldRoster } from '../testPermissions.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createMeetingStore } from '../meetings/meetingStore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import { MIGRATIONS, taskPlace } from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 12);
const NEW = MIGRATIONS;
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const TASK = id(1);
const MEETING = id(10);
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

function makeOld(): void {
  const storage = openDatabase(folder, keys, OLD);
  const { database, cipher } = storage;
  createOldRoster(storage);
  database
    .prepare(
      `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
         description, language, priority, status, coordinate, depth, version,
         created_at, updated_at)
       VALUES (?, 'ceo', 'agent-01', ?, ?, 'pt-BR', 'high', 'draft', 0, 0, 1,
         1, 1)`,
    )
    .run(
      TASK,
      cipher.seal(taskPlace(TASK, 'title'), 'Synthetic task'),
      cipher.seal(taskPlace(TASK, 'description'), 'ação'),
    );
  const request = database.prepare(
    `INSERT INTO ai_requests VALUES (?, 'agent-01', ?, ?, 5, ?, ?, ?)`,
  );
  request.run(id(2), 'task', 'completed', 9, 12, 0);
  request.run(id(3), 'memory', 'interrupted', null, null, null);
  database.close();
}

const requestsIn = ({ database }: Storage) =>
  database.prepare('SELECT * FROM ai_requests ORDER BY id').all();

function expectAll(storage: Storage) {
  expect(createTaskStore(storage, options).find(TASK)).toMatchObject({
    title: 'Synthetic task',
    description: 'ação',
    state: 'draft',
  });
  expect(requestsIn(storage)).toMatchObject([
    { purpose: 'task', ended_at: 9, characters: 12, simulated: 0 },
    { purpose: 'memory', status: 'interrupted', ended_at: null },
  ]);
  expect(storage.database.prepare('PRAGMA foreign_key_check').all()).toEqual(
    [],
  );
}

const WORDS = 'Reunião sintética';
/** A meeting in which one participant has spoken and the next one speaks. */
function addMeeting(storage: Storage) {
  const store = createMeetingStore(storage, options);
  store.add(
    {
      id: MEETING,
      title: WORDS,
      purpose: '',
      agenda: [WORDS],
      participants: ['agent-02', 'agent-01'],
      taskId: TASK,
      language: 'pt-BR',
    },
    5,
  );
  store.start(MEETING, 1, 4, 1);
  const step = {
    kind: 'contribution',
    number: 1,
    agentId: 'agent-02',
  } as const;
  const execution = store.begin(MEETING, step, [])!;
  store.speak(execution, {
    text: WORDS,
    shortened: false,
    model: 'test:1',
    simulated: true,
    condensed: false,
  });
  store.begin(MEETING, { ...step, number: 2, agentId: 'agent-01' }, []);
  return store;
}

describe('the upgrade that adds meetings', () => {
  it('keeps every task and every counted request', () => {
    makeOld();
    const after = openDatabase(folder, keys, NEW);
    expectAll(after);
    after.database
      .prepare(
        `INSERT INTO ai_requests (id, agent_id, purpose, status,
           started_at, ended_at, characters, simulated) VALUES (?, 'agent-01', 'meeting', 'running',
           9, NULL, NULL, NULL)`,
      )
      .run(id(4));
    after.database.close();
  });

  it('changes nothing if it fails, and works the next time', () => {
    makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => openDatabase(folder, keys, [...NEW, broken])).toThrow(
      'power failure',
    );
    const { database } = openDatabase(folder, keys, OLD);
    const { count } = database
      .prepare(
        `SELECT count(*) AS count FROM sqlite_schema
         WHERE name LIKE 'meeting%' OR name = 'counted_requests'`,
      )
      .get()!;
    expect(count).toBe(0);
    database.close();
    const after = openDatabase(folder, keys, NEW);
    expectAll(after);
    after.database.close();
  });

  it('makes an encrypted copy, which can go back and be upgraded again', () => {
    makeOld();
    const first = openDatabase(folder, keys, NEW);
    addMeeting(first);
    first.database.close();
    expect(listCopies(folder)).toContain('office-version-12.db');
    restoreCopy(folder, 'office-version-12.db', first.cipher);
    const after = openDatabase(folder, keys, NEW);
    expectAll(after);
    expect(createMeetingStore(after, options).page().meetings).toEqual([]);
    after.database.close();
  });
});

describe('meetings in the database', () => {
  it('are encrypted, and bound to who said them', () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    const store = addMeeting(storage);
    expect(store.contributions(MEETING)[0]?.text).toBe(WORDS);
    database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const bytes = readFileSync(join(folder, 'office.db'));
    expect(bytes.includes(Buffer.from(WORDS))).toBe(false);
    // Somebody swaps the speaker in the file.
    database.exec(
      `UPDATE meeting_executions SET agent_id = 'agent-01' WHERE number = 1`,
    );
    expect(() => store.contributions(MEETING)).toThrow();
    database.close();
  });

  it('refuse what makes no sense, whatever the code does', () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    addMeeting(storage);
    const refused = (sql: string) => {
      expect(() => database.exec(sql), sql).toThrow(/constraint failed/);
    };
    // A second one at once, and a second text with the same number.
    refused(
      `INSERT INTO meeting_executions (id, meeting_id, kind, number, agent_id,
         status, started_at)
       VALUES ('${id(20)}', '${MEETING}', 'minutes', 0, 'agent-01', 'running',
         1)`,
    );
    refused(
      `UPDATE meeting_executions SET number = 1, status = 'completed',
         ended_at = 1, shortened = 0, model = 'x', simulated = 0,
         content = (SELECT content FROM meeting_executions WHERE number = 1)
       WHERE number = 2`,
    );
    refused(`UPDATE meetings SET status = 'completed'`);
    refused(
      `INSERT INTO meeting_participants VALUES ('${MEETING}', 'agent-01', 7)`,
    );
    const task = (position: number) =>
      `INSERT INTO meeting_tasks VALUES ('${MEETING}', ${String(position)},
        '${TASK}', 1)`;
    database.exec(task(0));
    refused(task(0));
    refused(task(1));
    database.close();
  });

  it('wait for the CEO in a restored backup', async () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    addMeeting(storage);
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
    const store = createMeetingStore(after, options);
    expect(store.running()).toEqual([]);
    expect(store.find(MEETING)).toMatchObject({ state: 'waiting', spoken: 1 });
    expect(store.contributions(MEETING)[0]?.text).toBe(WORDS);
    after.database.close();
  });
});
