import {
  AUDIT_EVENT_TYPES,
  AUDIT_REASONS,
  DEFAULT_BACKUP_SETTINGS,
  isSecurityLog,
  isSecurityOverview,
  SECURITY_PAGE,
  type BackupOverview,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster, type Roster } from '../agents/roster.ts';
import { createAudit, type Audit } from '../audit/audit.ts';
import { carryAudit } from '../audit/carry.ts';
import { REASONS, type AuditEvent } from '../audit/events.ts';
import { openMemoryDatabase, type Storage } from '../storage/database.ts';
import type { Approval } from '../supervision/approvalStore.ts';
import { openTestStorage } from '../testing.ts';
import { createSecurityCenter } from './securityCenter.ts';

const DAY = 24 * 60 * 60_000;
const START = Date.UTC(2030, 0, 1);
const TASK = '00000000-0000-4000-8000-000000000001';
const MISSION = '00000000-0000-4000-8000-000000000002';
const DAMAGE: AuditEvent = { type: 'approvals-damaged', count: 1 };
const GUESS: AuditEvent = {
  type: 'sign-in-refused',
  reason: 'invalid_password',
};

const BACKUPS: BackupOverview = {
  settings: DEFAULT_BACKUP_SETTINGS,
  destination: null,
  destinationReady: false,
  backups: [
    {
      id: 'synthetic',
      createdAt: START - DAY,
      kind: 'manual',
      state: 'ok',
      size: 1,
      local: true,
      external: false,
      damagedFiles: 0,
      portable: true,
    },
  ],
  history: [],
  job: null,
  lastSuccessAt: START - DAY,
  failing: false,
  hasRecoveryKey: true,
};

let storage: Storage;
let audit: Audit;
let roster: Roster;
let clock: number;
let decided: Approval[];
let saved: BackupOverview | Error;

const open = (of = audit) =>
  createSecurityCenter({
    audit: of,
    roster,
    approvals: { pending: () => [], decided: () => decided },
    backups: {
      overview: () =>
        saved instanceof Error ? Promise.reject(saved) : Promise.resolve(saved),
    },
    isPaused: () => false,
    now: () => clock,
  });
const problems = async () =>
  (await open().overview()).problems.map(({ type }) => type);
const run = (sql: string) => {
  storage.database.exec(sql);
};

beforeEach(() => {
  storage = openTestStorage();
  clock = START;
  audit = createAudit({ storage, now: () => clock });
  roster = createRoster(storage, { audit });
  decided = [];
  saved = BACKUPS;
});
afterEach(() => {
  storage.database.close();
});

