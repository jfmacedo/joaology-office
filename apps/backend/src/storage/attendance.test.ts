// The upgrade to version 15, with meetings of version 14. Synthetic data only.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createOldRoster } from '../testPermissions.ts';
import { createMeetingStore } from '../meetings/meetingStore.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import { meetingPlace, meetingTextPlace, MIGRATIONS } from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 14);
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const [DONE, HELD] = [id(1), id(2)];
const MEMORY = id(50);
const options = {
  now: () => 1_000,
  onProblem: (problem: string) => {
    throw new Error(problem);
  },
};
const LIMITS = { mostRemarks: 10, mostAnswers: 6, mostRunning: 1 };

let folder: string;
let keys: ReturnType<typeof createKeyMemory>;
beforeEach(() => {
  folder = join(mkdtempSync(join(tmpdir(), 'office-test-')), 'database');
  mkdirSync(folder);
  keys = createKeyMemory();
});
afterEach(() => {
  rmSync(join(folder, '..'), { recursive: true });
});

const TABLES = [
  'meetings',
  'meeting_participants',
  'meeting_executions',
  'meeting_memories',
  'meeting_tasks',
];
const rowsOf = ({ database }: Storage) =>
  TABLES.map((table) =>
    database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all(),
  );

/** One with minutes and one that waits, as version 14 has written them. */
function makeOld() {
  const storage = openDatabase(folder, keys, OLD);
  const { database, cipher } = storage;
  createOldRoster(storage);
  const meeting = database.prepare(
    `INSERT INTO meetings (id, created_by, title, purpose, agenda, language,
       status, problem, turns, closing, version, created_at, updated_at,
       started_at, ended_at)
     VALUES (?, 'ceo', ?, ?, ?, 'pt-BR', ?, ?, 2, ?, 5, 1, 1, 1, ?)`,
  );
  const participant = database.prepare(
    'INSERT INTO meeting_participants VALUES (?, ?, ?)',
  );
  const execution = database.prepare(
    `INSERT INTO meeting_executions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1,
       2)`,
  );
  const add = (one: string, state: string, problem: string | null) => {
    const seal = (column: 'title' | 'purpose' | 'agenda', text: string) =>
      cipher.seal(meetingPlace(one, column), text);
    meeting.run(
      one,
      seal('title', `Reunião ${one}`),
      seal('purpose', ''),
      seal('agenda', '["ação"]'),
      state,
      problem,
      Number(state === 'completed'),
      state === 'completed' ? 2 : null,
    );
    participant.run(one, 'agent-02', 0);
    participant.run(one, 'agent-01', 1);
  };
  const say = (
    execId: string,
    meetingId: string,
    kind: string,
    number: number,
    agentId: string,
    text: string | null,
  ) =>
    execution.run(
      execId,
      meetingId,
      kind,
      number,
      agentId,
      text === null ? 'failed' : 'completed',
      text === null ? 'timeout' : null,
      text === null
        ? null
        : cipher.seal(
            meetingTextPlace({ id: execId, meetingId, kind, agentId, number }),
            text,
          ),
      text === null ? null : 0,
      text === null ? null : 'test:1',
      text === null ? null : 1,
    );
  add(DONE, 'completed', null);
  say(id(10), DONE, 'contribution', 1, 'agent-02', null);
  say(id(11), DONE, 'contribution', 1, 'agent-02', 'Primeira');
  say(id(12), DONE, 'contribution', 2, 'agent-01', 'Segunda');
  const minutes = {
    summary: 'Resumo',
    decisions: [{ text: 'Sim', from: [1, 2] }],
    questions: [],
    actions: [],
  };
  say(id(13), DONE, 'minutes', 0, 'agent-02', JSON.stringify(minutes));
  database
    .prepare('INSERT INTO meeting_memories VALUES (?, ?, 3)')
    .run(id(11), MEMORY);
  add(HELD, 'waiting', 'interrupted');
  say(id(20), HELD, 'contribution', 1, 'agent-02', 'Só uma');
  const rows = rowsOf(storage);
  database.close();
  return rows;
}

