import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestStorage } from '../testing.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { createAudit } from './audit.ts';
import { carryAudit, carryIntoCopy } from './carry.ts';
import type { AuditEvent, KeptLog } from './events.ts';

const START = Date.UTC(2030, 0, 1);
const MINUTE = 60_000;
const WRONG: AuditEvent = {
  type: 'sign-in-refused',
  reason: 'invalid_password',
};
const SIGNED_IN: AuditEvent = { type: 'signed-in' };
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const refusal = (task: number): AuditEvent => ({
  type: 'tool-refused',
  agentId: 'agent-02',
  reason: 'out_of_scope',
  tool: 'file.read',
  taskId: id(task),
});

const breakLog = (database: DatabaseSync) => {
  database.exec(
    `CREATE TEMP TRIGGER full BEFORE INSERT ON main.audit_events
     BEGIN SELECT RAISE(ABORT, 'full'); END`,
  );
};
const repairLog = (database: DatabaseSync) => {
  database.exec('DROP TRIGGER temp.full');
};

let storage: Storage;
let problems: string[];
let audit: ReturnType<typeof createAudit>;
beforeEach(() => {
  vi.useFakeTimers({
    now: START,
    toFake: [
      'Date',
      'setTimeout',
      'setInterval',
      'clearTimeout',
      'clearInterval',
    ],
  });
  storage = openTestStorage();
  problems = [];
  audit = createAudit({
    storage,
    onProblem: (problem) => problems.push(problem),
  });
  audit.start();
});
afterEach(() => {
  audit.stop();
  storage.database.close();
  vi.useRealTimers();
});

/** Without the first one, which every log has. */
const recorded = () =>
  audit
    .entries()
    .slice(1)
    .map(({ event }) => event);

describe('the same refusal again and again', () => {
  it('is an entry at once, and then counted for ten minutes', () => {
    for (let count = 0; count < 500; count++) audit.record(WRONG);
    expect(recorded()).toEqual([WRONG]);
    vi.advanceTimersByTime(10 * MINUTE);
    expect(recorded()).toEqual([WRONG, { ...WRONG, count: 499 }]);
    // Then it begins again.
    audit.record(WRONG);
    expect(recorded()).toHaveLength(3);
    vi.advanceTimersByTime(10 * MINUTE);
    expect(recorded()).toHaveLength(3);
  });

  it('is counted apart for each task and reason', () => {
    for (const one of [1, 2, 1, 2, 2]) audit.record(refusal(one));
    vi.advanceTimersByTime(10 * MINUTE);
    expect(recorded()).toEqual([
      refusal(1),
      refusal(2),
      { ...refusal(1), count: 1 },
      { ...refusal(2), count: 2 },
    ]);
  });

  it('is complete before the sign-in that follows, and at the end', () => {
    for (let count = 0; count < 3; count++) audit.record(WRONG);
    audit.record(SIGNED_IN);
    expect(recorded()).toEqual([WRONG, { ...WRONG, count: 2 }, SIGNED_IN]);
    audit.record(WRONG);
    audit.record(WRONG);
    audit.stop();
    expect(recorded().slice(3)).toEqual([WRONG, { ...WRONG, count: 1 }]);
  });

  it('can not fill the log with details that always change', () => {
    for (let task = 1; task <= 5_000; task++) audit.record(refusal(task));
    audit.stop();
    const entries = recorded();
    expect(entries).toHaveLength(202);
    expect(entries.at(-1)).toEqual({
      type: 'tool-refused',
      agentId: 'agent-02',
      reason: 'out_of_scope',
      count: 4_799,
    });
  });
});

