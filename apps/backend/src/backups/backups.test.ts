import { randomUUID } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_BACKUP_SETTINGS,
  isBackupOverview,
  type BackupChoices,
  type BackupKind,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudit } from '../audit/audit.ts';
import { createInterfaceSettings } from '../api/interfaceSettings.ts';
import { createLive } from '../live/live.ts';
import { createConversationStore } from '../conversations/conversationStore.ts';
import { openDatabase, type Storage } from '../storage/database.ts';
import { createKeyMemory } from '../storage/keychain.ts';
import {
  createRecoveryKey,
  readKeyFile,
  saveRecoveryKey,
  useRecoveryKey,
} from '../storage/keys.ts';
import { createVault } from '../files/vault.ts';
import { createBackups, type Backups } from './backups.ts';
import { createBackup } from './create.ts';
import { checkDestination, DESTINATION_FOLDER } from './destination.ts';
import {
  copyBackup,
  problemOf,
  readHeader,
  verifyBackup,
  writeManifest,
} from './format.ts';
import { prepareRestore, replaceData, testRestore } from './restore.ts';

const TITLE = 'Synthetic task Aurora';
const CONTENT = 'Synthetic file content Horizon';
const NOW = new Date(2030, 0, 15, 12).getTime();
const DAY = 24 * 60 * 60_000;

/** One Mac with an office: its private folder and its Keychain. */
function createMac(root: string, store = createKeyMemory()) {
  const base = join(root, `mac-${randomUUID()}`);
  for (const name of ['database', 'files']) {
    mkdirSync(join(base, name), { recursive: true });
  }
  const open = () => openDatabase(join(base, 'database'), store);
  /** What the CEO would find, or an error. */
  const look = () => {
    const { database, cipher } = open();
    try {
      const tasks = database
        .prepare('SELECT id, title, status FROM tasks ORDER BY rowid')
        .all()
        .map(({ id, title, status }) => [
          cipher.open(['tasks', String(id), 'title'], title),
          status,
        ]);
      const vault = createVault(join(base, 'files'), cipher);
      const files = database
        .prepare('SELECT id, size FROM files ORDER BY rowid')
        .all()
        .map(({ id, size }) => {
          try {
            return vault.read(String(id), Number(size)).toString();
          } catch {
            return 'damaged';
          }
        });
      const sessions = database.prepare('SELECT id FROM sessions').all().length;
      return { tasks, files, sessions };
    } finally {
      database.close();
    }
  };
  return { base, store, open, look };
}
type Mac = ReturnType<typeof createMac>;

function addTask({ database, cipher }: Storage, title = TITLE) {
  const id = randomUUID();
  const seal = (column: string, text: string) =>
    cipher.seal(['tasks', id, column], text);
  const columns = database.prepare('PRAGMA table_info(tasks)').all();
  const values: Record<string, string | number | Uint8Array | null> = {
    id,
    title: seal('title', title),
    description: seal('description', ''),
    status: 'queued',
    assigned_agent_id: 'agent-01',
    priority: 'medium',
    language: 'en-GB',
    version: 1,
    created_at: 1,
    updated_at: 1,
    queued_at: 1,
    created_by: 'ceo',
  };
  const used = columns
    .map(({ name }) => String(name))
    .filter((name) => name in values);
  database
    .prepare(
      `INSERT INTO tasks (${used.join()}) VALUES (${used.map(() => '?').join()})`,
    )
    .run(...used.map((name) => values[name]!));
}

function addFile({ base }: Mac, { database, cipher }: Storage, text = CONTENT) {
  const id = randomUUID();
  createVault(join(base, 'files'), cipher).write(id, Buffer.from(text));
  const seal = (column: string, value: string) =>
    cipher.seal(['files', id, column], value);
  const values: Record<string, string | number | Uint8Array | null> = {
    id,
    created_by: 'ceo',
    area: 'ceo-only',
    path: seal('path', 'one.txt'),
    type: 'text/plain',
    size: Buffer.byteLength(text),
    checksum: seal('checksum', 'synthetic'),
    origin: 'uploaded',
    state: 'stored',
    version: 1,
    created_at: 1,
    updated_at: 1,
  };
  const used = database
    .prepare('PRAGMA table_info(files)')
    .all()
    .map(({ name }) => String(name))
    .filter((name) => name in values);
  database
    .prepare(
      `INSERT INTO files (${used.join()}) VALUES (${used.map(() => '?').join()})`,
    )
    .run(...used.map((name) => values[name]!));
  return id;
}