describe('the overview', () => {
  it('says only what was checked, and has no score', async () => {
    audit.append({ type: 'signed-in' });
    clock += 1000;
    audit.append({ type: 'office-paused' });
    const overview = await open().overview();
    expect(isSecurityOverview(JSON.parse(JSON.stringify(overview)))).toBe(true);
    expect(overview).toEqual({
      at: START + 1000,
      audit: {
        damage: { changed: 0, missing: 0, foreign: 0, marker: false },
        saving: true,
        entries: 2,
        since: START,
      },
      permissions: { damaged: [], employees: 7 },
      paused: false,
      pending: 0,
      execution: false,
      backups: {
        hasRecoveryKey: true,
        lastSuccessAt: START - DAY,
        failing: false,
      },
      recovery: { keyCheckedAt: null, restoreTestedAt: null },
      problems: [],
      events: [
        expect.objectContaining({ sequence: 2, type: 'office-paused' }),
        expect.objectContaining({ sequence: 1, type: 'signed-in' }),
      ] as unknown,
      alerts: { unreviewed: 0, shown: [] },
    });
  });

  it('finds a changed and a missing entry, without repairing anything', async () => {
    for (let one = 0; one < 4; one++) audit.append({ type: 'signed-in' });
    run('UPDATE audit_events SET at = at + 1 WHERE sequence = 2');
    run('DELETE FROM audit_events WHERE sequence = 3');
    const before = storage.database
      .prepare('SELECT count(*) AS count FROM audit_events')
      .get();
    for (let time = 0; time < 2; time++) {
      const overview = await open().overview();
      expect(overview.audit?.damage).toMatchObject({ changed: 1, missing: 1 });
      expect(overview.problems).toEqual([
        { type: 'audit-damaged', severity: 'critical' },
      ]);
    }
    expect(
      storage.database
        .prepare('SELECT count(*) AS count FROM audit_events')
        .get(),
    ).toEqual(before);
  });

  it('names whose permissions were changed from outside', async () => {
    run("DELETE FROM current_permissions WHERE agent_id = 'agent-02'");
    const overview = await open().overview();
    expect(overview.permissions?.damaged).toEqual(['agent-02']);
    expect(overview.problems).toEqual([
      {
        type: 'permissions-damaged',
        severity: 'critical',
        agentId: 'agent-02',
      },
    ]);
  });

  it('says when recovering was last tried with success', async () => {
    const recovery = async () => (await open().overview()).recovery;
    const at = (day: number, event: AuditEvent) => {
      clock = START + day * DAY;
      audit.append(event);
    };
    at(1, { type: 'recovery-key-checked' });
    at(2, {
      type: 'backup-tested',
      backupId: 'office-backup-20300101-120000-00000000',
    });
    at(3, { type: 'recovery-key-refused' });
    expect(await recovery()).toEqual({
      keyCheckedAt: START + DAY,
      restoreTestedAt: START + 2 * DAY,
    });
    // The new key has not been tried.
    at(4, { type: 'recovery-key-changed' });
    expect((await recovery())?.keyCheckedAt).toBeNull();
    at(5, { type: 'keychain-renewed' });
    expect((await recovery())?.keyCheckedAt).toBe(START + 5 * DAY);
  });

  it('warns about backups and the recovery key', async () => {
    const give = async (change: Partial<BackupOverview>) => {
      saved = { ...BACKUPS, ...change };
      return problems();
    };
    expect(await give({ hasRecoveryKey: false })).toEqual([
      'recovery-key-missing',
    ]);
    expect(await give({ failing: true })).toEqual(['backup-failing']);
    expect(await give({ backups: [], lastSuccessAt: null })).toEqual([
      'backup-missing',
    ]);
    expect(
      await give({ backups: [{ ...BACKUPS.backups[0]!, portable: false }] }),
    ).toEqual(['backup-only-here']);
    expect(await give({ destination: '/synthetic' })).toEqual([
      'backup-folder-missing',
    ]);
    clock = START + 13 * DAY;
    expect(await give({})).toEqual([]);
    clock += 1;
    expect(await give({})).toEqual(['backup-old']);
  });

  it('never takes silence for good news', async () => {
    saved = new Error('/synthetic/private/path');
    const broken = {
      look: () => {
        throw new Error('unreadable');
      },
      find: () => [],
      demand: () => {},
    };
    roster = {
      ...roster,
      damagedPermissions: () => {
        throw new Error('unreadable');
      },
    };
    const overview = await createSecurityCenter({
      audit: broken,
      roster,
      approvals: { pending: () => [], decided: () => [] },
      backups: { overview: () => Promise.reject(saved as Error) },
      isPaused: () => true,
    }).overview();
    expect(overview).toMatchObject({
      audit: null,
      permissions: null,
      backups: null,
      events: null,
      alerts: null,
      paused: true,
    });
    expect(overview.problems.map(({ type }) => type)).toEqual([
      'audit-unreadable',
      'permissions-unreadable',
      'backups-unreadable',
    ]);
    expect(JSON.stringify(overview)).not.toContain('synthetic');
    expect(isSecurityOverview(overview)).toBe(true);
  });

  it('says when entries can not be saved', async () => {
    audit.start();
    run(
      "CREATE TRIGGER block BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'x'); END",
    );
    audit.record({ type: 'office-paused' });
    expect(await problems()).toEqual(['audit-not-saving']);
    run('DROP TRIGGER block');
    audit.stop();
    expect(await problems()).toEqual([]);
  });
});

