// The upgrade to version 18. Synthetic data only, in temporary folders.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createConversationStore } from '../conversations/conversationStore.ts';
import { createFiles } from '../files/files.ts';
import { createVault } from '../files/vault.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { createOldRoster } from '../testPermissions.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import {
  conversationPlace,
  filePlace,
  MIGRATIONS,
  partPlace,
  resultPlace,
  taskPlace,
} from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 17);
const UPGRADED = MIGRATIONS.slice(0, 18);
const NEW_TABLES = ['execution_files', 'task_attachments'];
const WILL = 'agent-02';
const id = (number: number) => `00000000-0000-4000-8000-00000000000${number}`;
const [TASK, ATTEMPT, CONVERSATION, FILE] = [1, 2, 3, 4].map(id) as [
  string,
  string,
  string,
  string,
];
const SECRET_WORDS = [
  'Synthetic task',
  'Synthetic result',
  'Synthetic question',
  'synthetic-budget',
  'Synthetic content',
];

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

/** Everything that version 17 has, in its exact encrypted bytes. */
const everything = (database: DatabaseSync) =>
  database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map(({ name }) => String(name))
    .filter((name) => !NEW_TABLES.includes(name))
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
                table !== 'message_parts' ||
                (column !== 'file_version' && column !== 'shortened'),
            ),
          ),
        ),
    ]);

const openFiles = (storage: Storage) =>
  createFiles({
    storage,
    vault: createVault(join(base, 'files'), storage.cipher),
    roster: createRoster(storage),
    live: { publish: () => {}, add: () => {} },
  });

/** A finished task with a file, and a message, as version 17 kept them. */
function fill({ database, cipher }: Storage) {
  createOldRoster({ database, cipher });
  const seal = (place: string[], text: string) => cipher.seal(place, text);
  database
    .prepare(
      `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
         description, language, priority, status, version, created_at,
         updated_at)
       VALUES (?, 'ceo', ?, ?, ?, 'pt-BR', 'low', 'completed', 2, 1, 3)`,
    )
    .run(
      TASK,
      WILL,
      seal(taskPlace(TASK, 'title'), 'Synthetic task'),
      seal(taskPlace(TASK, 'description'), ''),
    );
  database
    .prepare(
      `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
         repeatable, kind, started_at, ended_at, result, provider, model,
         simulated)
       VALUES (?, ?, ?, 1, 'completed', 1, 'text', 1, 2, ?, 'old', 'old:1', 0)`,
    )
    .run(ATTEMPT, TASK, WILL, seal(resultPlace(ATTEMPT), 'Synthetic result'));
  database
    .prepare(
      `INSERT INTO conversations (id, created_by, agent_id, title, context,
         read_from, archived_at, version, created_at, updated_at)
       VALUES (?, 'ceo', ?, ?, NULL, 0, NULL, 1, 1, 1)`,
    )
    .run(
      CONVERSATION,
      WILL,
      seal(conversationPlace(CONVERSATION, 'title'), 'Synthetic question'),
    );
  const message = { conversationId: CONVERSATION, turnId: 5, id: 1 } as const;
  const place = partPlace({ ...message, role: 'user' }, 0, 'text', 'content');
  database.exec(`
    INSERT INTO conversation_turns (id, conversation_id, agent_id, usual,
      state, memories, created_at, ended_at)
      VALUES (5, '${CONVERSATION}', '${WILL}', 'en', 'complete', 0, 1, 2);
    INSERT INTO messages VALUES (1, '${CONVERSATION}', 5, 0, 'user', NULL, 1);
  `);
  database
    .prepare(
      `INSERT INTO message_parts (message_id, position, kind, content)
       VALUES (1, 0, 'text', ?)`,
    )
    .run(seal(place, 'Synthetic question'));
}

function makeOld() {
  const storage = openDatabase(folder, keys, OLD);
  fill(storage);
  const { cipher, database } = storage;
  const content = Buffer.from('Synthetic content');
  createVault(join(base, 'files'), cipher).write(FILE, content);
  database
    .prepare(
      `INSERT INTO files (id, created_by, agent_id, area, path, type, size,
         checksum, origin, execution_id, state, version, created_at, updated_at)
       VALUES (?, 'ceo', NULL, 'finance-documents', ?, 'text', ?, ?, 'uploaded',
         NULL, 'stored', 1, 1, 1)`,
    )
    .run(
      FILE,
      cipher.seal(filePlace(FILE, 'path'), 'synthetic-budget.txt'),
      content.length,
      cipher.seal(
        filePlace(FILE, 'checksum'),
        createHash('sha256').update(content).digest('hex'),
      ),
    );
  database
    .prepare("INSERT INTO task_files VALUES (?, ?, 'input')")
    .run(TASK, FILE);
  const before = everything(storage.database);
  storage.database.close();
  return before;
}