function prepareData(storage: Storage) {
  storage.database.exec(`
    INSERT INTO users VALUES ('ceo', 'Synthetic', 'synthetic-hash', 1);
    INSERT INTO sessions VALUES ('s1', 'ceo', 'token', 1, 2, NULL);
    INSERT OR IGNORE INTO departments
      VALUES ('operations', 'Operations', 'Synthetic', 1);
    INSERT OR IGNORE INTO agents VALUES ('agent-01', 'Sophie',
      'Chief of Staff', 'operations', 'operations-1', 'sophie', 1, 1);
  `);
}

let root: string;
let mac: Mac;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'office-test-'));
  mac = createMac(root);
  const storage = mac.open();
  prepareData(storage);
  addTask(storage);
  addFile(mac, storage);
  createInterfaceSettings(storage).save({ 'office.language': 'pt-BR' });
  storage.database.close();
  writeFileSync(join(mac.base, 'ai-settings.json'), '{"synthetic":true}');
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

const backupsOf = ({ base }: Mac) => join(base, 'backups');
async function back(own = mac, kind: BackupKind = 'manual', now = NOW) {
  const storage = own.open();
  try {
    const made = await createBackup({
      base: own.base,
      storage,
      root: backupsOf(own),
      kind,
      now,
    });
    return { ...made, path: join(backupsOf(own), made.name) };
  } finally {
    storage.database.close();
  }
}
async function restore(path: string, own = mac, recoveryKey?: string) {
  const { base, store } = own;
  const prepared = await prepareRestore({
    base,
    path,
    store,
    ...(recoveryKey !== undefined && { recoveryKey }),
  });
  replaceData(base, prepared, { keepAside: false });
}
const problem = (work: Promise<unknown>) => work.then(() => 'none', problemOf);
/** Every file with its content, except what SQLite adds. */
const everything = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !/-(wal|shm)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()
    .map((path) => [path, readFileSync(path).toString('base64')]);

