import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createOldRoster } from '../testPermissions.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createConversationStore } from '../conversations/conversationStore.ts';
import { openTestStorage } from '../testing.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import {
  conversationPlace,
  memoryPlace,
  MIGRATIONS,
  oldTurnPlace,
  partPlace,
} from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 9);
const ONE = '00000000-0000-4000-8000-000000000001';
const TWO = '00000000-0000-4000-8000-000000000002';
const MEMORY = '00000000-0000-4000-8000-000000000003';
const FILE = '00000000-0000-4000-8000-000000000004';
const CALL = '00000000-0000-4000-8000-000000000005';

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

const rows = (database: DatabaseSync, sql: string) =>
  database
    .prepare(sql)
    .all()
    .map((row) => Object.values(row));
const count = (database: DatabaseSync, table: string) =>
  rows(database, `SELECT count(*) FROM ${table}`)[0]![0];

interface OldTurn {
  id: number;
  conversationId: string;
  question: string;
  answer: string;
  state: string;
}
const TURNS: readonly OldTurn[] = [
  {
    id: 10,
    conversationId: ONE,
    question: 'Synthetic: ação? 🌱',
    answer: 'Synthetic: sim, à vontade.\n\n- um',
    state: 'complete',
  },
  {
    id: 11,
    conversationId: TWO,
    question: 'Synthetic for Will',
    answer: 'Synthetic half',
    state: 'cancelled',
  },
  {
    id: 12,
    conversationId: ONE,
    question: 'Synthetic without answer',
    answer: '',
    state: 'unavailable',
  },
  {
    id: 13,
    conversationId: ONE,
    question: 'Synthetic last',
    answer: 'Synthetic part',
    state: 'running',
  },
];

/** Conversations as version 9 has saved them, one of them in the middle. */
function makeOld(): void {
  const storage = openDatabase(folder, keys, OLD);
  const { database, cipher } = storage;
  createOldRoster(storage);
  const add = database.prepare(
    `INSERT INTO conversations VALUES (?, 'ceo', ?, ?, ?, 10, NULL, 2, 5, 13)`,
  );
  for (const [id, agent] of [
    [ONE, 'agent-01'],
    [TWO, 'agent-02'],
  ] as const) {
    add.run(
      id,
      agent,
      cipher.seal(conversationPlace(id, 'title'), 'Synthetic title'),
      cipher.seal(conversationPlace(id, 'context'), 'Synthetic project'),
    );
  }
  database
    .prepare(
      `INSERT INTO memories (id, created_by, everyone, kind, content, origin,
         edited, version, created_at, updated_at)
       VALUES (?, 'ceo', 1, 'fact', ?, 'ceo', 0, 3, 1, 1)`,
    )
    .run(MEMORY, cipher.seal(memoryPlace(MEMORY), 'Synthetic memory'));
  const turn = database.prepare(
    `INSERT INTO conversation_turns VALUES (?, ?, ?, ?, 'pt', ?, ?, ?, ?, ?, ?,
       ?, ?)`,
  );
  for (const { id, conversationId, question, answer, state } of TURNS) {
    const seal = (column: 'question' | 'sent' | 'answer', text: string) =>
      cipher.seal(oldTurnPlace(conversationId, id, column), text);
    const done = state === 'complete';
    turn.run(
      id,
      conversationId,
      seal('question', question),
      seal('sent', `${question} (reminder)`),
      seal('answer', answer),
      state,
      id === 10 ? 1 : 0,
      done ? 'local' : null,
      done ? 'qwen' : null,
      done ? 0 : null,
      id * 100,
      state === 'running' ? null : id * 100 + 50,
    );
  }
  database.prepare('INSERT INTO turn_memories VALUES (10, ?, 3)').run(MEMORY);
  database.close();
}

function open(migrations = MIGRATIONS) {
  const storage = openDatabase(folder, keys, migrations);
  const problems: string[] = [];
  const store = createConversationStore(storage, {
    onProblem: (problem) => problems.push(problem),
  });
  return { ...storage, store, problems, close: () => storage.database.close() };
}

/** What each conversation has to hold after the upgrade. */
function expectAll({ store, problems }: ReturnType<typeof open>): void {
  for (const id of [ONE, TWO]) {
    expect(store.find(id)).toMatchObject({
      title: 'Synthetic title',
      context: 'Synthetic project',
      readFrom: 10,
      version: 2,
    });
    expect(store.turns(id, 10)).toMatchObject(
      TURNS.filter(({ conversationId }) => conversationId === id).map(
        ({ id: turnId, question, answer, state }) => ({
          id: turnId,
          question,
          sent: `${question} (reminder)`,
          answer,
          state: state === 'running' ? 'waiting' : state,
          usual: 'pt',
          createdAt: turnId * 100,
        }),
      ),
    );
  }
  expect(store.turns(ONE, 10)[0]).toMatchObject({
    memories: 1,
    model: 'qwen',
    simulated: false,
    given: [{ id: MEMORY, version: 3 }],
  });
  expect(problems).toEqual([]);
}