describe('the log', () => {
  it('has pages without gaps or repetitions, also while it grows', () => {
    const count = 2 * SECURITY_PAGE + 3;
    for (let one = 0; one < count; one++) audit.append({ type: 'signed-in' });
    const center = open();
    const seen: number[] = [];
    let before: number | undefined;
    for (;;) {
      const page = center.log({}, before);
      expect(isSecurityLog(page)).toBe(true);
      expect(page.entries.length).toBeLessThanOrEqual(SECURITY_PAGE);
      seen.push(...page.entries.map(({ sequence }) => sequence));
      audit.append({ type: 'signed-out' });
      if (page.next === null) break;
      before = page.next;
    }
    expect(seen).toEqual(
      Array.from({ length: count }, (_one, index) => count - index),
    );
  });

  it('has no empty last page', () => {
    for (let one = 0; one < SECURITY_PAGE; one++) {
      audit.append({ type: 'signed-in' });
    }
    expect(open().log({}).next).toBeNull();
  });

  it('can be filtered by employee, category, outcome and time', () => {
    audit.append({ type: 'signed-in' });
    clock += DAY;
    audit.append({
      type: 'tool-refused',
      agentId: 'agent-02',
      reason: 'out_of_scope',
      taskId: TASK,
      missionId: MISSION,
    });
    clock += DAY;
    audit.append({
      type: 'file-read',
      agentId: 'agent-01',
      fileId: TASK,
      version: 1,
    });
    const numbers = (filter: object) =>
      open()
        .log(filter)
        .entries.map(({ sequence }) => sequence);
    expect(numbers({ agentId: 'agent-02' })).toEqual([2]);
    expect(numbers({ agentId: 'agent-07' })).toEqual([]);
    expect(numbers({ category: 'work' })).toEqual([3, 2]);
    expect(numbers({ category: 'work', outcome: 'refused' })).toEqual([2]);
    expect(numbers({ from: START + DAY })).toEqual([3, 2]);
    expect(numbers({ to: START + DAY })).toEqual([1]);
    expect(numbers({ from: START + DAY, to: START + 2 * DAY })).toEqual([2]);
    expect(open().log({ agentId: 'agent-02' }).entries[0]).toMatchObject({
      outcome: 'refused',
      details: { taskId: TASK, missionId: MISSION, reason: 'out_of_scope' },
    });
  });

  it('leaves out entries that were invented or changed', () => {
    for (let one = 0; one < 3; one++) audit.append({ type: 'signed-in' });
    run('UPDATE audit_events SET at = at + 5 WHERE sequence = 2');
    run(
      `INSERT INTO audit_events SELECT 99, at, content FROM audit_events WHERE sequence = 1`,
    );
    expect(
      open()
        .log({})
        .entries.map(({ sequence }) => sequence),
    ).toEqual([3, 1]);
    // Without its marker, the log still shows what has an unbroken seal.
    run('DELETE FROM audit_state');
    expect(
      open()
        .log({})
        .entries.map(({ sequence }) => sequence),
    ).toEqual([3, 1]);
  });

  it('keeps entries for 90 days', () => {
    audit.append({ type: 'signed-in' });
    clock += 90 * DAY;
    audit.append({ type: 'signed-out' });
    audit.check();
    expect(
      open()
        .log({})
        .entries.map(({ type }) => type),
    ).toEqual(['signed-out']);
  });

  it('sends only the fields that the page shows', () => {
    audit.append({
      type: 'approval-approved',
      approvalId: TASK,
      agentId: 'agent-01',
      tool: 'file.read',
      scope: 'security-logs',
      fileId: MISSION,
    });
    audit.append({
      type: 'backup-created',
      backupId: 'office-backup-20300101-000000-00000000',
      kind: 'manual',
    });
    expect(
      open()
        .log({})
        .entries.map(({ details }) => details),
    ).toEqual([
      { kind: 'manual' },
      { agentId: 'agent-01', tool: 'file.read', scope: 'security-logs' },
    ]);
  });

  it('knows every kind of entry and every reason', () => {
    expect(REASONS.every((one) => AUDIT_REASONS.includes(one))).toBe(true);
    expect(new Set(AUDIT_EVENT_TYPES).size).toBe(AUDIT_EVENT_TYPES.length);
  });
});