describe('a backup', () => {
  it('holds everything, and nothing readable', async () => {
    const { path, manifest } = await back();
    expect(manifest.contents).toMatchObject({ tasks: 1, files: 1 });
    expect(manifest.damagedFiles).toEqual([]);
    const files = everything(path);
    expect(files).toHaveLength(4);
    const [key] = mac.store.keys.values();
    for (const [file, content] of files) {
      const bytes = Buffer.from(content!, 'base64');
      for (const secret of [
        TITLE,
        CONTENT,
        'SQLite format',
        'synthetic',
        'Sophie',
        key!,
        key!.toString('base64'),
        key!.toString('hex'),
      ]) {
        expect(bytes.includes(secret)).toBe(false);
      }
      expect(statSync(file!).mode & 0o777).toBe(0o600);
    }
    expect(statSync(path).mode & 0o777).toBe(0o700);
  });

  it('can be checked again, and every change is noticed', async () => {
    const { path } = await back();
    const { cipher, database } = mac.open();
    database.close();
    await verifyBackup(path, cipher);
    for (const [file] of everything(path)) {
      const before = readFileSync(file!);
      const change = async (content: Buffer | undefined) => {
        if (content) writeFileSync(file!, content);
        else rmSync(file!);
        const found = await problem(verifyBackup(path, cipher));
        writeFileSync(file!, before);
        return found;
      };
      const flipped = Buffer.from(before);
      flipped[flipped.length - 20]! ^= 1;
      expect(await change(flipped)).toBe('damaged');
      expect(await change(before.subarray(0, -1).subarray(3))).toBe('damaged');
      if (!file!.endsWith('manifest.json')) {
        expect(await change(undefined)).toBe('damaged');
      }
    }
    await verifyBackup(path, cipher);
  });

  it('notices a changed header, and parts from another backup', async () => {
    const one = await back();
    const other = await back(mac, 'manual', NOW + DAY);
    const { cipher, database } = mac.open();
    database.close();
    const manifest = join(one.path, 'manifest.json');
    const header = JSON.parse(readFileSync(manifest, 'utf8')) as object;
    for (const change of [
      { createdAt: NOW + 1 },
      { kind: 'automatic' },
      { schema: 1 },
      { id: other.manifest.id },
      { sealed: '' },
      { keys: {} },
      { format: 'x' },
    ]) {
      writeFileSync(manifest, JSON.stringify({ ...header, ...change }));
      expect(await problem(verifyBackup(one.path, cipher))).toBe('damaged');
    }
    for (const change of [{ format: 2 }, { schema: 999 }]) {
      writeFileSync(manifest, JSON.stringify({ ...header, ...change }));
      expect(await problem(verifyBackup(one.path, cipher))).toBe('too_new');
    }
    writeFileSync(manifest, JSON.stringify(header));
    cpSync(join(other.path, 'office.db.encrypted'), join(one.path, 'x'));
    cpSync(join(one.path, 'x'), join(one.path, 'office.db.encrypted'));
    expect(await problem(verifyBackup(one.path, cipher))).toBe('damaged');
  });

  it('brings back the conversations, and nothing of them is readable', async () => {
    const conversationId = '00000000-0000-4000-8000-000000000001';
    const words = 'Synthetic words of a conversation';
    const open = () => {
      const storage = mac.open();
      return {
        storage,
        store: createConversationStore(storage, { onProblem: () => {} }),
      };
    };
    const before = open();
    before.store.add(
      { id: conversationId, agentId: 'agent-01', context: words },
      NOW,
    );
    before.store.addTurn(
      conversationId,
      {
        id: 1,
        question: words,
        sent: words,
        usual: 'en',
        given: [],
        answer: '',
        state: 'waiting',
        createdAt: NOW,
      },
      { readFrom: 0 },
    );
    const end = { answer: words, state: 'complete' } as const;
    before.store.end(conversationId, 1, end, NOW);
    before.storage.database.close();
    const { path, manifest } = await back();
    expect(manifest.contents.conversations).toBe(1);
    for (const [, content] of everything(path)) {
      expect(Buffer.from(content!, 'base64').includes('Synthetic')).toBe(false);
    }
    const deleted = open();
    deleted.store.removeAll();
    deleted.storage.database.close();
    await restore(path);
    const after = open();
    expect(after.store.find(conversationId)?.context).toBe(words);
    expect(after.store.turns(conversationId, 10)).toMatchObject([
      { question: words, answer: words, state: 'complete' },
    ]);
    after.storage.database.close();
  });

  it('is not followed through a link', async () => {
    const { path } = await back();
    const { cipher, database } = mac.open();
    database.close();
    const part = join(path, 'office.db.encrypted');
    cpSync(part, join(root, 'elsewhere'));
    rmSync(part);
    symlinkSync(join(root, 'elsewhere'), part);
    expect(await problem(verifyBackup(path, cipher))).toBe('damaged');
  });

  it('is made although one file is damaged, and says so', async () => {
    const storage = mac.open();
    const gone = addFile(mac, storage, 'gone');
    const broken = addFile(mac, storage, 'broken');
    storage.database.close();
    rmSync(join(mac.base, 'files', `${gone}.encrypted`));
    writeFileSync(join(mac.base, 'files', `${broken}.encrypted`), 'x');
    const { path, manifest } = await back();
    expect([...manifest.damagedFiles].sort()).toEqual([gone, broken].sort());
    await restore(path);
    expect(mac.look().files).toEqual([CONTENT, 'damaged', 'damaged']);
  });

  it('leaves nothing if it fails', async () => {
    mkdirSync(backupsOf(mac));
    chmodSync(backupsOf(mac), 0o500);
    expect(await problem(back())).toBe('no_access');
    chmodSync(backupsOf(mac), 0o700);
    expect(readdirSync(backupsOf(mac))).toEqual([]);
  });
});

