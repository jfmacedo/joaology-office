// The upgrade to version 19. Synthetic data only, in temporary folders.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createAudit } from '../audit/audit.ts';
import { createBackup } from '../backups/create.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { openDatabase, type Storage } from './database.ts';
import { createKeyMemory } from './keychain.ts';
import { createRecoveryKey, saveRecoveryKey } from './keys.ts';
import { MIGRATIONS, taskPlace } from './migrations.ts';

const OLD = MIGRATIONS.slice(0, 18);
const UPGRADED = MIGRATIONS.slice(0, 19);
const NEW_TABLES = ['audit_events', 'audit_state'];
const NO_DAMAGE = { changed: 0, missing: 0, foreign: 0, marker: false };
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

/** Everything that version 18 has, in its exact encrypted bytes. */
const everything = (database: DatabaseSync) =>
  database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .map(({ name }) => String(name))
    .filter((name) => !NEW_TABLES.includes(name))
    .toSorted()
    .map((table) => [table, database.prepare(`SELECT * FROM ${table}`).all()]);

function makeOld() {
  const storage = openDatabase(folder, keys, OLD);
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
  const before = everything(database);
  database.close();
  return before;
}

const auditOf = (storage: Storage, now = NOW) =>
  createAudit({ storage, now: () => now });

function expectUpgraded(storage: Storage) {
  expect(version(storage.database)).toBe(MIGRATIONS.length);
  const options = { now: () => 9, onProblem: () => {} };
  expect(createTaskStore(storage, options).find(TASK)?.title).toBe(
    'Synthetic task',
  );
  const audit = auditOf(storage);
  expect(audit.entries()).toEqual([]);
  expect(audit.damage()).toEqual(NO_DAMAGE);
}

describe('the upgrade that adds the audit log', () => {
  it('keeps everything, in exactly the same bytes, and starts empty', () => {
    const before = makeOld();
    const storage = openDatabase(folder, keys, UPGRADED);
    expect(version(storage.database)).toBe(19);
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
    expect(version(old.database)).toBe(18);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
    const after = openDatabase(folder, keys);
    expectUpgraded(after);
    after.database.close();
  });

  it('makes an encrypted copy, which brings back version 18', () => {
    const before = makeOld();
    const { cipher, database } = openDatabase(folder, keys);
    database.close();
    const name = 'office-version-18.db';
    expect(listCopies(folder)).toContain(name);
    const bytes = readFileSync(join(folder, `${name}.encrypted`));
    expect(bytes.includes(Buffer.from('SQLite format 3'))).toBe(false);
    restoreCopy(folder, name, cipher);
    const old = openDatabase(folder, keys, OLD);
    expect(everything(old.database)).toEqual(before);
    old.database.close();
  });

  it('is also made for a backup of version 18', async () => {
    makeOld();
    const storage = openDatabase(folder, keys, OLD);
    const root = join(base, 'backups');
    const kind = 'manual';
    const { name } = await createBackup({
      base,
      storage,
      root,
      kind,
      now: NOW,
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

describe('a backup with an audit log', () => {
  it('is complete on another Mac, and keeps to the 90 days', async () => {
    const recoveryKey = createRecoveryKey();
    const storage = openDatabase(folder, keys);
    saveRecoveryKey(folder, keys, recoveryKey);
    const day = 24 * 60 * 60_000;
    for (const age of [60, 10]) {
      auditOf(storage, NOW - age * day).append({
        type: 'permissions-changed',
        agentId: 'agent-02',
        version: age,
      });
    }
    const root = join(base, 'backups');
    const kind = 'manual';
    const { name } = await createBackup({
      base,
      storage,
      root,
      kind,
      now: NOW,
    });
    storage.database.close();

    const other = join(base, 'other');
    mkdirSync(join(other, 'database'), { recursive: true });
    const store = createKeyMemory();
    const path = join(root, name);
    const options = { base: other, path, store, recoveryKey };
    replaceData(other, await prepareRestore(options), { keepAside: false });
    const restored = openDatabase(join(other, 'database'), store);
    expect(auditOf(restored).entries()).toHaveLength(2);
    expect(auditOf(restored).damage()).toEqual(NO_DAMAGE);
    // Restored a month later, one of them is too old.
    const later = auditOf(restored, NOW + 30 * day);
    expect(later.check()).toBe(1);
    expect(later.entries()).toMatchObject([{ event: { version: 10 } }]);
    expect(later.damage()).toEqual(NO_DAMAGE);
    restored.database.close();
  });
});

describe('the new tables', () => {
  it('refuse what makes no sense', () => {
    const { database } = openDatabase(folder, keys);
    for (const wrong of [
      'INSERT INTO audit_events VALUES (0, 1, zeroblob(99))',
      'INSERT INTO audit_events VALUES (1, -1, zeroblob(99))',
      'INSERT INTO audit_events VALUES (1, 1, zeroblob(29))',
      "INSERT INTO audit_events VALUES (1, 1, 'readable')",
      'INSERT INTO audit_state VALUES (2, zeroblob(99))',
      'INSERT INTO audit_state VALUES (1, zeroblob(99))',
    ]) {
      expect(() => {
        database.exec(wrong);
      }, wrong).toThrow(/constraint failed|cannot store/i);
    }
    database.close();
  });
});
