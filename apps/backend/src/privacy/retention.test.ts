// Deleting by age. It is off until the CEO turns it on, and nothing that is
// still needed may ever go. Synthetic data only, in temporary folders.
import {
  BACKUPS_PATH,
  COPIES_PATH,
  COPIES_PREVIEW_PATH,
  RETENTION_PATH,
  RETENTION_PREVIEW_PATH,
  type BackupKind,
  type CopiesPreview,
  type RetentionPreview,
  type RetentionRules,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackups, type Backups } from '../backups/backups.ts';
import { createBackup } from '../backups/create.ts';
import { DESTINATION_FOLDER } from '../backups/destination.ts';
import { DATABASE_PART } from '../backups/format.ts';
import { prepareRestore, replaceData } from '../backups/restore.ts';
import { createConversationStore } from '../conversations/conversationStore.ts';
import { keepCopy, listCopies, restoreCopy } from '../storage/copies.ts';
import { openDatabase, type Storage } from '../storage/database.ts';
import { NOTHING_TO_STOP } from '../supervision/control.ts';
import { createKeyMemory } from '../storage/keychain.ts';
import { MIGRATIONS } from '../storage/migrations.ts';
import { RETENTION_FILE } from '../storage/restoreJournal.ts';
import { JULIA, openOffice, SOPHIE, WILL } from '../testMission.ts';
import { expectError, ORIGIN, PASSWORD, startTestOffice } from '../testing.ts';
import { createRetention } from './retention.ts';
import { createUpgradeCopies } from './upgradeCopies.ts';

// Many backups are made, which takes long while the computer is busy.
vi.setConfig({ testTimeout: 20_000 });

const DAY = 24 * 60 * 60_000;
const KEEP: RetentionRules = {
  conversations: null,
  work: null,
  activity: null,
  backups: null,
};
const ALL: RetentionRules = {
  conversations: 90,
  work: 90,
  activity: 90,
  backups: 90,
};

let root: string;
let base: string;
let folder: string;
let keys: ReturnType<typeof createKeyMemory>;
let storage: Storage;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'office-test-'));
  base = join(root, 'office');
  folder = join(base, 'database');
  for (const name of ['database', 'files']) {
    mkdirSync(join(base, name), { recursive: true, mode: 0o700 });
  }
  keys = createKeyMemory();
  storage = openDatabase(folder, keys);
});
afterEach(async () => {
  await opened?.stop();
  opened = undefined;
  if (storage.database.isOpen) storage.database.close();
  rmSync(root, { recursive: true });
});
let opened: Backups | undefined;

function ok<Result>(result: Result | string): Result {
  if (typeof result === 'string') throw new Error(result);
  return result;
}

/** An office whose clock a test can move. */
function open() {
  const work = openOffice({ storage });
  const clock = { now: Date.now() };
  const state = { setUp: true };
  const told: string[] = [];
  let halted = 0;
  const problems: string[] = [];
  const backups = createBackups({
    base,
    store: keys,
    storage,
    audit: work.audit,
    live: { publish: () => undefined, add: () => undefined } as never,
    restart: () => undefined,
    isSetUp: () => state.setUp,
    onProblem: (problem) => problems.push(problem),
    now: () => clock.now,
  });
  opened = backups;
  const retention = createRetention({
    base,
    storage,
    audit: work.audit,
    deletion: work.deletion,
    conversations: { tellDeleted: (ids) => told.push(...ids) },
    backups,
    live: { publish: (event) => work.events.push(event) },
    isPaused: () => work.control.paused,
    isSetUp: () => state.setUp,
    onHalted: () => halted++,
    onProblem: (problem) => problems.push(problem),
    now: () => clock.now,
  });
  return {
    ...work,
    backups,
    retention,
    halted: () => halted,
    time: clock,
    state,
    told,
    mistakes: problems,
  };
}
type Office = ReturnType<typeof open>;

const count = (table: string) =>
  Number(
    storage.database.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n,
  );
const deletions = ({ audit }: Office) =>
  audit
    .entries()
    .map(({ event }) => event)
    .filter(({ type }) => /^(data|backup)-deleted$|^retention/.test(type));

