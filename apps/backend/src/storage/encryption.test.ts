import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createOldRoster } from '../testPermissions.ts';
import { openTestStorage } from '../testing.ts';
import { createCipher, createKey, decrypt, encrypt } from './cipher.ts';
import { listCopies, restoreCopy } from './copies.ts';
import { createCredentials } from './credentials.ts';
import { openDatabase } from './database.ts';
import { createKeychain, createKeyMemory } from './keychain.ts';
import {
  createRecoveryKey,
  hasRecoveryKey,
  openKeys,
  sameRecoveryKey,
  saveRecoveryKey,
  useRecoveryKey,
} from './keys.ts';
import { MIGRATIONS } from './migrations.ts';

/** Would be found in a file if it wasn't encrypted. */
const SECRET = 'synthetic private personality';
const DUTY = 'synthetic private duty';

let folder: string;
let store: ReturnType<typeof createKeyMemory>;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'office-test-'));
  store = createKeyMemory();
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

const read = (file: string) => readFileSync(join(folder, file));
/** Every file as it is, to see that nothing was changed. */
const everything = () =>
  Object.fromEntries(
    readdirSync(folder)
      .filter((file) => !/-(wal|shm)$/.test(file))
      .map((file) => [file, read(file).toString('base64')]),
  );
const filesWith = (text: string) =>
  readdirSync(folder).filter((file) => read(file).includes(text));

/** A database as P14 A left it, with a private text of the owner. */
function makeOld() {
  const path = join(folder, 'office.db');
  const database = new DatabaseSync(path);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON');
  for (const sql of MIGRATIONS.slice(0, 2)) database.exec(sql as string);
  database.exec(`
    PRAGMA user_version = 2;
    INSERT INTO users VALUES ('ceo', 'Synthetic', 'synthetic-hash', 1);
    INSERT INTO sessions VALUES ('s1', 'ceo', 'token', 1, 2, NULL);
    INSERT INTO departments VALUES ('operations', 'Operations', 'Synthetic', 1);
    INSERT INTO agents VALUES ('agent-01', 'Sophie', 'Chief of Staff',
      'operations', 'operations-1', 'sophie', 1, 1);
    INSERT INTO agent_profiles VALUES
      ('agent-01', 1, 'first', '["${DUTY}"]', 'auto', '[]', 1),
      ('agent-01', 2, '${SECRET}', '["${DUTY}", "à vontade"]', 'pt-BR',
       '[]', 2);
  `);
  database.close();
}

function open() {
  const storage = openDatabase(folder, store);
  return { ...storage, close: () => storage.database.close() };
}

/** What the office would show, or why it doesn't start. */
function personality(): string | undefined {
  const { close, ...storage } = open();
  try {
    return createRoster(storage).find('agent-01')?.personality;
  } finally {
    close();
  }
}

describe('encrypted texts', () => {
  const key = createKey();
  const place = ['table', 'row', '1', 'column'];
  const sealed = encrypt(key, place, Buffer.from(SECRET));

  it('open only with the same key and in the same place', () => {
    expect(decrypt(key, place, sealed).toString()).toBe(SECRET);
    expect(sealed.includes(SECRET)).toBe(false);
    expect(() => decrypt(createKey(), place, sealed)).toThrow('another key');
    for (const other of [
      ['table', 'row', '2', 'column'],
      ['table', 'row1', 'column'],
      [...place, ''],
      [],
    ]) {
      expect(() => decrypt(key, other, sealed)).toThrow('another key');
    }
  });

  it('notice every change', () => {
    for (let index = 0; index < sealed.length; index++) {
      const changed = Buffer.from(sealed);
      changed[index]! ^= 1;
      expect(() => decrypt(key, place, changed), String(index)).toThrow();
    }
    for (const length of [0, 1, 28, sealed.length - 1]) {
      const cut = sealed.subarray(0, length);
      expect(() => decrypt(key, place, cut), String(length)).toThrow();
    }
  });

  it('are different each time, and use separate keys for files', () => {
    expect(encrypt(key, place, Buffer.from(SECRET)).equals(sealed)).toBe(false);
    const cipher = createCipher('id', key);
    const file = cipher.sealFile('name', Buffer.from(SECRET));
    expect(() => cipher.open(['name'], file)).toThrow();
    expect(() => cipher.open(['name'], 'text')).toThrow();
    expect(cipher.openFile('name', file).toString()).toBe(SECRET);
  });
});