describe('if nothing can be saved', () => {
  it('nobody has to wait or fails, and everything follows later', () => {
    breakLog(storage.database);
    audit.record(SIGNED_IN);
    vi.advanceTimersByTime(1_000);
    audit.record({ type: 'office-paused' });
    expect(problems).toEqual([
      'Entries can not be saved. It is tried again every minute',
    ]);
    vi.advanceTimersByTime(3 * MINUTE);
    expect(problems).toHaveLength(1);
    repairLog(storage.database);
    vi.advanceTimersByTime(MINUTE);
    expect(problems.at(-1)).toBe('Entries are saved again');
    expect(audit.entries().slice(1)).toMatchObject([
      { event: { type: 'audit-interrupted', count: 0 } },
      { at: START, event: SIGNED_IN },
      { at: START + 1_000, event: { type: 'office-paused' } },
    ]);
  });

  it('a blocked database is not asked again for every entry', () => {
    breakLog(storage.database);
    const exec = vi.spyOn(storage.database, 'exec');
    for (let count = 0; count < 50; count++) audit.record(SIGNED_IN);
    expect(
      exec.mock.calls.filter(([sql]) => sql.startsWith('BEGIN')),
    ).toHaveLength(1);
    exec.mockRestore();
    repairLog(storage.database);
  });

  it('only so much waits, and the log says how much was lost', () => {
    breakLog(storage.database);
    for (let count = 0; count < 520; count++) audit.record(SIGNED_IN);
    repairLog(storage.database);
    vi.advanceTimersByTime(MINUTE);
    const entries = recorded();
    expect(entries[0]).toEqual({ type: 'audit-interrupted', count: 20 });
    expect(entries).toHaveLength(501);
  });

  it('says at the end what is lost for good', () => {
    breakLog(storage.database);
    audit.record(SIGNED_IN);
    audit.record(WRONG);
    audit.stop();
    expect(problems.at(-1)).toBe('2 entries could not be saved');
  });

  it('whatever needs an entry does not happen', () => {
    breakLog(storage.database);
    expect(() => {
      inTransaction(storage.database, () => {
        storage.database.exec('DELETE FROM task_files');
        audit.demand(SIGNED_IN);
      });
    }).toThrow('full');
    expect(problems).toEqual([
      'An entry can not be saved, so nothing was changed',
    ]);
    expect(storage.database.isTransaction).toBe(false);
  });

  it('never shows or keeps something that is not allowed', () => {
    const secret = ['synthetic', 'hunter2'].join('-');
    audit.record({ type: 'sign-in-refused', reason: secret });
    audit.record({ ...SIGNED_IN, password: secret } as AuditEvent);
    audit.record(SIGNED_IN);
    expect(problems.join()).not.toContain('hunter2');
    expect(recorded()).toEqual([
      { type: 'audit-interrupted', count: 1 },
      { type: 'audit-interrupted', count: 1 },
      SIGNED_IN,
    ]);
  });
});