async function turnOn(office: Office, rules: RetentionRules) {
  const { digest } = await office.retention.preview(rules);
  return office.retention.activate({ rules, digest });
}
/** One task of an employee, finished now. */
async function finished(office: Office, title = 'Old task') {
  const { id } = office.add({ coordinate: false, title });
  await office.answer('Synthetic result');
  expect(office.of(id).task.state).toBe('completed');
  return id;
}
function talk(at: number, title = 'Old talk') {
  const id = randomUUID();
  const store = createConversationStore(storage, { onProblem: () => {} });
  store.add({ id, agentId: SOPHIE, title, context: '' }, at);
  return id;
}
function asked(at: number, status = 'completed') {
  storage.database
    .prepare(
      `INSERT INTO ai_requests (id, agent_id, purpose, status, started_at,
         ended_at, characters) VALUES (?, ?, 'task', ?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      SOPHIE,
      status,
      at,
      status === 'running' ? null : at + 1,
      status === 'running' ? null : 5,
    );
}
const back = (now: number, kind: BackupKind = 'manual', to = 'backups') =>
  createBackup({ base, storage, root: join(base, to), kind, now });
const backupNames = (at = join(base, 'backups')) => readdirSync(at).toSorted();
const damage = (name: string, at = join(base, 'backups')) => {
  appendFileSync(join(at, name, DATABASE_PART), 'x');
};

describe('deleting by age', () => {
  it('is off until the CEO turns it on', async () => {
    const office = open();
    const { time, retention } = office;
    await finished(office);
    talk(time.now);
    asked(time.now);
    await back(time.now);
    time.now += 5_000 * DAY;
    expect(retention.state()).toEqual({ rules: null });
    await retention.check();
    expect(['tasks', 'conversations', 'ai_requests'].map(count)).toEqual([
      1, 1, 1,
    ]);
    expect(deletions(office)).toEqual([]);
    expect(existsSync(join(base, RETENTION_FILE))).toBe(false);
  });

  it('shows first what would go, and changes nothing by that', async () => {
    const office = open();
    const { time, retention } = office;
    const old = await finished(office);
    const talkId = talk(time.now);
    asked(time.now);
    time.now += 200 * DAY;
    talk(time.now, 'New talk');
    expect(await retention.preview(ALL)).toMatchObject({
      conversations: [{ id: talkId, name: 'Old talk' }],
      tasks: [{ id: old, name: 'Old task' }],
      meetings: [],
      activity: 1,
      backups: [],
      kept: 0,
    });
    // Without a rule, nothing of that kind is in it.
    expect(await retention.preview({ ...KEEP, activity: 90 })).toMatchObject({
      conversations: [],
      tasks: [],
      activity: 1,
    });
    expect(retention.state().rules).toBeNull();
    expect(count('conversations')).toBe(2);
    expect(deletions(office)).toEqual([]);
  });

  it('deletes what was shown at once, and the rest when it is old', async () => {
    const office = open();
    const { time, retention, events, told } = office;
    const old = await finished(office);
    const oldTalk = talk(time.now);
    asked(time.now);
    time.now += 100 * DAY;
    const newTalk = talk(time.now);
    asked(time.now);
    expect(await turnOn(office, ALL)).toBeUndefined();
    expect(retention.state()).toEqual({ rules: ALL });
    expect(count('tasks')).toBe(0);
    expect(told).toEqual([oldTalk]);
    expect(count('ai_requests')).toBe(1);
    expect(events).toContainEqual({
      type: 'deleted',
      taskIds: [old],
      meetingIds: [],
    });
    expect(deletions(office)).toEqual([
      { type: 'retention-enabled', count: 4 },
      { type: 'data-deleted', data: 'conversations', count: 1, automatic: 1 },
      { type: 'data-deleted', data: 'tasks', count: 1, automatic: 1 },
      { type: 'data-deleted', data: 'activity', count: 1, automatic: 1 },
    ]);
    // Every day, as if the office was used.
    for (let day = 0; day < 90; day += 10) {
      await retention.check();
      expect(count('conversations')).toBe(1);
      time.now += 10 * DAY;
    }
    time.now += DAY;
    await retention.check();
    expect(told).toEqual([oldTalk, newTalk]);
    expect(count('conversations') + count('ai_requests')).toBe(0);
    expect(storage.database.prepare('PRAGMA foreign_key_check').all()).toEqual(
      [],
    );
  });

  it('needs a preview of exactly these rules and this data', async () => {
    const office = open();
    const { time, retention } = office;
    const id = talk(time.now);
    time.now += 100 * DAY;
    const { digest } = await retention.preview(ALL);
    const other = { ...ALL, work: null };
    expect(await retention.activate({ rules: other, digest })).toBe('outdated');
    storage.database.exec('UPDATE conversations SET version = 2');
    expect(await retention.activate({ rules: ALL, digest })).toBe('outdated');
    expect(retention.state().rules).toBeNull();
    expect(count('conversations')).toBe(1);
    // Used again in the meantime.
    const again = await retention.preview(ALL);
    storage.database
      .prepare('UPDATE conversations SET updated_at = ? WHERE id = ?')
      .run(time.now, id);
    expect(await retention.activate({ rules: ALL, digest: again.digest })).toBe(
      'outdated',
    );
  });

  it('deletes nothing and stays off if that can’t be recorded', async () => {
    const office = open();
    const { time, retention, audit } = office;
    await finished(office);
    talk(time.now);
    time.now += 100 * DAY;
    const { digest } = await retention.preview(ALL);
    const full = vi.spyOn(audit, 'demand').mockImplementation(() => {
      throw new Error('the disk is full');
    });
    await expect(retention.activate({ rules: ALL, digest })).rejects.toThrow();
    expect(retention.state().rules).toBeNull();
    expect([count('tasks'), count('conversations')]).toEqual([1, 1]);
    full.mockRestore();
    expect(await retention.activate({ rules: ALL, digest })).toBeUndefined();
    // Later too, and then it is tried again.
    talk(time.now);
    time.now += 29 * DAY;
    await retention.check();
    time.now += 29 * DAY;
    await retention.check();
    time.now += 29 * DAY;
    await retention.check();
    time.now += 10 * DAY;
    const again = vi.spyOn(audit, 'demand').mockImplementation(() => {
      throw new Error('the disk is full');
    });
    await expect(retention.check()).rejects.toThrow();
    expect(count('conversations')).toBe(1);
    again.mockRestore();
    await retention.check();
    expect(count('conversations')).toBe(0);
  });

  it('can be turned off at any time', async () => {
    const office = open();
    const { time, retention } = office;
    await turnOn(office, ALL);
    talk(time.now);
    retention.turnOff();
    retention.turnOff();
    time.now += 20 * DAY;
    await retention.check();
    expect(retention.state().rules).toBeNull();
    expect(deletions(office)).toEqual([
      { type: 'retention-enabled', count: 4 },
      { type: 'retention-disabled' },
    ]);
  });
});

describe('what is still needed', () => {
  const later = async (office: Office) => {
    office.time.now += 400 * DAY;
    expect(await turnOn(office, ALL)).toBeUndefined();
  };
  const addMeeting = (
    { meetings }: Office,
    taskId: string | null,
    end = true,
  ) => {
    const id = randomUUID();
    ok(
      meetings.add({
        id,
        title: 'Synthetic meeting',
        purpose: '',
        agenda: ['Point'],
        participants: [SOPHIE, WILL],
        taskId,
        language: 'en-GB',
      }),
    );
    if (end) ok(meetings.cancel(id));
    return id;
  };

  it('is every draft, waiting or running task with its mission', async () => {
    const office = open();
    const draft = office.add({ coordinate: false, start: false });
    const { id } = await office.divided();
    await later(office);
    expect(count('tasks')).toBe(4);
    expect(office.of(draft.id).task.state).toBe('draft');
    expect(['running', 'waiting_dependency', 'queued']).toContain(
      office.of(id).task.state,
    );
  });

  it('is an old meeting about a task that is still open', async () => {
    const office = open();
    const { id } = office.add({ coordinate: false, start: false });
    addMeeting(office, id);
    await later(office);
    expect([count('tasks'), count('meetings')]).toEqual([1, 1]);
  });

  it('is a finished task with a meeting that is not over', async () => {
    const office = open();
    const id = await finished(office);
    addMeeting(office, id, false);
    await later(office);
    expect([count('tasks'), count('meetings')]).toEqual([1, 1]);
  });

  it('is a meeting from which an open task was made', async () => {
    const office = open();
    const meetingId = addMeeting(office, null);
    const { id } = office.add({ coordinate: false, start: false });
    storage.database
      .prepare(
        'INSERT INTO meeting_tasks (meeting_id, position, task_id, created_at) VALUES (?, 0, ?, 1)',
      )
      .run(meetingId, id);
    await later(office);
    expect([count('tasks'), count('meetings')]).toEqual([1, 1]);
  });

  it('is not an old mission that is over, with the meeting about it', async () => {
    const office = open();
    const { id } = await office.divided([
      [WILL, 'Budget'],
      [JULIA, 'Phrases'],
    ]);
    office.tasks.cancel(id);
    addMeeting(office, null);
    await later(office);
    expect([count('tasks'), count('meetings')]).toEqual([0, 0]);
  });

  it('is every memory and file, for exactly the same employees', async () => {
    const office = open();
    const memory = ok(
      office.memories.add({
        id: randomUUID(),
        kind: 'fact',
        text: 'Synthetic memory',
        audience: { type: 'private', agentId: WILL },
      }),
    );
    const input = office.keep('Synthetic input');
    const withResult = await finished(office, 'With a result');
    const saved = ok(
      office.files.addResult({
        id: randomUUID(),
        taskId: withResult,
        attempt: 1,
        path: 'result.md',
      }),
    );
    const other = office.add({
      assigneeId: WILL,
      coordinate: false,
      files: [input],
    });
    await office.answer('Synthetic result');
    storage.database
      .prepare(
        `UPDATE memories SET origin = 'suggestion', suggested_by = ?,
           source = 'task', task_id = ?, model = 'test:1', simulated = 1`,
      )
      .run(SOPHIE, other.id);
    const may = () =>
      [SOPHIE, WILL, JULIA].map((agentId) => [
        office.memories.mayUseAll(agentId, [memory.id]),
        ...[input, saved.id].map((one) =>
          office.reader.mayReadAll({ agentId, workId: randomUUID() }, [one]),
        ),
      ]);
    const before = may();
    const files = office.files.find(saved.id);
    office.time.now += 400 * DAY;
    expect(await office.retention.preview(ALL)).toMatchObject({
      tasks: [{ id: other.id }],
      kept: 1,
    });
    expect(await turnOn(office, ALL)).toBeUndefined();
    expect(may()).toEqual(before);
    expect(office.files.find(saved.id)).toEqual(files);
    expect(office.of(withResult).task.state).toBe('completed');
    expect(office.memories.list().memories[0]?.suggested?.source).toEqual({
      type: 'task',
      taskId: null,
    });
    expect(office.kept.contents.size).toBe(2);
  });

  it('is a conversation that is answered, and a request that runs', async () => {
    const office = open();
    const id = talk(office.time.now);
    asked(office.time.now, 'running');
    storage.database
      .prepare(
        `INSERT INTO conversation_turns (id, conversation_id, agent_id, usual,
           state, memories, created_at) VALUES (1, ?, ?, 'en', 'running', 0, 1)`,
      )
      .run(id, SOPHIE);
    await later(office);
    expect([count('conversations'), count('ai_requests')]).toEqual([1, 1]);
  });
});

describe('the office doesn’t delete by itself', () => {
  it('during a pause, before a password exists, or beside a backup', async () => {
    const office = open();
    const { time, retention, control, state, backups } = office;
    await turnOn(office, { ...KEEP, conversations: 30 });
    talk(time.now - 31 * DAY);
    control.paused = true;
    await retention.check();
    control.paused = false;
    state.setUp = false;
    await retention.check();
    state.setUp = true;
    let release = () => {};
    const other = backups.exclusively(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    await retention.check();
    expect(count('conversations')).toBe(1);
    const { digest } = await retention.preview(ALL);
    expect(await retention.activate({ rules: ALL, digest })).toBe(
      'backup_busy',
    );
    release();
    await other;
    await retention.check();
    expect(count('conversations')).toBe(0);
  });

  it('after a long time, or with a clock that is far ahead', async () => {
    const office = open();
    const { time, retention } = office;
    await turnOn(office, ALL);
    talk(time.now);
    time.now += 2_000 * DAY;
    await retention.check();
    expect(count('conversations')).toBe(1);
    expect(retention.state().rules).toBeNull();
    expect(deletions(office).at(-1)).toEqual({
      type: 'retention-disabled',
      reason: 'clock_changed',
    });
  });

  it('with a clock that is behind', async () => {
    const office = open();
    const { time, retention } = office;
    await turnOn(office, ALL);
    talk(time.now);
    time.now -= 1_000 * DAY;
    await retention.check();
    expect(count('conversations')).toBe(1);
    expect(retention.state().rules).toEqual(ALL);
  });

  it('with rules that nobody has confirmed', async () => {
    const office = open();
    const { retention, time } = office;
    const path = join(base, RETENTION_FILE);
    await turnOn(office, ALL);
    talk(time.now - 300 * DAY);
    const sealed = readFileSync(path, 'utf8');
    expect(Buffer.from(sealed, 'base64').toString()).not.toContain('work');
    expect(statSync(path).mode & 0o777).toBe(0o600);
    const other = openDatabase(
      mkdtempSync(join(root, 'other-')),
      createKeyMemory(),
    );
    const rules = JSON.stringify({ rules: ALL, seenAt: time.now });
    for (const content of [
      rules,
      '',
      `${sealed.slice(0, 60)}${sealed[60] === 'A' ? 'B' : 'A'}${sealed.slice(61)}`,
      other.cipher.seal(['retention', 'rules'], rules).toString('base64'),
      storage.cipher.seal(['other', 'place'], rules).toString('base64'),
    ]) {
      writeFileSync(path, content);
      expect(retention.state().rules).toBeNull();
      await retention.check();
    }
    other.database.close();
    expect(count('conversations')).toBe(1);
  });
});

describe('old backups', () => {
  const rules = { ...KEEP, backups: 30 } as const;

  it('go, but never the newest three complete ones', async () => {
    const office = open();
    const { time, retention } = office;
    const start = time.now;
    const names: string[] = [];
    for (const [age, kind] of [
      [500, 'manual'],
      [400, 'before-restore'],
      [300, 'automatic'],
      [200, 'manual'],
      [100, 'manual'],
    ] as const) {
      names.push((await back(start - age * DAY, kind)).name);
    }
    const preview = await retention.preview(rules);
    expect(preview.backups.map(({ id }) => id)).toEqual([names[1], names[0]]);
    expect(await turnOn(office, rules)).toBeUndefined();
    expect(backupNames()).toEqual(names.slice(2).toSorted());
    expect(deletions(office).slice(1)).toEqual(
      [names[1], names[0]].map((backupId) => ({
        type: 'backup-deleted',
        backupId,
      })),
    );
    // New ones make room, and a young one never goes.
    for (const age of [3, 2, 1]) await back(start - age * DAY);
    await retention.check();
    expect(backupNames()).toHaveLength(3);
    for (let n = 0; n < 3; n++) await back(start + n * 1_000);
    await retention.check();
    expect(backupNames()).toHaveLength(6);
  });

  it('all stay if the newest one can’t be used', async () => {
    const office = open();
    const { time, retention, backups } = office;
    const made = [];
    for (const age of [500, 400, 300, 200]) {
      made.push(await back(time.now - age * DAY));
    }
    const newest = made.at(-1)!.name;
    const { digest } = await retention.preview(rules);
    damage(newest);
    expect(await retention.activate({ rules, digest })).toBeUndefined();
    expect(backupNames()).toHaveLength(4);
    expect((await backups.overview()).history[0]).toMatchObject({
      type: 'verify-failed',
      problem: 'damaged',
    });
    // Now it is known, so it doesn't count as one of the newest.
    await back(time.now - 100 * DAY);
    await retention.check();
    expect(backupNames()).toHaveLength(4);
    expect(backupNames()).toContain(newest);
  });

  it('are found in the other folder too', async () => {
    const office = open();
    const { time, backups, retention } = office;
    const disk = join(root, 'disk');
    mkdirSync(disk);
    for (const age of [500, 400, 300, 200]) {
      await back(time.now - age * DAY);
    }
    expect(
      await backups.choose({
        automatic: false,
        frequency: 'daily',
        keepDaily: 7,
        keepWeekly: 4,
        destination: disk,
      }),
    ).toBeUndefined();
    await vi.waitFor(() => {
      expect(readdirSync(join(disk, DESTINATION_FOLDER))).toHaveLength(1);
    });
    const outside = join(disk, DESTINATION_FOLDER);
    const old = await createBackup({
      base,
      storage,
      root: outside,
      kind: 'manual',
      now: time.now - 600 * DAY,
    });
    // Only two are there, so both belong to the newest three.
    await vi.waitFor(async () => {
      expect(await turnOn(office, rules)).toBeUndefined();
    });
    expect(backupNames()).toHaveLength(3);
    expect(readdirSync(outside)).toContain(old.name);
    for (const age of [90, 80]) {
      await createBackup({
        base,
        storage,
        root: outside,
        kind: 'manual',
        now: time.now - age * DAY,
      });
    }
    await retention.check();
    expect(readdirSync(outside)).toHaveLength(3);
    expect(readdirSync(outside)).not.toContain(old.name);
  });

  it('stop going in the middle when the office is paused', async () => {
    const office = open();
    const { time, retention, control, audit, halted } = office;
    for (const age of [600, 500, 400, 300, 200, 100]) {
      await back(time.now - age * DAY);
    }
    const { digest } = await retention.preview(rules);
    expect(retention.stops()).toEqual(NOTHING_TO_STOP);
    audit.onChange(() => {
      if (halted() > 0 || deletions(office).length !== 2) return;
      control.paused = true;
      retention.halt();
      expect(retention.stops()).toMatchObject({ pending: 1, stopped: 0 });
    });
    expect(await retention.activate({ rules, digest })).toBeUndefined();
    // One was already gone, and none followed.
    expect(backupNames()).toHaveLength(5);
    expect(halted()).toBe(1);
    expect(retention.stops()).toEqual({
      stopped: 1,
      pending: 0,
      unconfirmed: false,
    });
    expect(await retention.activate({ rules, digest })).toBe('office_paused');
    await retention.check();
    expect(backupNames()).toHaveLength(5);
    control.paused = false;
    await retention.check();
    expect(backupNames()).toHaveLength(3);
  });

  it('are not certain if they fail while they are stopped', async () => {
    const office = open();
    const { time, retention, backups, control } = office;
    for (const age of [500, 400, 300, 200]) {
      await back(time.now - age * DAY);
    }
    expect(await turnOn(office, { ...KEEP, work: 30 })).toBeUndefined();
    vi.spyOn(backups, 'removeOlder').mockImplementationOnce(() => {
      control.paused = true;
      retention.halt();
      return Promise.reject(new Error('the disk is gone'));
    });
    await expect(retention.check()).rejects.toThrow();
    expect(retention.stops()).toMatchObject({ stopped: 0, unconfirmed: true });
  });

  it('are tried again after a failure, and the rules stay', async () => {
    const office = open();
    const { time, retention, backups, mistakes } = office;
    for (const age of [500, 400, 300, 200]) {
      await back(time.now - age * DAY);
    }
    const broken = vi
      .spyOn(backups, 'removeOlder')
      .mockRejectedValueOnce(new Error('the disk is gone'));
    expect(await turnOn(office, rules)).toBeUndefined();
    expect(mistakes).toHaveLength(1);
    expect(backupNames()).toHaveLength(4);
    broken.mockRestore();
    await retention.check();
    expect(backupNames()).toHaveLength(3);
  });
});

describe('after going back to older data', () => {
  it.each([false, true])(
    'from a backup it is off (present data kept: %s)',
    async (keepAside) => {
      const office = open();
      const { time } = office;
      talk(time.now - 300 * DAY);
      const early = await back(time.now);
      await turnOn(office, ALL);
      expect(count('conversations')).toBe(0);
      // Made while it was on, and that is not in it.
      const made = await back(time.now + 1_000);
      for (const { name } of [made, early]) {
        await office.backups.stop();
        if (storage.database.isOpen) storage.database.close();
        const prepared = await prepareRestore({
          base,
          path: join(base, 'backups', name),
          store: keys,
        });
        replaceData(base, prepared, {
          keepAside,
          now: time.now + Number(name === early.name),
        });
        expect(existsSync(join(base, RETENTION_FILE))).toBe(false);
      }
      storage = openDatabase(folder, keys);
      const next = open();
      expect(next.retention.state().rules).toBeNull();
      await next.retention.check();
      expect(count('conversations')).toBe(1);
    },
  );

  it('from a copy of before an upgrade it is off', async () => {
    const office = open();
    await turnOn(office, ALL);
    keepCopy(storage.database, folder, MIGRATIONS.length, storage.cipher);
    await office.backups.stop();
    storage.database.close();
    const [copy] = listCopies(folder);
    restoreCopy(folder, copy!, storage.cipher);
    expect(existsSync(join(base, RETENTION_FILE))).toBe(false);
    storage = openDatabase(folder, keys);
  });
});

describe('copies from before upgrades', () => {
  const audit = { record: vi.fn(), demand: vi.fn() };
  beforeEach(() => audit.record.mockClear());
  const copies = () =>
    createUpgradeCopies({
      folder,
      cipher: storage.cipher,
      audit: audit,
    });
  const make = (version: number, daysAgo: number) => {
    const name = `office-version-${String(version)}.db`;
    const path = join(folder, `${name}.encrypted`);
    writeFileSync(
      path,
      storage.cipher.sealFile(name, Buffer.from('Synthetic copy')),
    );
    const at = new Date(Date.now() - daysAgo * DAY);
    utimesSync(path, at, at);
    return name;
  };
  const names = (list: CopiesPreview['old']) => list.map(({ name }) => name);

  it('go only after a preview, and the newest two stay', () => {
    for (const version of [3, 9, 10, 11]) make(version, 20 - version);
    const preview = copies().preview();
    expect(names(preview.old)).toEqual([
      'office-version-9.db',
      'office-version-3.db',
    ]);
    expect(names(preview.kept)).toEqual([
      'office-version-11.db',
      'office-version-10.db',
    ]);
    expect(listCopies(folder)).toHaveLength(4);
    expect(copies().delete({ digest: 'other' })).toBe('outdated');
    make(12, 0);
    expect(copies().delete(preview)).toBe('outdated');
    expect(listCopies(folder)).toHaveLength(5);
    expect(copies().delete(copies().preview())).toBeUndefined();
    expect(listCopies(folder)).toEqual([
      'office-version-11.db',
      'office-version-12.db',
    ]);
    expect(audit.record).toHaveBeenCalledExactlyOnceWith({
      type: 'copies-deleted',
      count: 3,
    });
    expect(copies().delete(copies().preview())).toBe('not_found');
  });

  it('that were written last stay too, whatever their number', () => {
    for (const [version, age] of [
      [5, 1],
      [6, 2],
      [7, 30],
      [8, 20],
      [9, 10],
    ] as const) {
      make(version, age);
    }
    const { old, kept } = copies().preview();
    expect(names(old)).toEqual(['office-version-7.db']);
    expect(kept).toHaveLength(4);
  });

  it('are left alone if they can’t be opened or were put aside', () => {
    for (const version of [1, 2, 3, 4]) make(version, 10 - version);
    writeFileSync(
      join(folder, 'office-version-4.db.encrypted'),
      'Synthetic damage',
    );
    const aside = 'office-replaced-20300101000000000.db';
    writeFileSync(
      join(folder, `${aside}.encrypted`),
      storage.cipher.sealFile(aside, Buffer.from('Synthetic')),
    );
    const preview = copies().preview();
    expect(preview.unreadable).toBe(1);
    // The damaged one is newer, but nobody could go back to it.
    expect(names(preview.kept)).toEqual([
      'office-version-3.db',
      'office-version-2.db',
    ]);
    expect(copies().delete(preview)).toBeUndefined();
    expect(listCopies(folder)).toEqual([
      aside,
      'office-version-2.db',
      'office-version-3.db',
      'office-version-4.db',
    ]);
  });
});

describe('only the CEO', () => {
  type Running = Awaited<ReturnType<typeof startTestOffice>>;
  let office: Running;
  let ceo: Record<string, string>;
  beforeEach(async () => {
    office = await startTestOffice({
      storage,
      backups: { base, store: keys, restart: () => undefined },
    });
    ceo = await office.setUp();
  });
  afterEach(async () => {
    await office.stop();
  });
  const call = (method: string, headers: Record<string, string>) =>
    fetch(office.baseUrl + RETENTION_PATH, {
      method,
      headers: { origin: ORIGIN, ...headers },
    });
  const rules = async () =>
    ((await (await call('GET', ceo)).json()) as { rules: unknown }).rules;

  it('turns it on, with the password and a true preview', async () => {
    talk(Date.now() - 300 * DAY);
    const response = await office.post(RETENTION_PREVIEW_PATH, ALL, ceo);
    const { digest, conversations } =
      (await response.json()) as RetentionPreview;
    expect(conversations).toHaveLength(1);
    const body = { rules: ALL, digest, password: PASSWORD };
    for (const [headers, status, error] of [
      [{}, 401, 'not_authenticated'],
      [{ cookie: ceo.cookie! }, 403, 'csrf_failed'],
      [{ ...ceo, origin: 'http://evil.example' }, 403, 'forbidden_origin'],
    ] as const) {
      for (const path of [
        RETENTION_PATH,
        RETENTION_PREVIEW_PATH,
        COPIES_PATH,
        COPIES_PREVIEW_PATH,
      ]) {
        await expectError(
          await office.post(path, body, headers),
          status,
          error,
        );
      }
    }
    await expectError(
      await office.post(
        RETENTION_PATH,
        { ...body, password: 'not the phrase' },
        ceo,
      ),
      401,
      'invalid_password',
    );
    await expectError(
      await office.post(RETENTION_PATH, { ...body, digest: 'other' }, ceo),
      409,
      'outdated',
    );
    expect(await rules()).toBeNull();
    expect(count('conversations')).toBe(1);
    expect((await office.post(RETENTION_PATH, body, ceo)).status).toBe(204);
    expect(await rules()).toEqual(ALL);
    expect(count('conversations')).toBe(0);

    await expectError(await call('DELETE', {}), 401, 'not_authenticated');
    await expectError(
      await call('DELETE', { cookie: ceo.cookie! }),
      403,
      'csrf_failed',
    );
    expect(await rules()).toEqual(ALL);
    expect((await call('DELETE', ceo)).status).toBe(204);
    expect(await rules()).toBeNull();
  });

  it.each([
    ['nothing', []],
    ['no rule at all', KEEP],
    ['fewer days than allowed', { ...ALL, work: 1 }],
    ['a rule that doesn’t exist', { ...ALL, memories: 90 }],
    ['a missing rule', { work: 90 }],
  ])('can’t ask for %s', async (_name, wrong) => {
    await expectError(
      await office.post(RETENTION_PREVIEW_PATH, wrong, ceo),
      400,
      'invalid_request',
    );
    await expectError(
      await office.post(
        RETENTION_PATH,
        { rules: wrong, digest: 'one', password: PASSWORD },
        ceo,
      ),
      400,
      'invalid_request',
    );
  });

  it('deletes copies, with the password', async () => {
    for (const version of [1, 2, 3]) {
      const name = `office-version-${String(version)}.db`;
      writeFileSync(
        join(folder, `${name}.encrypted`),
        storage.cipher.sealFile(name, Buffer.from('Synthetic')),
      );
    }
    const preview = await office.post(COPIES_PREVIEW_PATH, {}, ceo);
    const { digest } = (await preview.json()) as CopiesPreview;
    await expectError(
      await office.post(COPIES_PATH, { digest, password: 'wrong' }, ceo),
      401,
      'invalid_password',
    );
    await expectError(
      await office.post(
        COPIES_PATH,
        { digest, password: PASSWORD, names: ['office.db'] },
        ceo,
      ),
      400,
      'invalid_request',
    );
    expect(listCopies(folder)).toHaveLength(3);
    const body = { digest, password: PASSWORD };
    expect((await office.post(COPIES_PATH, body, ceo)).status).toBe(204);
    expect(listCopies(folder)).toHaveLength(2);
    // Backups are something else.
    const overview = await fetch(office.baseUrl + BACKUPS_PATH, {
      headers: ceo,
    });
    expect(overview.status).toBe(200);
  });
});