describe('the upgrade that separates the messages', () => {
  it('keeps every conversation, word and memory', () => {
    makeOld();
    const after = open();
    expectAll(after);
    expect(
      rows(
        after.database,
        'SELECT turn_id, position, role, agent_id, created_at FROM messages ORDER BY id',
      ),
    ).toEqual([
      [10, 0, 'user', null, 1000],
      [10, 1, 'assistant', 'agent-01', 1050],
      [11, 0, 'user', null, 1100],
      [11, 1, 'assistant', 'agent-02', 1150],
      [12, 0, 'user', null, 1200],
      [13, 0, 'user', null, 1300],
      [13, 1, 'assistant', 'agent-01', 1300],
    ]);
    expect(
      rows(
        after.database,
        'SELECT id, agent_id, provider, model FROM conversation_turns',
      ),
    ).toEqual([
      [10, 'agent-01', 'local', 'qwen'],
      [11, 'agent-02', null, null],
      [12, 'agent-01', null, null],
      [13, 'agent-01', null, null],
    ]);
    // What was being written is found as before, and new ones can follow.
    expect(after.store.recover(2000)).toBe(1);
    expect(after.store.turns(ONE, 1)[0]).toMatchObject({
      answer: 'Synthetic part',
      state: 'interrupted',
    });
    after.store.addTurn(
      ONE,
      {
        id: 14,
        question: 'New',
        sent: 'New',
        answer: '',
        usual: 'en',
        given: [],
        state: 'waiting',
        createdAt: 3000,
      },
      { readFrom: 10 },
    );
    after.store.end(ONE, 14, { answer: 'Yes', state: 'complete' }, 3001);
    after.close();
    const again = open();
    expect(again.store.turns(ONE, 1)[0]).toMatchObject({ answer: 'Yes' });
    // Deleting takes everything along, and only of that one.
    again.store.remove(ONE);
    for (const [table, left] of [
      ['conversation_turns', 1],
      ['messages', 2],
      ['message_parts', 2],
      ['turn_memories', 0],
      ['memories', 1],
    ] as const) {
      expect(count(again.database, table), table).toBe(left);
    }
    again.close();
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
        ...MIGRATIONS,
        () => {
          throw new Error('power failure');
        },
      ]),
    ).toThrow('power failure');
    const { database, cipher } = openDatabase(folder, keys, OLD);
    const found = database
      .prepare('SELECT answer FROM conversation_turns WHERE id = 10')
      .get();
    expect(cipher.open(oldTurnPlace(ONE, 10, 'answer'), found?.answer)).toBe(
      TURNS[0]!.answer,
    );
    expect(count(database, 'turn_memories')).toBe(1);
    expect(
      rows(
        database,
        "SELECT name FROM sqlite_schema WHERE name LIKE '%message%'",
      ),
    ).toEqual([]);
    database.close();
    const after = open();
    expectAll(after);
    after.close();
  });

  it('makes an encrypted copy, which can go back and be upgraded again', () => {
    makeOld();
    const first = open();
    first.store.removeAll();
    first.close();
    expect(listCopies(folder)).toContain('office-version-9.db');
    restoreCopy(folder, 'office-version-9.db', first.cipher);
    const after = open();
    expectAll(after);
    after.close();
  });

  it('is also made for a backup of version 9', async () => {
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
    expect(manifest.schema).toBe(9);
    const later = open();
    later.store.removeAll();
    later.close();
    const path = join(root, name);
    replaceData(base, await prepareRestore({ base, path, store: keys }), {
      keepAside: false,
    });
    const after = open();
    expectAll(after);
    after.close();
  });

  it('keeps what was damaged before, and still starts', () => {
    makeOld();
    const before = openDatabase(folder, keys, OLD);
    // The answer of another place, as if somebody had moved it.
    before.database.exec(
      `UPDATE conversation_turns SET answer =
         (SELECT answer FROM conversation_turns WHERE id = 11) WHERE id = 10`,
    );
    const moved = before.database
      .prepare('SELECT answer FROM conversation_turns WHERE id = 10')
      .get()?.answer;
    before.database.close();
    const after = open();
    expect(after.store.turns(ONE, 10).map(({ id }) => id)).toEqual([12, 13]);
    expect(after.store.turns(TWO, 10)).toHaveLength(1);
    expect(after.problems).toHaveLength(1);
    expect(
      after.database
        .prepare(
          `SELECT content FROM message_parts JOIN messages ON id = message_id
           WHERE turn_id = 10 AND role = 'assistant'`,
        )
        .get()?.content,
    ).toEqual(moved);
    after.close();
  });
});

