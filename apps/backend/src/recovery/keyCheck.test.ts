// The recovery key is only compared. Invented keys and temporary folders.
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createBackup } from '../backups/create.ts';
import {
  isPresentVersion,
  openDatabase,
  type Storage,
} from '../storage/database.ts';
import { createKeyMemory } from '../storage/keychain.ts';
import {
  createRecoveryKey,
  readKeyFile,
  saveRecoveryKey,
} from '../storage/keys.ts';
import { MIGRATIONS } from '../storage/migrations.ts';
import { checkBackups, checkKey, keysToCheck } from './keyCheck.ts';

const DAY = 24 * 60 * 60_000;
const NOW = Date.UTC(2030, 0, 1, 12);

let base: string;
let folder: string;
let keys: ReturnType<typeof createKeyMemory>;
let storage: Storage;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'office-test-'));
  folder = join(base, 'database');
  mkdirSync(folder);
  mkdirSync(join(base, 'files'));
  keys = createKeyMemory();
  storage = openDatabase(folder, keys);
});
afterEach(() => {
  storage.database.close();
  rmSync(base, { recursive: true });
});

const back = (now: number) =>
  createBackup({
    base,
    storage,
    root: join(base, 'backups'),
    kind: 'manual',
    now,
  });
const setKey = () => {
  const key = createRecoveryKey();
  saveRecoveryKey(folder, keys, key);
  return key;
};
const everything = () =>
  readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => [
      join(parentPath, name),
      readFileSync(join(parentPath, name)).toString('base64'),
    ]);

it('knows the right key, however it is typed, and changes nothing', () => {
  const key = setKey();
  const before = [[...keys.keys], everything()];
  const file = keysToCheck(base);
  for (const typed of [key, key.toLowerCase(), key.replaceAll('-', ' ')]) {
    expect(checkKey(file, keys, typed)).toEqual({ keychain: true });
  }
  const last = key.endsWith('A') ? 'B' : 'A';
  for (const typed of ['', 'x', key.slice(1), key.slice(0, -1) + last]) {
    expect(checkKey(file, keys, typed)).toBeUndefined();
  }
  expect(checkKey(file, keys, createRecoveryKey())).toBeUndefined();
  expect([[...keys.keys], everything()]).toEqual(before);
});

it('no longer accepts a key that was replaced', () => {
  const first = setKey();
  const second = setKey();
  const file = keysToCheck(base);
  expect(checkKey(file, keys, first)).toBeUndefined();
  expect(checkKey(file, keys, second)).toBeDefined();
});

it('says if the Keychain can’t be used, or opens something else', () => {
  const key = setKey();
  const file = keysToCheck(base);
  expect(checkKey(file, createKeyMemory(), key)).toEqual({
    keychain: false,
  });
  const other = join(base, 'other');
  mkdirSync(other);
  openDatabase(other, keys).database.close();
  const foreign = readKeyFile(other)!;
  // Each part is right, but they don't belong together.
  const locked = {
    ...createKeyMemory(),
    read: () => {
      throw new Error('locked');
    },
  };
  expect(checkKey(file, locked, key)).toEqual({ keychain: false });
  expect(checkKey({ ...file, keychain: foreign.keychain }, keys, key)).toEqual({
    keychain: false,
  });
});

it('says what to do without a recovery key or an office', () => {
  expect(() => keysToCheck(base)).toThrow('npm run recovery-key');
  expect(() => keysToCheck(join(base, 'files'))).toThrow('restore-backup');
});

it('tries the newest backup, and counts which ones it opens', async () => {
  const first = setKey();
  expect(await checkBackups(base, first)).toEqual({ all: 0, opened: 0 });
  await back(NOW);
  const second = setKey();
  const newest = await back(NOW + DAY);
  mkdirSync(join(base, 'backups', 'office-backup-20300109-120000-00000000'));
  const before = [[...keys.keys], everything()];
  expect(await checkBackups(base, second)).toMatchObject({
    all: 2,
    opened: 1,
    newest: { name: newest.name },
  });
  expect((await checkBackups(base, second)).newest?.problem).toBeUndefined();
  expect((await checkBackups(base, first)).newest?.problem).toBe('key');
  expect([[...keys.keys], everything()]).toEqual(before);
  const part = join(base, 'backups', newest.name, 'office.db.encrypted');
  writeFileSync(part, 'x');
  expect((await checkBackups(base, second)).newest?.problem).toBe('damaged');
  expect(readdirSync(base).join()).not.toContain('restore-test');
});

it('recognises a database that would be upgraded, without opening it', () => {
  expect(isPresentVersion(folder)).toBe(true);
  storage.database.exec(`PRAGMA user_version = ${MIGRATIONS.length - 1}`);
  expect(isPresentVersion(folder)).toBe(false);
  expect(isPresentVersion(join(base, 'files'))).toBe(false);
  expect(readdirSync(join(base, 'files'))).toEqual([]);
});
