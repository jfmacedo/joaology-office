// The upgrade to version 20, and requests in data that come back. Synthetic
// data only, in temporary folders.
import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createAudit } from '../audit/audit.ts';
import { carryIntoCopy } from '../audit/carry.ts';
import { createBackup } from '../backups/create.ts';
import { keepAudit, prepareRestore, replaceData } from '../backups/restore.ts';
import { createApprovalStore } from '../supervision/approvalStore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import {
  APPROVAL_LIFETIME,
  MIGRATIONS,
  taskPlace,
  type Migration,
} from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 19);
const UPGRADED = MIGRATIONS.slice(0, 20);
const NEW_TABLES = ['approval_state', 'approvals'];
const TASK = '00000000-0000-4000-8000-000000000001';
const NOW = Date.UTC(2030, 0, 1);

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

/** Everything that version 19 has, in its exact encrypted bytes. */
const everything = (database: DatabaseSync) =>
  database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map(({ name }) => String(name))
    .filter((name) => !NEW_TABLES.includes(name))
    .toSorted()
    .map((table) => [table, database.prepare(`SELECT * FROM ${table}`).all()]);

const auditOf = (storage: Storage) => createAudit({ storage, now: () => NOW });
const typesIn = (storage: Storage) =>
  auditOf(storage)
    .entries()
    .map(({ event }) => event.type);

/** With a task and an audit log. */
function makeOffice(migrations: readonly Migration[] = OLD) {
  const storage = openDatabase(folder, keys, migrations);
  const { cipher, database } = storage;
  createRoster(storage);
  database
    .prepare(
      `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
         description, language, priority, status, version, created_at,
         updated_at)
       VALUES (?, 'ceo', 'agent-02', ?, ?, 'pt-BR', 'low', 'draft', 1, 1, 1)`,
    )
    .run(
      TASK,
      cipher.seal(taskPlace(TASK, 'title'), 'Synthetic task'),
      cipher.seal(taskPlace(TASK, 'description'), ''),
    );
  auditOf(storage).append({ type: 'office-paused' });
  return storage;
}
function makeOld() {
  const { database } = makeOffice();
  const before = everything(database);
  database.close();
  return before;
}

function expectUpgraded(storage: Storage) {
  expect(version(storage.database)).toBe(MIGRATIONS.length);
  const options = { now: () => 9, onProblem: () => {} };
  expect(createTaskStore(storage, options).find(TASK)?.title).toBe(
    'Synthetic task',
  );
  expect(typesIn(storage)).toEqual(['office-paused']);
  const store = createApprovalStore(storage);
  expect(store.repair()).toEqual({ open: [], damaged: 0, seen: 0 });
  expect(store.history()).toEqual([]);
}

const backUp = async (storage: Storage) => {
  const root = join(base, 'backups');
  const { name } = await createBackup({
    base,
    storage,
    root,
    kind: 'manual',
    now: NOW,
  });
  return join(root, name);
};