describe('alerts', () => {
  const alerts = async (of = audit) => (await open(of).overview()).alerts;
  const states = async (of = audit) =>
    Object.fromEntries(
      (await alerts(of))?.shown.map(({ sequence, reviewed }) => [
        sequence,
        reviewed,
      ]) ?? [],
    );

  it('are only what has to be looked at, with fixed severities', async () => {
    for (const event of [
      { type: 'signed-in' },
      GUESS,
      { type: 'sign-in-refused', reason: 'too_many_attempts' },
      { type: 'request-refused', reason: 'not_authenticated' },
      { type: 'request-refused', reason: 'forbidden_origin' },
      { type: 'tool-refused', agentId: 'agent-01', reason: 'out_of_scope' },
      { type: 'tool-refused', agentId: 'agent-01', reason: 'forbidden_tool' },
      DAMAGE,
    ] as AuditEvent[]) {
      audit.append(event);
    }
    expect(
      (await alerts())?.shown.map(({ sequence, severity }) => [
        sequence,
        severity,
      ]),
    ).toEqual([
      [8, 'critical'],
      [7, 'warning'],
      [5, 'warning'],
      [3, 'warning'],
      [2, 'notice'],
    ]);
  });

  it('are reviewed one by one, in a sealed entry that stays', async () => {
    audit.append(GUESS);
    audit.append(DAMAGE);
    expect(open().review({ first: 1, last: 1 })).toBe(true);
    expect(await states()).toEqual({ 1: true, 2: false });
    expect(audit.entries().at(-1)?.event).toEqual({
      type: 'alerts-reviewed',
      first: 1,
      last: 1,
    });
    // Also after a restart.
    const next = createAudit({ storage, now: () => clock });
    expect(await states(next)).toEqual({ 1: true, 2: false });
    expect((await alerts())?.unreviewed).toBe(1);
  });

  it('are never reviewed in advance, twice, or if there are none', async () => {
    audit.append({ type: 'signed-in' });
    audit.append(GUESS);
    const center = open();
    expect(center.review({ first: 1, last: 1 })).toBe(false);
    expect(center.review({ first: 1, last: 3 })).toBe(false);
    expect(center.review({ first: 2, last: 2 })).toBe(true);
    expect(center.review({ first: 2, last: 2 })).toBe(false);
    audit.append(GUESS);
    expect(await states()).toEqual({ 2: true, 4: false });
    expect(audit.entries()).toHaveLength(4);
  });

  it('come back if the review was removed from outside', async () => {
    audit.append(DAMAGE);
    open().review({ first: 1, last: 1 });
    run('DELETE FROM audit_events WHERE sequence = 2');
    const overview = await open().overview();
    expect(overview.alerts?.unreviewed).toBe(1);
    expect(overview.problems[0]?.type).toBe('audit-damaged');
  });

  it('are not reviewed if that can not be saved', async () => {
    audit.append(DAMAGE);
    run(
      "CREATE TRIGGER block BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'x'); END",
    );
    expect(() => open().review({ first: 1, last: 1 })).toThrow();
    run('DROP TRIGGER block');
    expect(await states()).toEqual({ 1: false });
  });

  it('show again after a restore that gave entries new numbers', async () => {
    // Both offices begin with the same entry and then go different ways.
    audit.append({ type: 'signed-in' });
    const other: Storage = {
      cipher: storage.cipher,
      database: openMemoryDatabase(storage.cipher),
    };
    const older = createAudit({ storage: other, now: () => clock });
    older.append({ type: 'signed-in' });
    older.append(DAMAGE);
    older.append(DAMAGE);
    // Here number 2 is harmless, and reviewed.
    audit.append(GUESS);
    open().review({ first: 2, last: 2 });
    expect(
      carryAudit(storage, other, (log) => ({ type: 'backup-restored', log }), {
        now: () => clock,
      }),
    ).toBe('joined');
    const after = await alerts(createAudit({ storage: other }));
    // With the restore itself.
    expect(after?.unreviewed).toBe(4);
    expect(after?.shown.every(({ reviewed }) => !reviewed)).toBe(true);
    other.database.close();
  });

  it('are limited, and say how many there are', async () => {
    for (let one = 0; one < 60; one++) audit.append(DAMAGE);
    const found = await alerts();
    expect(found?.unreviewed).toBe(60);
    expect(found?.shown).toHaveLength(50);
    expect(found?.shown.at(-1)?.sequence).toBe(11);
    // All that are shown, and none of the others.
    expect(open().review({ first: 11, last: 60 })).toBe(true);
    const after = await alerts();
    expect(after?.unreviewed).toBe(10);
    expect(after?.shown).toHaveLength(30);
  });
});

describe('the history of approvals', () => {
  const record = (index: number): Approval => ({
    id: `id-${String(index)}`,
    agentId: 'agent-01',
    taskId: TASK,
    tool: 'file.read',
    scope: 'security-logs',
    fileId: MISSION,
    test: false,
    state: 'consumed',
    reason: null,
    outcome: 'succeeded',
    requestedAt: START,
    expiresAt: START + 1,
    decidedAt: START,
    endedAt: START,
    revision: 3,
    details: {
      parameters: { path: 'secret name.txt' },
      digest: 'digest',
      sessionId: 'session',
    },
  });

  it('has pages, and nothing of the details', () => {
    decided = Array.from({ length: SECURITY_PAGE + 1 }, (_one, index) =>
      record(index),
    );
    const first = open().approvals();
    expect(first?.records).toHaveLength(SECURITY_PAGE);
    expect(JSON.stringify(first)).not.toMatch(
      /secret name|digest|session|fileId/,
    );
    const second = open().approvals(first?.next ?? '');
    expect(second?.records.map(({ id }) => id)).toEqual(['id-25']);
    expect(second?.next).toBeNull();
    expect(open().approvals('gone')).toBeUndefined();
  });
});