describe('inside of something larger', () => {
  it('a failed entry undoes only itself', () => {
    const { database } = storage;
    inTransaction(database, () => {
      database.exec('UPDATE agents SET active = 0 WHERE 0');
      database.exec(
        `CREATE TEMP TRIGGER half BEFORE UPDATE ON main.audit_state
         BEGIN SELECT RAISE(ABORT, 'half'); END`,
      );
      expect(() => {
        audit.append(SIGNED_IN);
      }).toThrow('half');
      database.exec('DROP TRIGGER temp.half');
    });
    expect(recorded()).toEqual([]);
    expect(audit.damage()).toMatchObject({ missing: 0, foreign: 0 });
  });

  it('what has happened stays recorded if the rest is undone', async () => {
    expect(() =>
      inTransaction(storage.database, () => {
        audit.record(SIGNED_IN);
        throw new Error('undone');
      }),
    ).toThrow('undone');
    expect(recorded()).toEqual([]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(recorded()).toEqual([SIGNED_IN]);
  });

  it('nothing is saved before this is certainly the only office', () => {
    const second = createAudit({ storage });
    second.record(SIGNED_IN);
    expect(recorded()).toEqual([]);
    second.start();
    expect(recorded()).toEqual([SIGNED_IN]);
    second.stop();
  });
});

describe('when older data come back', () => {
  const eventFor = (log: KeptLog): AuditEvent => ({
    type: 'backup-restored',
    log,
  });
  /** The database as it is now, as a backup would keep it. */
  const copy = (): Storage => {
    const other = openTestStorage();
    for (const table of ['audit_events', 'audit_state']) {
      other.database.exec(`DELETE FROM ${table}`);
      for (const row of storage.database
        .prepare(`SELECT * FROM ${table}`)
        .all()) {
        const values = Object.values(row);
        other.database
          .prepare(
            `INSERT INTO ${table} VALUES (${values.map(() => '?').join()})`,
          )
          .run(...values);
      }
    }
    return { database: other.database, cipher: storage.cipher };
  };
  const entriesOf = (one: Storage) =>
    createAudit({ storage: one })
      .entries()
      .map(({ event }) => event);
  const damageOf = (one: Storage) => createAudit({ storage: one }).damage();
  const NONE = { changed: 0, missing: 0, foreign: 0, marker: false };

  it('the present log goes on in them', () => {
    audit.record(SIGNED_IN);
    const older = copy();
    audit.record({ type: 'signed-out' });
    const before = audit.entries();
    expect(carryAudit(storage, older, eventFor)).toBe('present');
    const after = createAudit({ storage: older });
    expect(after.entries().slice(0, -1)).toEqual(before);
    expect(after.entries().at(-1)?.event).toEqual(eventFor('present'));
    expect(after.damage()).toEqual(NONE);
    older.database.close();
  });

  it("entries that are older than 90 days don't come back", () => {
    audit.record(SIGNED_IN);
    const older = copy();
    vi.setSystemTime(START + 91 * 24 * 60 * MINUTE);
    audit.record({ type: 'signed-out' });
    carryAudit(storage, older, eventFor);
    expect(entriesOf(older)).toEqual([
      { type: 'signed-out' },
      eventFor('present'),
    ]);
    expect(damageOf(older)).toEqual(NONE);
    older.database.close();
  });

  it('nothing is lost if the present log was the older one', () => {
    const present = copy();
    audit.record(SIGNED_IN);
    createAudit({ storage: present }).append({ type: 'office-paused' });
    // Now the backup knows something that the present data don't.
    expect(carryAudit(present, storage, eventFor)).toBe('joined');
    expect(entriesOf(storage)).toEqual([
      { type: 'audit-started' },
      SIGNED_IN,
      { type: 'office-paused' },
      eventFor('joined'),
    ]);
    expect(damageOf(storage)).toEqual(NONE);
    present.database.close();
  });

  it('damage is not repaired by it', () => {
    audit.record(SIGNED_IN);
    audit.record({ type: 'signed-out' });
    const older = copy();
    storage.database.exec('DELETE FROM audit_events WHERE sequence = 2');
    carryAudit(storage, older, eventFor);
    expect(entriesOf(older)).toContainEqual({
      type: 'audit-damaged',
      changed: 0,
      missing: 1,
      foreign: 0,
      marker: 0,
    });
    older.database.close();
  });

  it('logs of two offices are never mixed', () => {
    audit.record(SIGNED_IN);
    const other = openTestStorage();
    const own = { ...other, cipher: { ...other.cipher, keyId: 'other' } };
    expect(carryAudit(storage, own, eventFor)).toBe('restored');
    expect(entriesOf(own)).toEqual([eventFor('restored')]);
    other.database.close();
  });

  it('they can be restored although the present log is broken', () => {
    audit.record(SIGNED_IN);
    const older = copy();
    storage.database.exec('DROP TABLE audit_state');
    const said: string[] = [];
    const onProblem = (problem: string) => said.push(problem);
    expect(carryAudit(storage, older, eventFor, { onProblem })).toBe(
      'restored',
    );
    expect(said).toHaveLength(1);
    expect(entriesOf(older)).toEqual([
      { type: 'audit-started' },
      SIGNED_IN,
      eventFor('restored'),
    ]);
    older.database.close();
  });

  it('a copy from before there was a log stays as it was', () => {
    expect(carryIntoCopy(':memory:', ':memory:', storage.cipher)).toBe(
      undefined,
    );
  });
});