describe('an existing database', () => {
  it('is encrypted without losing anything', () => {
    makeOld();
    const { database, cipher, close } = open();
    const roster = createRoster({ database, cipher });
    expect(roster.find('agent-01')).toMatchObject({
      personality: SECRET,
      responsibilities: [DUTY, 'à vontade'],
      preferredLanguage: 'pt-BR',
      version: 2,
    });
    expect(database.prepare('SELECT * FROM users').all()).toEqual([
      {
        id: 'ceo',
        display_name: 'Synthetic',
        password_hash: 'synthetic-hash',
        created_at: 1,
      },
    ]);
    expect(database.prepare('SELECT * FROM sessions').all()).toHaveLength(1);
    // Also not in the files that SQLite adds while it is open.
    expect(filesWith(SECRET)).toEqual([]);
    expect(filesWith(DUTY)).toEqual([]);
    close();
    expect(filesWith(SECRET)).toEqual([]);
    expect(personality()).toBe(SECRET);
    expect(store.keys.size).toBe(1);
  });

  it('also protects copies that were made before', () => {
    makeOld();
    const old = new DatabaseSync(join(folder, 'office.db'));
    for (const name of ['office-version-1.db', 'office-version-2.db']) {
      old.prepare('VACUUM INTO ?').run(join(folder, name));
    }
    old.close();
    const content = read('office-version-1.db');
    expect(filesWith(SECRET).length).toBeGreaterThan(2);
    const { cipher, close } = open();
    close();
    expect(filesWith(SECRET)).toEqual([]);
    expect(listCopies(folder)).toEqual([
      'office-version-1.db',
      'office-version-2-2.db',
      'office-version-2.db',
    ]);
    const sealed = read('office-version-1.db.encrypted');
    expect(cipher.openFile('office-version-1.db', sealed).equals(content)).toBe(
      true,
    );
    for (const file of readdirSync(folder)) {
      expect(statSync(join(folder, file)).mode & 0o777, file).toBe(0o600);
    }
  });

  it('stays as it was if the change fails, and works the next time', () => {
    makeOld();
    const before = read('office.db');
    expect(() =>
      openDatabase(folder, store, [
        ...MIGRATIONS,
        () => {
          throw new Error('power failure');
        },
      ]),
    ).toThrow('power failure');
    const old = new DatabaseSync(join(folder, 'office.db'));
    expect(old.prepare('PRAGMA user_version').get()?.user_version).toBe(2);
    expect(
      old.prepare('SELECT personality FROM agent_profiles').all(),
    ).toHaveLength(2);
    old.close();
    expect(read('office.db').length).toBe(before.length);
    expect(personality()).toBe(SECRET);
    // The key of the first try is used, so there is no second one.
    expect(store.keys.size).toBe(1);
    expect(filesWith(SECRET)).toEqual([]);
  });

  it('removes old text at the next start if it could not at once', () => {
    makeOld();
    open().close();
    const database = new DatabaseSync(join(folder, 'office.db'));
    database.exec('UPDATE encryption SET cleaned = 0');
    database.close();
    const again = open();
    expect(
      again.database.prepare('SELECT cleaned FROM encryption').get(),
    ).toEqual({ cleaned: 1 });
    again.close();
  });

  it('is not changed if no key can be stored', () => {
    makeOld();
    const before = everything();
    const refuses = {
      ...store,
      add: () => {
        throw new Error('Keychain locked');
      },
    };
    expect(() => openDatabase(folder, refuses)).toThrow('Keychain locked');
    expect(everything()).toEqual(before);
    expect(personality()).toBe(SECRET);
  });
});