describe('restoring', () => {
  it('brings back everything as it was, and starts nothing', async () => {
    const { path } = await back();
    const storage = mac.open();
    storage.database.exec('DELETE FROM tasks; DELETE FROM files');
    addTask(storage, 'Later task');
    addFile(mac, storage, 'later file');
    storage.database.close();
    writeFileSync(join(mac.base, 'ai-settings.json'), 'later');
    await restore(path);
    expect(mac.look()).toEqual({
      // It was in the queue, and waits for the CEO now.
      tasks: [[TITLE, 'waiting_input']],
      files: [CONTENT],
      sessions: 0,
    });
    expect(readdirSync(join(mac.base, 'files'))).toHaveLength(1);
    expect(readFileSync(join(mac.base, 'ai-settings.json'), 'utf8')).toBe(
      '{"synthetic":true}',
    );
    const again = mac.open();
    expect(createInterfaceSettings(again).read()).toEqual({
      values: { 'office.language': 'pt-BR' },
      restored: true,
    });
    again.database.close();
    // The same Keychain entry as before.
    expect(mac.store.keys.size).toBe(1);
    expect(existsSync(join(mac.base, 'restore-staging'))).toBe(false);
  });

  it('changes nothing with a damaged backup', async () => {
    const { path } = await back();
    const before = everything(mac.base).filter(
      ([file]) => !file!.includes('backups'),
    );
    for (const name of readdirSync(join(path, 'files'))) {
      writeFileSync(join(path, 'files', name), 'x');
    }
    expect(await problem(restore(path))).toBe('damaged');
    expect(
      everything(mac.base).filter(([file]) => !file!.includes('backups')),
    ).toEqual(before);
    expect(await problem(restore(join(root, 'nothing')))).toBe('unreachable');
  });

  it('refuses while the office is open', async () => {
    const { path } = await back();
    const { database } = mac.open();
    expect(await problem(restore(path))).toBe('in_use');
    database.close();
    expect(mac.look().tasks).toEqual([[TITLE, 'queued']]);
  });

  it('works on another Mac with only the recovery key', async () => {
    const key = createRecoveryKey();
    saveRecoveryKey(join(mac.base, 'database'), mac.store, key);
    const { path } = await back();
    const disk = join(root, 'disk');
    cpSync(path, disk, { recursive: true });
    // Nothing of the first Mac is left.
    rmSync(mac.base, { recursive: true });
    const other = createMac(root);
    const fresh = other.open();
    fresh.database.close();
    const entries = [...other.store.keys.keys()];

    expect(await problem(restore(disk, other))).toBe('other_key');
    expect(await problem(restore(disk, other, createRecoveryKey()))).toBe(
      'other_key',
    );
    expect([...other.store.keys.keys()]).toEqual(entries);
    expect(other.look().tasks).toEqual([]);

    await restore(disk, other, key.toLowerCase());
    expect(other.look()).toMatchObject({
      tasks: [[TITLE, 'waiting_input']],
      files: [CONTENT],
    });
    // The entry of the replaced office is never removed.
    expect(other.store.keys.size).toBe(2);
    expect(other.store.keys.has(entries[0]!)).toBe(true);
    // And the recovery key still works for what was restored.
    other.store.keys.clear();
    expect(useRecoveryKey(join(other.base, 'database'), other.store, key)).toBe(
      true,
    );
    expect(other.look().files).toEqual([CONTENT]);
  });

  it('removes only its own new Keychain entry if it is given up', async () => {
    const key = createRecoveryKey();
    saveRecoveryKey(join(mac.base, 'database'), mac.store, key);
    const { path } = await back();
    const other = createMac(root);
    other.open().database.close();
    const { base, store } = other;
    const prepared = await prepareRestore({
      base,
      path,
      store,
      recoveryKey: key,
    });
    expect(store.keys.size).toBe(2);
    await prepared.discard();
    expect(store.keys.size).toBe(1);
    expect(other.look().tasks).toEqual([]);
  });

  it('needs the recovery key of that time without the first Mac', async () => {
    const { path } = await back();
    saveRecoveryKey(join(mac.base, 'database'), mac.store, createRecoveryKey());
    expect((await readHeader(path)).keys.recovery).toBeUndefined();
    const other = createMac(root);
    expect(await problem(restore(path, other, createRecoveryKey()))).toBe(
      'other_key',
    );
    // On the first one it still opens.
    await restore(path);
    expect(mac.look().files).toEqual([CONTENT]);
  });
});

describe('the folder for external copies', () => {
  const check = async (path: string) => {
    const checked = await checkDestination(path, mac.base, join(root, 'home'));
    return 'path' in checked ? 'fine' : checked.problem;
  };
  const make = (...names: string[]) => {
    const path = join(root, ...names);
    mkdirSync(path, { recursive: true });
    return path;
  };

  it('has to exist, and be outside of everything that is published', async () => {
    make('home');
    expect(await check(make('disk'))).toBe('fine');
    expect(await check(join(root, 'missing'))).toBe('folder_missing');
    expect(await check('disk')).toBe('folder_missing');
    expect(await check(mac.base)).toBe('folder_refused');
    expect(await check(process.cwd())).toBe('folder_refused');
    make('project', '.git');
    expect(await check(make('project', 'docs'))).toBe('folder_refused');
    symlinkSync(join(root, 'project', 'docs'), join(root, 'link'));
    expect(await check(join(root, 'link'))).toBe('folder_refused');
    for (const synced of [
      ['Library', 'Mobile Documents', 'com~apple~CloudDocs'],
      ['Library', 'CloudStorage', 'Synthetic'],
      ['Dropbox'],
      ['OneDrive - Synthetic', 'Backups'],
    ]) {
      expect(await check(make('home', ...synced))).toBe('folder_synced');
    }
    expect(await check(make('home', 'Documents'))).toBe('fine');
    const locked = make('locked');
    chmodSync(locked, 0o500);
    expect(await check(locked)).toBe('folder_protected');
  });
});