/** One conversation with one finished turn, in memory. */
function prepared() {
  const storage: Storage = openTestStorage();
  createRoster(storage);
  const problems: string[] = [];
  const store = createConversationStore(storage, {
    onProblem: (problem) => problems.push(problem),
  });
  store.add({ id: ONE, agentId: 'agent-01' }, 1);
  store.addTurn(
    ONE,
    {
      id: 1,
      question: 'First',
      sent: 'First+',
      answer: '',
      usual: 'en',
      given: [],
      state: 'waiting',
      createdAt: 1,
    },
    { readFrom: 0 },
  );
  store.end(ONE, 1, { answer: 'Second', state: 'complete' }, 2);
  const { database, cipher } = storage;
  /** Adds what no code writes yet. */
  const message = (
    id: number,
    position: number,
    role: 'user' | 'assistant' | 'tool',
    agentId: string | null,
  ) =>
    database
      .prepare('INSERT INTO messages VALUES (?, ?, 1, ?, ?, ?, 3)')
      .run(id, ONE, position, role, agentId);
  const part = (
    id: number,
    position: number,
    role: 'user' | 'assistant' | 'tool',
    kind: string,
    text: string | null,
    more: { file?: string; call?: string } = {},
  ) =>
    database
      .prepare(
        'INSERT INTO message_parts VALUES (?, ?, ?, ?, NULL, ?, ?, NULL, NULL)',
      )
      .run(
        id,
        position,
        kind,
        text === null
          ? null
          : cipher.seal(
              partPlace(
                { conversationId: ONE, turnId: 1, id, role },
                position,
                kind,
                'content',
              ),
              text,
            ),
        more.file ?? null,
        more.call ?? null,
      );
  return { database, cipher, store, problems, message, part };
}

describe('messages', () => {
  it('can be many in one turn, with tools, files and other employees', () => {
    const { database, cipher, store, problems, message, part } = prepared();
    const seal = (column: 'path' | 'checksum') =>
      cipher.seal(['files', FILE, column], 'synthetic.png');
    database
      .prepare(
        `INSERT INTO files VALUES (?, 'ceo', NULL, 'ceo-private', ?,
           'image/png', 5, ?, 'uploaded', NULL, 'stored', 1, 1, 1, NULL, NULL, NULL)`,
      )
      .run(FILE, seal('path'), seal('checksum'));
    message(3, 2, 'assistant', 'agent-01');
    part(3, 0, 'assistant', 'tool_call', '{}', { call: CALL });
    message(4, 3, 'tool', 'agent-01');
    part(4, 0, 'tool', 'tool_result', '{}', { call: CALL });
    message(5, 4, 'assistant', 'agent-02');
    part(5, 0, 'assistant', 'image', null, { file: FILE });
    part(5, 1, 'assistant', 'text', 'Third');
    message(6, 5, 'user', null);
    part(6, 0, 'user', 'text', 'Fourth');
    expect(store.turns(ONE, 5)).toMatchObject([
      {
        question: 'First\n\nFourth',
        sent: 'First+\n\nFourth',
        answer: 'Second\n\nThird',
      },
    ]);
    expect(problems).toEqual([]);
    // The file can be deleted, and the message stays.
    database.prepare('DELETE FROM files WHERE id = ?').run(FILE);
    expect(
      rows(database, "SELECT file_id FROM message_parts WHERE kind = 'image'"),
    ).toEqual([[null]]);
    store.remove(ONE);
    expect(count(database, 'message_parts')).toBe(0);
  });

  it('refuse what makes no sense', () => {
    const { database, message, part } = prepared();
    const refused = (work: () => unknown) => {
      expect(work).toThrow(/constraint failed/);
    };
    refused(() => message(3, 1, 'assistant', 'agent-01'));
    refused(() => message(3, 2, 'assistant', null));
    refused(() => message(3, 2, 'user', 'agent-01'));
    refused(() => message(3, 2, 'assistant', 'nobody'));
    refused(() =>
      database.exec(
        `INSERT INTO messages VALUES (3, '${TWO}', 1, 2, 'user', NULL, 3)`,
      ),
    );
    message(3, 2, 'assistant', 'agent-01');
    refused(() => part(3, 0, 'assistant', 'text', null));
    refused(() => part(3, 0, 'assistant', 'video', 'x'));
    refused(() => part(3, 0, 'assistant', 'tool_call', '{}'));
    refused(() => part(3, 0, 'assistant', 'text', 'x', { call: CALL }));
    refused(() => part(3, 0, 'assistant', 'image', null, { file: FILE }));
  });

  it('are left out if somebody swaps who said what', () => {
    const { database, store, problems } = prepared();
    database.exec(`
      UPDATE messages SET role = 'user', agent_id = NULL WHERE position = 1`);
    expect(store.turns(ONE, 5)).toEqual([]);
    expect(problems).toHaveLength(1);
  });
});