describe('without the right key', () => {
  let recoveryKey: string;
  beforeEach(() => {
    makeOld();
    open().close();
    recoveryKey = createRecoveryKey();
    saveRecoveryKey(folder, store, recoveryKey);
  });
  const entry = () => [...store.keys.keys()].at(-1)!;

  it.each([
    ['a missing', () => void store.keys.clear(), 'missing from the Keychain'],
    [
      'a wrong',
      () => void store.keys.set(entry(), createKey()),
      'does not fit',
    ],
    [
      'a damaged',
      () => void store.keys.set(entry(), Buffer.from('short')),
      'does not fit',
    ],
  ])('%s entry stops the start until it is recovered', (_name, lose, text) => {
    lose();
    const before = everything();
    const keys = new Map(store.keys);
    expect(personality).toThrow(text);
    expect(personality).toThrow('npm run use-recovery-key');
    // Above all, no new key was made.
    expect(everything()).toEqual(before);
    expect(store.keys).toEqual(keys);

    expect(useRecoveryKey(folder, store, createRecoveryKey())).toBe(false);
    expect(useRecoveryKey(folder, store, 'nonsense')).toBe(false);
    expect(everything()).toEqual(before);
    expect(store.keys).toEqual(keys);

    expect(useRecoveryKey(folder, store, recoveryKey)).toBe(true);
    expect(personality()).toBe(SECRET);
    // It works again if this happens once more.
    store.keys.clear();
    expect(useRecoveryKey(folder, store, recoveryKey)).toBe(true);
    expect(personality()).toBe(SECRET);
  });

  it('a locked Keychain changes nothing, and works when unlocked', () => {
    const before = everything();
    const locked = {
      ...store,
      read: () => {
        throw new Error('Unlock it');
      },
    };
    expect(() => openDatabase(folder, locked)).toThrow('Unlock it');
    expect(everything()).toEqual(before);
    expect(personality()).toBe(SECRET);
  });

  it('a missing, damaged or foreign key file is never replaced', () => {
    const path = join(folder, 'office-keys.json');
    const right = readFileSync(path);
    rmSync(path);
    expect(personality).toThrow('is missing');
    expect(existsSync(path)).toBe(false);

    for (const text of ['', '{', '[]', 'null', '{"format":2}']) {
      writeFileSync(path, text);
      expect(personality, text).toThrow('damaged');
      expect(readFileSync(path, 'utf8')).toBe(text);
    }

    rmSync(path);
    const other = openKeys(folder, store, true);
    expect(other.keyId).not.toBe('');
    expect(personality).toThrow('belongs to another database');

    writeFileSync(path, right);
    expect(personality()).toBe(SECRET);
  });

  it('changed content stops the start and is not hidden', () => {
    const { database, close } = open();
    database.exec(`
      UPDATE agent_profiles SET personality = (
        SELECT personality FROM agent_profiles WHERE version = 1
          AND agent_id = 'agent-01')
      WHERE version = 2 AND agent_id = 'agent-01'`);
    close();
    expect(personality).toThrow('Stored employee data is invalid');
  });

  it('a new recovery key replaces the old one', () => {
    const next = createRecoveryKey();
    saveRecoveryKey(folder, store, next);
    store.keys.clear();
    expect(useRecoveryKey(folder, store, recoveryKey)).toBe(false);
    expect(useRecoveryKey(folder, store, next)).toBe(true);
    expect(personality()).toBe(SECRET);
  });

  it('no key is written anywhere in the folder', () => {
    const [key] = [...store.keys.values()];
    const content = read('office-keys.json').toString();
    expect(content).not.toContain(key!.toString('base64'));
    expect(content).not.toContain(recoveryKey);
    expect(filesWith(recoveryKey)).toEqual([]);
    expect(filesWith(recoveryKey.replaceAll('-', ''))).toEqual([]);
  });
});

describe('recovery key', () => {
  it('can be typed in any usual way', () => {
    const key = createRecoveryKey();
    expect(key).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(createRecoveryKey()).not.toBe(key);
    const typed = key
      .toLowerCase()
      .replaceAll('-', ' ')
      .replaceAll('0', 'o')
      .replaceAll('1', 'l');
    expect(sameRecoveryKey(typed, key)).toBe(true);
    expect(sameRecoveryKey(key.slice(1), key)).toBe(false);
    expect(sameRecoveryKey('', '')).toBe(false);
  });

  it('must have been set up before it is needed', () => {
    open().close();
    expect(hasRecoveryKey(folder)).toBe(false);
    store.keys.clear();
    expect(() => useRecoveryKey(folder, store, createRecoveryKey())).toThrow(
      'No recovery key was set up',
    );
  });
});