describe('the upgrade that adds requests for approval', () => {
  it('keeps everything, in exactly the same bytes, and starts empty', () => {
    const before = makeOld();
    const storage = openDatabase(folder, keys, UPGRADED);
    expect(version(storage.database)).toBe(20);
    expect(everything(storage.database)).toEqual(before);
    expect(storage.database.prepare('PRAGMA integrity_check').get()).toEqual({
      integrity_check: 'ok',
    });
    storage.database.close();
    const latest = openDatabase(folder, keys);
    expectUpgraded(latest);
    latest.database.close();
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
    expect(version(old.database)).toBe(19);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const after = openDatabase(folder, keys);
    expectUpgraded(after);
    after.database.close();
  });

  it('makes an encrypted copy, which brings back version 19', () => {
    const before = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    const name = 'office-version-19.db';
    expect(listCopies(folder)).toContain(name);
    const bytes = readFileSync(join(folder, `${name}.encrypted`));
    expect(bytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    restoreCopy(folder, name, cipher);
    const old = openDatabase(folder, keys, OLD);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
  });

  it('is also made for a backup of version 19', async () => {
    makeOld();
    const storage = openDatabase(folder, keys, OLD);
    const path = await backUp(storage);
    storage.database.close();
    const prepared = await prepareRestore({ base, path, store: keys });
    replaceData(base, prepared, { keepAside: false });
    const restored = openDatabase(folder, keys);
    expectUpgraded(restored);
    restored.database.close();
  });
});

describe('open requests in data that come back', () => {
  /** One that waits, and one that was approved. */
  function ask(storage: Storage) {
    const store = createApprovalStore(storage);
    for (const state of ['pending', 'approved'] as const) {
      store.add({
        id: randomUUID(),
        agentId: 'agent-02',
        taskId: TASK,
        tool: 'email.send',
        scope: 'external-email',
        fileId: null,
        test: false,
        state,
        reason: null,
        outcome: null,
        requestedAt: NOW,
        expiresAt: NOW + APPROVAL_LIFETIME,
        decidedAt: state === 'approved' ? NOW : null,
        endedAt: null,
        details: { parameters: {}, digest: 'synthetic', sessionId: 'one' },
      });
    }
  }
  const expectEnded = (storage: Storage) => {
    const store = createApprovalStore(storage);
    expect(store.repair()).toMatchObject({ open: [], damaged: 0 });
    expect(store.history().map(({ state, reason }) => [state, reason])).toEqual(
      [
        ['withdrawn', 'restored'],
        ['withdrawn', 'restored'],
      ],
    );
  };

  it('end in a backup and in the present data, and the log says so', async () => {
    const storage = makeOffice(MIGRATIONS);
    ask(storage);
    const path = await backUp(storage);
    const prepared = await prepareRestore({
      base,
      path,
      store: keys,
      now: NOW,
    });
    const log = await keepAudit({
      base,
      store: keys,
      present: storage,
      now: () => NOW,
    });
    expect(log).toBe('present');
    expectEnded(storage);
    storage.database.close();
    replaceData(base, prepared, { keepAside: false });
    const restored = openDatabase(folder, keys);
    expectEnded(restored);
    expect(typesIn(restored)).toEqual([
      'office-paused',
      'approval-cancelled',
      'approval-cancelled',
      'backup-restored',
    ]);
    restored.database.close();
  });

  it('end in a copy of the database too', () => {
    const storage = makeOffice(MIGRATIONS);
    ask(storage);
    const copy = join(base, 'copy.db');
    storage.database.prepare('VACUUM INTO ?').run(copy);
    const path = join(folder, 'office.db');
    expect(carryIntoCopy(path, copy, storage.cipher)).toBe('present');
    expectEnded(storage);
    storage.database.close();
    rmSync(path);
    copyFileSync(copy, path);
    const restored = openDatabase(folder, keys);
    expectEnded(restored);
    expect(typesIn(restored).at(-1)).toBe('copy-restored');
    restored.database.close();
  });
});

describe('the new tables', () => {
  it('refuse what makes no sense', () => {
    const storage = makeOffice(MIGRATIONS);
    const { database } = storage;
    const row = {
      id: "'one'",
      agent_id: "'agent-02'",
      task_id: `'${TASK}'`,
      test: '0',
      state: "'pending'",
      reason: 'NULL',
      outcome: 'NULL',
      requested_at: '1000',
      expires_at: '3601000',
      decided_at: 'NULL',
      ended_at: 'NULL',
      revision: '1',
      content: 'zeroblob(99)',
    };
    const insert = (change: Partial<typeof row>) => () => {
      const all = { ...row, ...change };
      database.exec(
        `INSERT INTO approvals (${Object.keys(all).join()}, tool, scope)
         VALUES (${Object.values(all).join()}, 'email.send', 'x')`,
      );
    };
    for (const wrong of [
      { expires_at: '3601001' },
      { requested_at: '0', expires_at: '3600000' },
      { requested_at: "'soon'" },
      { agent_id: "'nobody'" },
      { task_id: "'unknown'" },
      { task_id: 'NULL' },
      { test: '1' },
      { state: "'other'" },
      { state: "'approved'" },
      { state: "'expired'" },
      { state: "'withdrawn'", ended_at: '2000' },
      { decided_at: '2000' },
      { ended_at: '2000' },
      { outcome: "'succeeded'" },
      { revision: '0' },
      { content: 'zeroblob(29)' },
      { content: "'readable'" },
      // A test can't be used.
      {
        test: '1',
        task_id: 'NULL',
        state: "'consumed'",
        decided_at: '2000',
        ended_at: '2000',
      },
    ]) {
      expect(insert(wrong), JSON.stringify(wrong)).toThrow(
        /constraint failed|cannot store/i,
      );
    }
    expect(insert({})).not.toThrow();
    expect(insert({})).toThrow(/UNIQUE/);
    database.close();
  });
});