const onlyId = async ({ overview }: Pick<Backups, 'overview'>) =>
  (await overview()).backups[0]!.id;

/** The service with a clock that can be moved, and what a restart does. */
function openService(own = mac) {
  const storage = own.open();
  const clock = { now: NOW };
  const events: string[] = [];
  const live = createLive(() => ({
    control: { paused: false },
    queue: [],
    states: { revision: 0, agents: [] },
    approvals: [],
  }));
  live.subscribe((event) => {
    if (event.type === 'activity') events.push(event.activity.event);
  });
  let restarted: Promise<void> | undefined;
  const audit = createAudit({ storage, now: () => clock.now });
  audit.start();
  const backups = createBackups({
    audit,
    base: own.base,
    store: own.store,
    storage,
    live,
    isSetUp: () => true,
    now: () => clock.now,
    firstCheck: 1,
    checkEvery: 5,
    restart: (between) => {
      restarted = backups.stop().then(between);
    },
  });
  const settle = async () => {
    // Several checks have passed.
    await new Promise((resolve) => setTimeout(resolve, 60));
    while ((await backups.overview()).job === 'backup') {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  return {
    backups,
    audit,
    clock,
    events,
    storage,
    settle,
    restarted: () => restarted,
    choose: (change: Partial<BackupChoices>) =>
      backups.choose({
        ...DEFAULT_BACKUP_SETTINGS,
        destination: null,
        ...change,
      }),
    close: async () => {
      await backups.stop();
      if (storage.database.isOpen) storage.database.close();
    },
  };
}

describe('the service', () => {
  it('makes one automatic backup a day, and clears old ones away', async () => {
    const { backups, choose, clock, settle, close, events } = openService();
    await choose({ automatic: false, keepDaily: 2, keepWeekly: 2 });
    backups.start();
    await choose({ keepDaily: 2, keepWeekly: 2 });
    // Tuesday to the Thursday of the next week.
    for (let day = 0; day < 10; day++) {
      clock.now = NOW + day * DAY;
      await settle();
    }
    const overview = await backups.overview();
    await close();
    expect(isBackupOverview(overview)).toBe(true);
    expect(events).toEqual(Array(10).fill('backup-created'));
    expect(
      overview.backups.map(({ createdAt }) => (createdAt - NOW) / DAY),
      // Two days, and the Sunday before.
    ).toEqual([9, 8, 5]);
    expect(overview).toMatchObject({
      lastSuccessAt: NOW + 9 * DAY,
      failing: false,
    });
  });

  it('never clears away those that the CEO has made', async () => {
    const { backups, clock, choose, settle, close } = openService();
    await choose({ automatic: false, keepDaily: 1, keepWeekly: 0 });
    expect(backups.create()).toBeUndefined();
    expect(backups.create()).toBe('backup_busy');
    await settle();
    await choose({ keepDaily: 1, keepWeekly: 0 });
    backups.start();
    for (const day of [30, 60]) {
      clock.now = NOW + day * DAY;
      await settle();
    }
    const { backups: all } = await backups.overview();
    await close();
    expect(all.map(({ kind }) => kind)).toEqual(['automatic', 'manual']);
  });

  it('makes none by itself if that is switched off', async () => {
    const { backups, choose, settle, close } = openService();
    await choose({ automatic: false });
    backups.start();
    await settle();
    expect((await backups.overview()).backups).toEqual([]);
    await close();
  });

  it('copies to the chosen folder, also when the disk comes later', async () => {
    const disk = join(root, 'disk');
    mkdirSync(disk);
    const { backups, choose, settle, close } = openService();
    expect(await choose({ destination: join(root, 'missing') })).toBe(
      'folder_missing',
    );
    expect(await choose({ destination: disk })).toBeUndefined();
    rmSync(disk, { recursive: true });
    backups.start();
    await settle();
    let overview = await backups.overview();
    expect(overview.destinationReady).toBe(false);
    expect(overview.backups).toMatchObject([{ local: true, external: false }]);
    expect(overview.history[0]).toMatchObject({
      type: 'copy-failed',
      problem: 'unreachable',
    });
    // The missing disk was not created on this one.
    expect(existsSync(disk)).toBe(false);

    mkdirSync(disk);
    await settle();
    overview = await backups.overview();
    expect(overview.backups).toMatchObject([{ local: true, external: true }]);
    expect(readdirSync(disk)).toEqual([DESTINATION_FOLDER]);
    const id = overview.backups[0]!.id;
    expect(await backups.remove(id)).toBeUndefined();
    expect((await backups.overview()).backups).toEqual([]);
    expect(readdirSync(join(disk, DESTINATION_FOLDER))).toEqual([]);
    await close();
  });

  it.each(['the chosen folder', 'the folder in it'])(
    'copies nothing once %s is a link',
    async (which) => {
      const [disk, elsewhere] = [join(root, 'disk'), join(root, 'elsewhere')];
      mkdirSync(disk);
      mkdirSync(elsewhere);
      const { backups, choose, settle, close } = openService();
      expect(await choose({ destination: disk })).toBeUndefined();
      if (which === 'the folder in it') {
        symlinkSync(elsewhere, join(disk, DESTINATION_FOLDER));
      } else {
        rmSync(disk, { recursive: true });
        symlinkSync(elsewhere, disk);
      }
      backups.start();
      await settle();
      const overview = await backups.overview();
      expect(overview.destinationReady).toBe(false);
      expect(overview.backups).toMatchObject([
        { local: true, external: false },
      ]);
      expect(readdirSync(elsewhere)).toEqual([]);
      await close();
    },
  );

  it('does not take an empty folder for the disk that was there', async () => {
    const left = join(root, 'left');
    mkdirSync(left);
    const { backups, settle, close } = openService();
    writeFileSync(
      join(mac.base, 'backup-destination.json'),
      JSON.stringify({ path: left, otherDisk: true }),
    );
    backups.start();
    await settle();
    const { destinationReady, backups: made } = await backups.overview();
    expect(destinationReady).toBe(false);
    expect(made).toMatchObject([{ local: true, external: false }]);
    expect(readdirSync(left)).toEqual([]);
    await close();
  });

  it('clears away half-written records, and nothing else', async () => {
    const { backups, settle, close } = openService();
    const names = ['backup-history.json.12.tmp', 'restore.json.12.tmp'];
    for (const name of [...names, 'notes.json.12.tmp']) {
      writeFileSync(join(mac.base, name), '{');
    }
    backups.start();
    await settle();
    const rest = readdirSync(mac.base);
    for (const name of names) expect(rest).not.toContain(name);
    expect(rest).toContain('notes.json.12.tmp');
    await close();
  });

  it('reports a failure, and tries again after an hour', async () => {
    const { backups, clock, events, settle, close } = openService();
    mkdirSync(backupsOf(mac));
    chmodSync(backupsOf(mac), 0o500);
    backups.start();
    await settle();
    expect(events).toEqual(['backup-failed']);
    expect(await backups.overview()).toMatchObject({
      failing: true,
      lastSuccessAt: null,
      history: [{ type: 'failed', problem: 'no_access' }],
    });
    chmodSync(backupsOf(mac), 0o700);
    await settle();
    expect(events).toHaveLength(1);
    clock.now += 61 * 60_000;
    await settle();
    expect(events).toEqual(['backup-failed', 'backup-created']);
    expect((await backups.overview()).failing).toBe(false);
    await close();
  });

  it('finds damage, no longer counts it, and uses the other copy', async () => {
    const disk = join(root, 'disk');
    mkdirSync(disk);
    const { backups, choose, settle, restarted, close } = openService();
    await choose({ automatic: false, destination: disk });
    backups.create();
    await settle();
    const id = await onlyId(backups);
    expect(await backups.verify(id)).toBeUndefined();
    writeFileSync(join(backupsOf(mac), id, 'office.db.encrypted'), 'x');
    expect(await backups.verify(id)).toBe('backup_damaged');
    expect(await backups.overview()).toMatchObject({
      lastSuccessAt: null,
      backups: [{ state: 'damaged' }],
    });
    expect(await backups.restore(id)).toBeUndefined();
    await restarted();
    await close();
    expect(mac.look().files).toEqual([CONTENT]);
  });

  it('keeps the present state before it restores', async () => {
    const first = openService();
    await first.choose({ automatic: false });
    first.backups.create();
    await first.settle();
    const id = await onlyId(first.backups);
    addTask(first.storage, 'Later task');
    first.clock.now += 1000;
    expect(await first.backups.restore(id)).toBeUndefined();
    expect(first.backups.create()).toBe('backup_busy');
    await first.restarted();
    expect(mac.look().tasks).toEqual([[TITLE, 'waiting_input']]);

    // And that one brings the later state back.
    const second = openService();
    const { backups, history } = await second.backups.overview();
    expect(history.slice(0, 2).map(({ type }) => type)).toEqual([
      'restored',
      'created',
    ]);
    expect(backups[0]!.kind).toBe('before-restore');
    expect(await second.backups.restore(backups[0]!.id)).toBeUndefined();
    await second.restarted();
    expect(mac.look().tasks.map(([title]) => title)).toEqual([
      TITLE,
      'Later task',
    ]);
  });

  it('keeps the present audit log, also if it is restored twice', async () => {
    const entriesOf = ({ audit }: ReturnType<typeof openService>) =>
      audit.entries().map(({ sequence, at, event }) => {
        const log = event.type === 'backup-restored' ? ` ${event.log}` : '';
        return `${String(sequence)} ${String(at - NOW)} ${event.type}${log}`;
      });
    const first = openService();
    await first.choose({ automatic: false });
    first.backups.create();
    await first.settle();
    const id = await onlyId(first.backups);
    first.clock.now = NOW + 1000;
    first.audit.record({
      type: 'permissions-changed',
      agentId: 'agent-02',
      version: 2,
      added: 1,
      removed: 0,
    });
    expect(await first.backups.restore(id)).toBeUndefined();
    await first.restarted();
    const expected = [
      '1 0 audit-started',
      '2 0 backup-created',
      '3 1000 permissions-changed',
      '4 1000 backup-created',
      '5 1000 backup-restored present',
    ];
    const second = openService();
    expect(entriesOf(second)).toEqual(expected);
    expect(second.audit.entries()[4]?.event).toMatchObject({ backupId: id });
    expect(await second.backups.restore(id)).toBeUndefined();
    await second.restarted();
    const third = openService();
    expect(entriesOf(third)).toEqual([
      ...expected,
      '6 0 backup-created',
      '7 0 backup-restored present',
    ]);
    expect(third.audit.damage()).toEqual({
      changed: 0,
      missing: 0,
      foreign: 0,
      marker: false,
    });
    await third.close();
  });

  it('records what fails, and then restores nothing', async () => {
    const { audit, backups, choose, settle, close } = openService();
    await choose({ automatic: false });
    backups.create();
    await settle();
    const id = await onlyId(backups);
    writeFileSync(join(mac.base, 'backups', id, 'office.db.encrypted'), 'x');
    expect(await backups.verify(id)).toBe('backup_damaged');
    expect(await backups.restore(id)).toBe('backup_damaged');
    expect(await backups.remove(id)).toBeUndefined();
    expect(
      audit
        .entries()
        .slice(2)
        .map(({ event }) => event),
    ).toEqual([
      { type: 'backup-refused', backupId: id, reason: 'damaged' },
      { type: 'restore-failed', backupId: id, reason: 'damaged' },
      { type: 'backup-deleted', backupId: id },
    ]);
    await close();
  });

  it('tests a backup without changing anything', async () => {
    const { audit, backups, choose, settle, close, storage } = openService();
    await choose({ automatic: false });
    backups.create();
    await settle();
    const id = await onlyId(backups);
    writeFileSync(join(mac.base, 'retention.json'), 'synthetic');
    addTask(storage, 'Synthetic later');
    storage.database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const office = () => {
      const rows = storage.database.prepare('SELECT * FROM tasks').all();
      const sessions = storage.database.prepare('SELECT * FROM sessions').all();
      const files = everything(mac.base).filter(
        // The entry of the audit log, and the history.
        ([path]) => !/office\.db$|backup-history\.json$/.test(path!),
      );
      return JSON.stringify([rows, sessions, files, [...mac.store.keys]]);
    };
    const before = office();
    const test = backups.test(id);
    await vi.waitFor(async () => {
      expect((await backups.overview()).job).toBe('test');
    }, 10_000);
    expect(await backups.restore(id)).toBe('backup_busy');
    expect(backups.create()).toBe('backup_busy');
    expect(await test).toBeUndefined();
    expect(office()).toBe(before);
    const last = audit.entries().at(-1)?.event;
    expect(last).toEqual({ type: 'backup-tested', backupId: id });
    expect((await backups.overview()).history[0]).toMatchObject({
      type: 'tested',
      backupAt: NOW,
    });
    expect(await backups.test('../files')).toBe('not_found');
    writeFileSync(join(mac.base, 'backups', id, 'office.db.encrypted'), 'x');
    expect(await backups.test(id)).toBe('backup_damaged');
    expect(audit.entries().at(-1)?.event).toEqual({
      type: 'backup-refused',
      backupId: id,
      reason: 'damaged',
    });
    expect((await backups.overview()).backups[0]?.state).toBe('damaged');
    expect(readdirSync(mac.base).join()).not.toContain('restore-test');
    await close();
  });

  it('clears away a test that was interrupted', async () => {
    const left = join(mac.base, 'restore-test-abc');
    mkdirSync(left);
    const { backups, choose, settle, close } = openService();
    await choose({ automatic: false });
    backups.start();
    await settle();
    await close();
    expect(existsSync(left)).toBe(false);
    expect(mac.look().tasks).toHaveLength(1);
  });

  it('goes on unchanged if the last copy can not be made', async () => {
    const { backups, choose, settle, restarted, close } = openService();
    await choose({ automatic: false });
    backups.create();
    await settle();
    const id = await onlyId(backups);
    expect(await backups.restore(id)).toBeUndefined();
    chmodSync(backupsOf(mac), 0o500);
    await expect(restarted()).rejects.toThrow();
    chmodSync(backupsOf(mac), 0o700);
    await close();
    expect(mac.look().tasks).toEqual([[TITLE, 'queued']]);
    expect(existsSync(join(mac.base, 'restore-staging'))).toBe(false);
  });

  it('refuses names that are no backup', async () => {
    const { backups, close } = openService();
    for (const name of ['..', '../files', 'x', 'office-backup-1']) {
      expect(await backups.verify(name)).toBe('not_found');
      expect(await backups.remove(name)).toBe('not_found');
      expect(await backups.restore(name)).toBe('not_found');
    }
    await close();
  });

  it('shows a backup of another office without opening it', async () => {
    const other = createMac(root);
    const { path, name } = await back(other);
    cpSync(path, join(backupsOf(mac), name), { recursive: true });
    const { backups, close } = openService();
    expect((await backups.overview()).backups).toMatchObject([
      { id: name, state: 'other_key', portable: false },
    ]);
    expect(await backups.restore(name)).toBe('backup_other_key');
    await close();
  });
});

describe('a test restore', () => {
  const left = () =>
    readdirSync(mac.base).filter((name) => name.startsWith('restore-test'));

  it('notices what a check of the parts can’t', async () => {
    const storage = mac.open();
    // A file that the database doesn't know, sealed like a real one.
    const { base, store } = mac;
    const made = await createBackup({
      base,
      storage,
      root: backupsOf(mac),
      kind: 'manual',
      now: NOW,
    });
    const path = join(backupsOf(mac), made.name);
    const { manifest } = made;
    const wrong = {
      ...manifest,
      contents: { ...manifest.contents, tasks: 5 },
    };
    const keys = readKeyFile(join(base, 'database'))!;
    rmSync(join(path, 'manifest.json'));
    await writeManifest(path, wrong, keys, storage.cipher);
    await verifyBackup(path, storage.cipher);
    storage.database.close();
    expect(await problem(testRestore({ base, path, store }))).toBe('damaged');
    expect(left()).toEqual([]);
  });

  it('works with only the recovery key, and adds no key', async () => {
    const recoveryKey = createRecoveryKey();
    const { base, store } = mac;
    const old = await back();
    saveRecoveryKey(join(base, 'database'), store, recoveryKey);
    const { path } = await back(mac, 'manual', NOW + DAY);
    const before = [[...store.keys], everything(base)];
    await testRestore({ base, path, recoveryKey });
    for (const [one, key] of [
      [path, createRecoveryKey()],
      [old.path, recoveryKey],
    ] as const) {
      const wrong = testRestore({ base, path: one, recoveryKey: key });
      expect(await problem(wrong)).toBe('other_key');
    }
    expect([[...store.keys], everything(base)]).toEqual(before);
    expect(left()).toEqual([]);
  });
});

describe('a copy on another disk', () => {
  it('is complete there, or not there', async () => {
    const { path, name } = await back();
    const { cipher, database } = mac.open();
    database.close();
    const disk = join(root, 'disk');
    await copyBackup(path, disk, name, cipher);
    await verifyBackup(join(disk, name), cipher);
    rmSync(join(path, 'settings.encrypted'));
    const empty = join(root, 'empty');
    expect(await problem(copyBackup(path, empty, name, cipher))).toBe(
      'unreachable',
    );
    expect(readdirSync(empty)).toEqual([]);
  });
});