describe('going back to a copy', () => {
  it('restores the earlier database and keeps the present one', () => {
    makeOld();
    const first = open();
    createRoster(first).change('agent-01', {
      version: 2,
      personality: 'changed later',
    });
    const { cipher } = first;
    // Not while the office runs.
    expect(() => restoreCopy(folder, 'office-version-2.db', cipher)).toThrow(
      'Stop the backend',
    );
    first.close();
    expect(personality()).toBe('changed later');

    const aside = restoreCopy(folder, 'office-version-2.db', cipher);
    const old = new DatabaseSync(join(folder, 'office.db'));
    expect(old.prepare('PRAGMA user_version').get()?.user_version).toBe(2);
    old.close();
    // The next start encrypts it again, with the same key.
    expect(personality()).toBe(SECRET);
    expect(store.keys.size).toBe(1);
    expect(filesWith(SECRET)).toEqual([]);
    // And the way forward is open too.
    restoreCopy(folder, aside!, cipher);
    expect(personality()).toBe('changed later');
  });

  it('works when the present database is damaged', () => {
    makeOld();
    const { cipher, close } = open();
    close();
    writeFileSync(join(folder, 'office.db'), 'damaged '.repeat(1000));
    expect(personality).toThrow();
    restoreCopy(folder, 'office-version-2.db', cipher);
    expect(personality()).toBe(SECRET);
  });

  it('refuses a changed or unknown copy and changes nothing', () => {
    makeOld();
    const { cipher, close } = open();
    close();
    const path = join(folder, 'office-version-2.db.encrypted');
    const content = readFileSync(path);
    content[500]! ^= 1;
    writeFileSync(path, content);
    const before = everything();
    for (const name of ['office-version-2.db', 'office.db', '../x']) {
      expect(() => restoreCopy(folder, name, cipher), name).toThrow();
    }
    expect(everything()).toEqual(before);
    expect(personality()).toBe(SECRET);
  });
});

describe('credentials', () => {
  it('are stored encrypted, each for its own service', () => {
    const { database, cipher } = openTestStorage();
    const credentials = createCredentials(database, cipher);
    expect(credentials.read('one')).toBeUndefined();
    credentials.save('one', SECRET);
    credentials.save('two', 'synthetic other');
    expect(credentials.read('one')).toBe(SECRET);
    const stored = database.prepare('SELECT * FROM credentials').all();
    expect(Buffer.from(stored[0]!.secret as Uint8Array)).not.toContain(SECRET);
    database.exec(`UPDATE credentials SET secret =
      (SELECT secret FROM credentials WHERE id = 'two') WHERE id = 'one'`);
    expect(() => credentials.read('one')).toThrow('another key');
    credentials.save('one', 'synthetic new');
    expect(credentials.read('one')).toBe('synthetic new');
    credentials.remove('one');
    expect(credentials.read('one')).toBeUndefined();
    expect(() => {
      credentials.save('one', '');
    }).toThrow();
    database.close();
  });
});