function expectUpgraded(storage: Storage) {
  const { database } = storage;
  expect(version(database)).toBe(MIGRATIONS.length);
  const options = { now: () => 9, onProblem: () => {} };
  const { task, executions } = createTaskStore(storage, options).details(TASK)!;
  expect(task.title).toBe('Synthetic task');
  expect(executions[0]?.result).toBe('Synthetic result');
  // It belongs to the task, but nobody has attached it.
  expect(task.files).toBeUndefined();
  expect(executions[0]?.files).toBeUndefined();
  for (const table of NEW_TABLES) {
    expect(database.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
  }
  const files = openFiles(storage);
  expect(files.find(FILE)?.taskIds).toEqual([TASK]);
  expect(String(files.content(FILE))).toBe('Synthetic content');
  const [turn] = createConversationStore(storage, options).turns(
    CONVERSATION,
    9,
  );
  expect(turn?.question).toBe('Synthetic question');
  expect(turn?.files).toBeUndefined();
}

describe('the upgrade that lets employees read attached files', () => {
  it('keeps everything, in exactly the same bytes, and attaches nothing', () => {
    const before = makeOld();
    const storage = openDatabase(folder, keys, UPGRADED);
    const { database } = storage;
    expect(version(database)).toBe(18);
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

  it('changes nothing if it is interrupted, and works the next time', () => {
    const before = makeOld();
    const broken = () => {
      throw new Error('power failure');
    };
    expect(() => openDatabase(folder, keys, [...UPGRADED, broken])).toThrow(
      'power failure',
    );
    const old = openDatabase(folder, keys, OLD);
    expect(version(old.database)).toBe(17);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const after = openDatabase(folder, keys);
    expectUpgraded(after);
    after.database.close();
  });

  it('makes an encrypted copy, which brings back version 17', () => {
    const before = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    const name = 'office-version-17.db';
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

  it('is also made for a backup of version 17, with its files', async () => {
    makeOld();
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
    storage.database.close();
    const path = join(root, name);
    const prepared = await prepareRestore({ base, path, store: keys });
    replaceData(base, prepared, { keepAside: false });
    const restored = openDatabase(folder, keys);
    expectUpgraded(restored);
    restored.database.close();
  });
});

describe('the new tables', () => {
  it('refuse what makes no sense', () => {
    makeOld();
    const { database } = openDatabase(folder, keys);
    for (const wrong of [
      `INSERT INTO task_attachments VALUES ('${TASK}', -1, '${FILE}')`,
      `INSERT INTO task_attachments VALUES ('${id(9)}', 0, '${FILE}')`,
      `INSERT INTO task_attachments VALUES ('${TASK}', 0, '${id(9)}')`,
      `INSERT INTO execution_files VALUES ('${ATTEMPT}', 0, '${FILE}', 0, 1, 0)`,
      `INSERT INTO execution_files VALUES ('${ATTEMPT}', 0, '${FILE}', 1, 2, 0)`,
      `UPDATE message_parts SET file_version = 1, shortened = 0`,
      `INSERT INTO message_parts (message_id, position, kind, file_version)
         VALUES (1, 1, 'document', 1)`,
      `INSERT INTO message_parts (message_id, position, kind, shortened)
         VALUES (1, 1, 'document', 1)`,
    ]) {
      expect(() => {
        database.exec(wrong);
      }, wrong).toThrow(/constraint failed/i);
    }
    database.close();
  });

  it('know of a deleted file only that there was one', () => {
    makeOld();
    const storage = openDatabase(folder, keys);
    const { database } = storage;
    database.exec(`
      INSERT INTO task_attachments VALUES ('${TASK}', 0, '${FILE}');
      INSERT INTO execution_files VALUES ('${ATTEMPT}', 0, '${FILE}', 1, 1, 0);
    `);
    expect(openFiles(storage).remove(FILE)).toBe(true);
    for (const table of NEW_TABLES) {
      expect(database.prepare(`SELECT file_id FROM ${table}`).all()).toEqual([
        { file_id: null },
      ]);
    }
    database.close();
  });
});
