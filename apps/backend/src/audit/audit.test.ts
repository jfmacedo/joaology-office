import type { SQLInputValue } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestStorage, startTestOffice } from '../testing.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { AUDIT_RETENTION, createAudit } from './audit.ts';
import { readAuditEvent, type AuditEvent } from './events.ts';
import { processorTime } from '../testTime.ts';

const DAY = 24 * 60 * 60_000;
const START = Date.UTC(2030, 0, 1);
const ID = '00000000-0000-4000-8000-000000000001';
const NO_DAMAGE = { changed: 0, missing: 0, foreign: 0, marker: false };
const REFUSED: AuditEvent = { type: 'sign-in-refused', reason: 'no_task' };

let storage: Storage;
let clock: number;
let problems: string[];
let audit: ReturnType<typeof createAudit>;

beforeEach(() => {
  storage = openTestStorage();
  clock = START;
  problems = [];
  audit = open();
});
afterEach(() => {
  storage.database.close();
});

const open = () =>
  createAudit({
    storage,
    now: () => clock,
    onProblem: (problem) => problems.push(problem),
  });

/** One entry each day, numbered by its version. */
const fill = (count: number) => {
  for (let version = 1; version <= count; version++) {
    audit.append({ type: 'profile-changed', agentId: 'agent-02', version });
    clock += DAY;
  }
};
const run = (sql: string, ...values: SQLInputValue[]) =>
  storage.database.prepare(sql).run(...values);
const sequences = () => audit.entries().map(({ sequence }) => sequence);
const marker = () =>
  storage.database.prepare('SELECT content FROM audit_state').get()!
    .content as Uint8Array;
const lastEvent = () => audit.entries().at(-1)?.event;

describe('an entry', () => {
  it('keeps what happened, in order, also after a restart', () => {
    audit.append(REFUSED);
    clock += 5;
    audit.append({
      type: 'tool-refused',
      agentId: 'agent-01',
      taskId: ID,
      tool: 'file.read',
      scope: 'finance-documents',
      reason: 'out_of_scope',
      count: 3,
    });
    expect(open().entries()).toEqual([
      { sequence: 1, at: START, event: REFUSED },
      {
        sequence: 2,
        at: START + 5,
        event: expect.objectContaining({ count: 3, taskId: ID }) as unknown,
      },
    ]);
    expect(audit.damage()).toEqual(NO_DAMAGE);
  });

  it('shows only its number and time, and not what kind it is', () => {
    audit.append(REFUSED);
    audit.append({ type: 'profile-changed', agentId: ID, version: 2 });
    const rows = storage.database.prepare('SELECT * FROM audit_events').all();
    expect(Object.keys(rows[0]!)).toEqual(['sequence', 'at', 'content']);
    const contents = rows.map((row) => Buffer.from(row.content as Uint8Array));
    expect(contents[0]).toHaveLength(contents[1]!.length);
    for (const words of ['profile', 'sign-in', ID, 'no_task']) {
      expect(contents.some((one) => one.includes(words))).toBe(false);
    }
  });

  it('is saved together with what it belongs to, or not at all', () => {
    expect(() =>
      inTransaction(storage.database, () => {
        audit.append(REFUSED);
        throw new Error('failed');
      }),
    ).toThrow('failed');
    expect(audit.entries()).toEqual([]);
    storage.database.exec(
      `CREATE TRIGGER full BEFORE INSERT ON audit_events
       BEGIN SELECT RAISE(ABORT, 'full'); END`,
    );
    expect(() =>
      inTransaction(storage.database, () => {
        run("UPDATE agents SET active = 0 WHERE id = 'agent-02'");
        audit.append(REFUSED);
      }),
    ).toThrow('full');
    expect(audit.damage()).toEqual(NO_DAMAGE);
  });
});