// A Keychain file of its own: the owner's is never opened by a test.
describe.runIf(process.platform === 'darwin')('macOS Keychain', () => {
  const security = (...args: string[]) =>
    spawnSync('/usr/bin/security', args, { stdio: 'ignore' }).status;
  let file: string;
  beforeEach(() => {
    file = join(folder, 'test.keychain-db');
    expect(security('create-keychain', '-p', 'synthetic', file)).toBe(0);
  });
  afterEach(() => {
    security('delete-keychain', file);
  });

  it('keeps, finds and removes a key, and never replaces one', () => {
    const keychain = createKeychain(file);
    const key = createKey();
    expect(keychain.read('one')).toBeUndefined();
    keychain.add('one', key);
    expect(keychain.read('one')?.equals(key)).toBe(true);
    expect(() => {
      keychain.add('one', createKey());
    }).toThrow('Keychain');
    expect(keychain.read('one')?.equals(key)).toBe(true);
    keychain.remove('one');
    expect(keychain.read('one')).toBeUndefined();
  });

  it('refuses IDs and paths that could be commands', () => {
    const keychain = createKeychain(file);
    for (const id of ['', 'a b', '"', 'a\nb', '$(x)']) {
      expect(() => keychain.read(id), id).toThrow('Invalid key ID');
      expect(() => {
        keychain.add(id, createKey());
      }, id).toThrow('Invalid key ID');
    }
    expect(() => createKeychain('/a" -A "')).toThrow('OFFICE_KEYCHAIN');
  });
});

describe('the upgrade that adds tasks', () => {
  it('keeps the encrypted employees and makes an encrypted copy', () => {
    makeOld();
    const before = openDatabase(folder, store, MIGRATIONS.slice(0, 3));
    const employees = createOldRoster(before).all();
    before.database.close();

    const after = openDatabase(folder, store);
    expect(createRoster(after).all()).toEqual(employees);
    expect(after.database.prepare('SELECT * FROM tasks').all()).toEqual([]);
    expect(employees[0]?.personality).toBe(SECRET);
    after.database.close();
    expect(listCopies(folder)).toContain('office-version-3.db');
    expect(filesWith(SECRET)).toEqual([]);
  });
});

describe('the upgrade that adds memories', () => {
  it('keeps every counted request, and makes an encrypted copy', () => {
    makeOld();
    const before = openDatabase(folder, store, MIGRATIONS.slice(0, 6));
    createOldRoster(before);
    const add = before.database.prepare(
      `INSERT INTO ai_requests VALUES (?, 'agent-01', ?, ?, 5, ?, ?, 0)`,
    );
    add.run('a'.repeat(36), 'task', 'completed', 9, 100);
    add.run('b'.repeat(36), 'conversation', 'interrupted', null, null);
    const all = 'SELECT * FROM ai_requests ORDER BY id';
    const requests = before.database.prepare(all).all();
    before.database.close();

    const after = openDatabase(folder, store);
    expect(after.database.prepare(all).all()).toEqual(
      requests.map((one) => ({ ...one, provider: null, model: null })),
    );
    expect(after.database.prepare('SELECT * FROM memories').all()).toEqual([]);
    after.database
      .prepare(
        `INSERT INTO ai_requests (id, agent_id, purpose, status,
           started_at, ended_at, characters, simulated) VALUES (?, 'agent-01', 'memory', 'running', 5,
           NULL, NULL, NULL)`,
      )
      .run('c'.repeat(36));
    after.database.close();
    expect(listCopies(folder)).toContain('office-version-6.db');
  });
});

describe('the upgrade that adds the copy of the settings', () => {
  it('keeps every memory, and makes an encrypted copy', () => {
    makeOld();
    const before = openDatabase(folder, store, MIGRATIONS.slice(0, 7));
    const employees = createOldRoster(before).all();
    before.database.close();

    const after = openDatabase(folder, store);
    expect(createRoster(after).all()).toEqual(employees);
    expect(
      after.database.prepare('SELECT * FROM interface_settings').all(),
    ).toEqual([]);
    after.database.close();
    expect(listCopies(folder)).toContain('office-version-7.db');
    expect(filesWith(SECRET)).toEqual([]);
  });
});

describe('the upgrade that adds conversations', () => {
  it('keeps the employees, and makes an encrypted copy', () => {
    makeOld();
    const before = openDatabase(folder, store, MIGRATIONS.slice(0, 8));
    const employees = createOldRoster(before).all();
    before.database.close();

    const after = openDatabase(folder, store);
    expect(createRoster(after).all()).toEqual(employees);
    expect(after.database.prepare('SELECT * FROM conversations').all()).toEqual(
      [],
    );
    after.database.close();
    expect(listCopies(folder)).toContain('office-version-8.db');
    expect(filesWith(SECRET)).toEqual([]);
  });
});