describe('the upgrade that lets the CEO take part', () => {
  it('keeps every text, number, minute and memory link', () => {
    const before = makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    const after = rowsOf(storage);
    before.forEach((rows, table) => {
      expect(after[table]).toHaveLength(rows.length);
      rows.forEach((row, index) => {
        // Byte for byte, also what is encrypted.
        expect(after[table]![index]).toMatchObject(row);
      });
    });
    const store = createMeetingStore(storage, options);
    const done = store.details(DONE)!;
    expect(
      done.contributions.map(({ number, text }) => [number, text]),
    ).toEqual([
      [1, 'Primeira'],
      [2, 'Segunda'],
    ]);
    expect(done.minutes).toMatchObject({ decisions: [{ from: [1, 2] }] });
    expect(done).toMatchObject({
      remarks: [],
      meeting: { ceoMode: 'observe', answers: 0, asked: [] },
    });
    expect(store.usedMemories(DONE)).toEqual([MEMORY]);
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    // Goes on where it had stopped.
    const held = store.find(HELD)!;
    expect(store.start(HELD, held.version, 2, 1)).toMatchObject({ spoken: 1 });
    // The links belong to the new table.
    database.prepare('DELETE FROM meeting_executions WHERE id = ?').run(id(11));
    expect(store.usedMemories(DONE)).toEqual([]);
    database.close();
  });

  it('changes nothing if it fails, and works the next time', () => {
    const before = makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => openDatabase(folder, keys, [...MIGRATIONS, broken])).toThrow(
      'power failure',
    );
    const old = openDatabase(folder, keys, OLD);
    expect(rowsOf(old)).toEqual(before);
    old.database.close();
    openDatabase(folder, keys).database.close();
  });

  it('makes an encrypted copy first, which brings back version 14', () => {
    const before = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    const name = 'office-version-14.db';
    expect(listCopies(folder)).toContain(name);
    const bytes = readFileSync(join(folder, `${name}.encrypted`));
    expect(bytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    restoreCopy(folder, name, cipher);
    const old = openDatabase(folder, keys, OLD);
    expect(rowsOf(old)).toEqual(before);
    old.database.close();
  });
});

describe('remarks in the database', () => {
  it('are encrypted, and bound to whom they were for', () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    const store = createMeetingStore(storage, options);
    store.attend(HELD, 'attend');
    const text = 'Pergunta sintética';
    store.remark(
      HELD,
      { id: id(30), to: 'agent-01', text, answer: true },
      LIMITS,
    );
    expect(store.remarks(HELD)).toMatchObject([{ number: 2, text }]);
    database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const bytes = readFileSync(join(folder, 'office.db'));
    expect(bytes.includes(Buffer.from(text))).toBe(false);
    database.exec(`UPDATE meeting_remarks SET to_agent_id = 'agent-02'`);
    expect(() => store.remarks(HELD)).toThrow();
    database.close();
  });

  it('refuse a number that is taken, and a second answer', () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    const store = createMeetingStore(storage, options);
    store.attend(HELD, 'attend');
    store.remark(
      HELD,
      { id: id(30), to: null, text: 'x', answer: true },
      LIMITS,
    );
    const refused = (sql: string) => {
      expect(() => database.exec(sql), sql).toThrow(/constraint failed/);
    };
    const remark = (entry: number) =>
      `INSERT INTO meeting_remarks SELECT '${id(31)}', meeting_id,
         ${String(entry)}, NULL, content, 1 FROM meeting_remarks`;
    refused(remark(1));
    refused(remark(2));
    refused(
      `UPDATE meeting_executions SET entry = 2 WHERE meeting_id = '${HELD}'`,
    );
    refused(
      `INSERT INTO meeting_answers
       VALUES ('${HELD}', 9, '${id(30)}', 'agent-02', 'open', 1)`,
    );
    database.close();
  });
});