describe('private information', () => {
  const secret = ['synthetic', 'hunter2', 'phrase'].join('-');

  it.each([
    { type: secret },
    { type: 'sign-in-refused', reason: secret },
    { type: 'sign-in-refused', reason: 'invalid_password', password: secret },
    { type: 'sign-in-refused', reason: 'invalid_password', count: '4' },
    // A number that could be a card.
    { type: 'sign-in-refused', reason: 'no_task', count: 4_111_111_111_111 },
    { type: 'sign-in-refused', reason: 'no_task', count: 1.5 },
    { type: 'sign-in-refused', reason: 'no_task', count: -1 },
    { type: 'sign-in-refused' },
    { type: 'profile-changed', agentId: 'Synthetic Person', version: 1 },
    { type: 'profile-changed', agentId: 'agent-02', version: 1, note: 'x' },
    { type: 'tool-refused', agentId: 'agent-02', reason: 'no_task', tool: 'x' },
    {
      type: 'tool-refused',
      agentId: 'agent-02',
      reason: 'no_task',
      scope: secret,
    },
    { type: 'file-read', agentId: 'agent-02', fileId: 'a/b.txt', version: 1 },
    {
      type: 'file-read',
      agentId: 'agent-02',
      fileId: ID,
      version: 1,
      path: 'x',
    },
    { type: 'toString' },
    null,
    secret,
    [secret],
  ])('is refused and never repeated: %j', (event) => {
    let message = '';
    try {
      audit.append(event as unknown as AuditEvent);
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('can not be an entry');
    expect(message).not.toContain('hunter2');
    expect(audit.entries()).toEqual([]);
    expect(problems.join()).not.toContain('hunter2');
  });

  it('can not hide in a nested value or behind a changing one', () => {
    let reads = 0;
    const changing = {
      type: 'sign-in-refused',
      get reason() {
        return reads++ === 0 ? 'no_task' : secret;
      },
    };
    expect(JSON.stringify(readAuditEvent(changing))).not.toContain('hunter2');
    expect(
      readAuditEvent({ ...REFUSED, reason: { toString: () => 'no_task' } }),
    ).toBeUndefined();
  });
});

describe('damage', () => {
  beforeEach(() => {
    fill(6);
  });

  it.each([
    [
      'changed content',
      `UPDATE audit_events SET content = zeroblob(200) WHERE sequence = 3`,
      { changed: 1 },
    ],
    [
      'another time',
      'UPDATE audit_events SET at = at + 1 WHERE sequence = 3',
      { changed: 1 },
    ],
    [
      'an impossible time',
      `UPDATE audit_events SET at = ${'9'.repeat(18)} WHERE sequence = 3`,
      { changed: 1 },
    ],
    [
      'the content of another entry',
      `UPDATE audit_events SET content =
         (SELECT content FROM audit_events WHERE sequence = 2)
       WHERE sequence = 3`,
      { changed: 1 },
    ],
    [
      'a deleted entry',
      'DELETE FROM audit_events WHERE sequence = 3',
      { missing: 1 },
    ],
    [
      'a cut beginning',
      'DELETE FROM audit_events WHERE sequence <= 2',
      { missing: 2 },
    ],
    [
      'a cut end',
      'DELETE FROM audit_events WHERE sequence >= 5',
      { missing: 2 },
    ],
    ['everything deleted', 'DELETE FROM audit_events', { missing: 6 }],
    [
      'an invented entry',
      'INSERT INTO audit_events VALUES (7, 1, zeroblob(200))',
      { foreign: 1 },
    ],
    [
      'an invented entry with an impossible number',
      `INSERT INTO audit_events VALUES (${'9'.repeat(18)}, 1, zeroblob(200))`,
      { foreign: 1 },
    ],
    ['a deleted marker', 'DELETE FROM audit_state', { marker: true }],
    [
      'a changed marker',
      'UPDATE audit_state SET content = zeroblob(200)',
      { marker: true },
    ],
  ])('is noticed: %s', (_, sql, expected) => {
    storage.database.exec(sql);
    const found = { ...NO_DAMAGE, ...expected };
    expect(open().damage()).toEqual(found);
    audit.check();
    // It is an entry itself, and the log goes on.
    const recorded = { ...found, marker: Number(found.marker) };
    expect(lastEvent()).toEqual({ type: 'audit-damaged', ...recorded });
    const count = audit.entries().length;
    audit.append(REFUSED);
    expect(lastEvent()).toEqual(REFUSED);
    // Recorded once, also after a restart.
    open().check();
    expect(audit.entries()).toHaveLength(count + 1);
    expect(audit.damage()).toEqual({ ...found, foreign: 0, marker: false });
  });

  it('is told at every check, in numbers only', () => {
    run('DELETE FROM audit_events WHERE sequence = 3');
    run('UPDATE audit_events SET at = 1 WHERE sequence = 5');
    audit.check();
    audit.check();
    const text = 'Entries were changed (1) or are missing (1)';
    expect(problems).toEqual([text, text]);
  });

  it('is noticed if an older marker is put back', () => {
    const old = marker();
    audit.append(REFUSED);
    run('UPDATE audit_state SET content = ?', old);
    expect(audit.damage()).toEqual({ ...NO_DAMAGE, marker: true });
    run('DELETE FROM audit_events WHERE sequence = 4');
    audit.check();
    expect(lastEvent()).toMatchObject({ missing: 1, marker: 1 });
    expect(sequences()).toEqual([1, 2, 3, 5, 6, 7, 8]);
  });

  it('is recorded before the next entry, if that is when it is found', () => {
    run('UPDATE audit_state SET content = zeroblob(200)');
    audit.append(REFUSED);
    expect(audit.entries().slice(-2)).toMatchObject([
      { sequence: 7, event: { type: 'audit-damaged', marker: 1 } },
      { sequence: 8, event: REFUSED },
    ]);
    run('INSERT INTO audit_events VALUES (9, 1, zeroblob(200))');
    audit.append(REFUSED);
    expect(audit.entries().slice(-2)).toMatchObject([
      { sequence: 9, event: { type: 'audit-damaged', foreign: 1 } },
      { sequence: 10, event: REFUSED },
    ]);
  });

  it('with another key leaves nothing to trust', () => {
    const other = openTestStorage();
    const { damage, entries } = createAudit({
      storage: { database: storage.database, cipher: other.cipher },
    });
    expect(entries()).toEqual([]);
    expect(damage()).toEqual({ ...NO_DAMAGE, foreign: 6, marker: true });
    other.database.close();
  });
});

describe('after 90 days', () => {
  it('an entry goes at exactly that age, and not before', () => {
    audit.append(REFUSED);
    clock = START + AUDIT_RETENTION - 1;
    expect(audit.check()).toBe(0);
    clock += 1;
    expect(audit.check()).toBe(1);
    expect(audit.entries()).toEqual([]);
    expect(audit.damage()).toEqual(NO_DAMAGE);
    // Numbers are never used again.
    audit.append(REFUSED);
    expect(sequences()).toEqual([2]);
  });

  it('only old ones go, and the rest is still complete', () => {
    fill(100);
    expect(audit.check()).toBe(11);
    expect(sequences()[0]).toBe(12);
    expect(audit.damage()).toEqual(NO_DAMAGE);
    run('DELETE FROM audit_events WHERE sequence = 12');
    expect(audit.damage()).toEqual({ ...NO_DAMAGE, missing: 1 });
  });

  it('a deleted entry that is put back is noticed and goes again', () => {
    fill(3);
    const old = storage.database
      .prepare('SELECT * FROM audit_events WHERE sequence = 1')
      .get()!;
    clock = START + AUDIT_RETENTION;
    expect(audit.check()).toBe(1);
    run('INSERT INTO audit_events VALUES (?, ?, ?)', ...Object.values(old));
    audit.check();
    expect(sequences()).toEqual([2, 3, 4]);
    expect(lastEvent()).toMatchObject({ foreign: 1, missing: 0 });
  });

  it('deleting never hides damage', () => {
    fill(5);
    run('DELETE FROM audit_events WHERE sequence = 2');
    run('UPDATE audit_events SET content = zeroblob(200) WHERE sequence = 3');
    clock = START + AUDIT_RETENTION + 30 * DAY;
    expect(audit.check()).toBe(5);
    expect(audit.entries().map(({ event }) => event)).toEqual([
      { type: 'audit-damaged', changed: 1, missing: 1, foreign: 0, marker: 0 },
    ]);
    expect(audit.damage()).toEqual(NO_DAMAGE);
  });

  it('a changed time deletes nothing', () => {
    fill(5);
    run('UPDATE audit_events SET at = 1 WHERE sequence = 4');
    expect(audit.check()).toBe(0);
    expect(sequences()).toEqual([1, 2, 3, 5, 6]);
  });

  it('a clock that was wrong for a while deletes nothing too early', () => {
    fill(2);
    const right = clock;
    clock = Date.UTC(1970, 0, 2);
    audit.append(REFUSED);
    clock = right;
    expect(audit.check()).toBe(0);
    fill(1);
    expect(sequences()).toEqual([1, 2, 3, 4]);
    // It waits for the one before it, and then goes too.
    clock = START + DAY + AUDIT_RETENTION;
    expect(audit.check()).toBe(3);
  });

  it('an entry from the future goes with the ones around it', () => {
    fill(1);
    const right = clock;
    clock += 1000 * DAY;
    audit.append(REFUSED);
    clock = right;
    fill(2);
    clock = right + AUDIT_RETENTION;
    expect(audit.check()).toBe(3);
    expect(sequences()).toEqual([4]);
  });

  it('nothing is half deleted if it fails', () => {
    fill(5);
    clock += AUDIT_RETENTION;
    storage.database.exec(
      `CREATE TRIGGER full BEFORE UPDATE ON audit_state
       BEGIN SELECT RAISE(ABORT, 'full'); END`,
    );
    expect(() => audit.check()).toThrow('full');
    expect(sequences()).toHaveLength(5);
    expect(audit.damage()).toEqual(NO_DAMAGE);
  });
});

describe('while the office runs', () => {
  it('it starts once, and is checked every day, also after sleep', () => {
    vi.useFakeTimers();
    try {
      audit.start();
      expect(audit.entries().map(({ event }) => event.type)).toEqual([
        'audit-started',
      ]);
      // The Mac slept: the timer saw an hour, and the clock much more.
      clock += AUDIT_RETENTION;
      vi.advanceTimersByTime(60 * 60_000);
      expect(audit.entries()).toEqual([]);
      audit.stop();
      const again = open();
      again.start();
      // An empty log that is complete has not started again.
      expect(again.entries()).toEqual([]);
      again.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the office opens although the log can not be used', async () => {
    const broken = openTestStorage();
    broken.database.exec(
      `CREATE TRIGGER full BEFORE INSERT ON audit_events
       BEGIN SELECT RAISE(ABORT, 'full'); END`,
    );
    const office = await startTestOffice({ storage: broken });
    expect((await fetch(`${office.baseUrl}/api/health`)).status).toBe(200);
    await office.setUp();
    await office.stop();
  });

  it('a long log is checked quickly', () => {
    inTransaction(storage.database, () => {
      for (let count = 0; count < 10_000; count++) audit.append(REFUSED);
    });
    const needed = processorTime(() => {
      audit.check();
    });
    expect(needed).toBeLessThan(3_000);
    expect(audit.damage()).toEqual(NO_DAMAGE);
  });
});
