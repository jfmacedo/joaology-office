// Requests for approval with a real database, tasks, files and permissions.
// Synthetic data only.
import { APPROVAL_MINUTES, type Task } from '@office/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGateway, ENABLED_TOOLS } from '../security/gateway.ts';
import type { ToolName } from '../security/tools.ts';
import { openOffice, settle, SOPHIE, WILL } from '../testMission.ts';
import { forbid, storeGrants } from '../testPermissions.ts';
import { createApprovals, type Wanted } from './approvals.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const START = Date.UTC(2030, 0, 1);
const TOOLS: ReadonlySet<ToolName> = new Set(['email.send', 'file.read']);

const running: { stop: () => void }[] = [];
afterEach(() => {
  for (const approvals of running.splice(0)) approvals.stop();
  vi.useRealTimers();
});

function setUp({ tools = TOOLS } = {}) {
  const office = openOffice();
  // The ones of this test have a clock of their own.
  office.approvals.stop();
  const { storage, files, reader, roster, audit } = office;
  const task = office.add({ coordinate: false });
  const state = {
    now: START,
    paused: false,
    sessions: new Set(['session-1']),
    /** Changes the task as the office sees it. */
    task: {} as Partial<Task>,
  };
  const events: string[] = [];
  const problems: string[] = [];
  /** Again with the same storage, it is the next start. */
  const open = () => {
    const approvals = createApprovals({
      storage,
      gateway: createGateway({
        team: roster.team,
        policy: { get: roster.grantsOf },
        enabledTools: tools,
      }),
      isPaused: () => state.paused,
      isSessionOpen: (id) => state.sessions.has(id),
      taskOf: (id) => (id === task.id ? { ...task, ...state.task } : undefined),
      fileOf: (id) => files.identityOf(id),
      onlyNeedsApproval: ({ agentId, taskId: workId }, id) =>
        reader.onlyNeedsApproval({ agentId, workId }, id),
      onChange: () => undefined,
      onEvent: (_request, event) => events.push(event),
      audit,
      onProblem: (problem) => problems.push(problem),
      now: () => state.now,
    });
    running.push(approvals);
    return approvals;
  };
  const approvals = open();
  const caller = { agentId: SOPHIE, taskId: task.id };
  const email = (to = 'someone@example.com'): Wanted => ({
    caller,
    modelText: JSON.stringify({
      tool: 'email.send',
      parameters: { to, subject: 'Synthetic', body: 'Secret words' },
    }),
  });
  const fileId = office.keep('Zephyrine log', 'security-logs', {
    path: 'private-name.txt',
  });
  const read = (id = fileId, path = 'private-name.txt'): Wanted => ({
    caller,
    fileId: id,
    modelText: JSON.stringify({
      tool: 'file.read',
      parameters: { area: 'security-logs', path },
    }),
  });
  const approve = (one = approvals, session = 'session-1') => {
    const request = one.pending().at(-1)!;
    return one.decide(request.id, request.digest, 'approve', session);
  };
  /** The states with their reasons, the oldest first. */
  const ended = (one = approvals) =>
    one
      .history()
      .map(({ state: end, reason }) => (reason ? `${end}: ${reason}` : end))
      .toReversed();
  const entries = () =>
    audit
      .entries()
      .map(({ event }) => event)
      .filter(({ type }) => /^(approval|clock)/.test(type));
  return {
    ...office,
    task,
    state,
    events,
    problems,
    open,
    approvals,
    caller,
    email,
    fileId,
    read,
    approve,
    ended,
    entries,
  };
}
type Office = ReturnType<typeof setUp>;
const run = () => 'started';
const NO = { ok: false, reason: 'no_approval' };

describe('an approval', () => {
  it('goes from the request to one single use', async () => {
    const { approvals, read, approve, ended, entries, events, fileId } =
      setUp();
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(approvals.propose(read()).outcome).toBe('approval_required');
    expect(approvals.pending()).toMatchObject([
      {
        agentId: SOPHIE,
        tool: 'file.read',
        scope: 'security-logs',
        parameters: { path: 'private-name.txt' },
        at: START,
        expiresAt: START + 60 * MINUTE,
        test: false,
      },
    ]);
    // Asking is not enough.
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(approve()).toBe(true);
    expect(approvals.pending()).toEqual([]);
    const used = approvals.consume([read()], run);
    expect(used).toMatchObject({ ok: true, result: 'started' });
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(ended()).toEqual(['consumed']);
    const [approvalId] = used.ok ? used.approvalIds : [];
    expect(approvals.finish(approvalId!, 'succeeded')).toBe(true);
    expect(approvals.finish(approvalId!, 'failed')).toBe(false);
    expect(events).toEqual(['approval-requested', 'approval-approved']);
    await settle();
    expect(entries().map(({ type }) => type)).toEqual([
      'approval-requested',
      'approval-approved',
      'approval-consumed',
      'approval-finished',
    ]);
    expect(entries()[2]).toMatchObject({ approvalId, fileId });
  });

  it('counts for one decision, and for exactly what was shown', () => {
    const { approvals, email, ended } = setUp();
    approvals.propose(email('one@example.com'));
    approvals.propose(email('two@example.com'));
    const [one, two] = approvals.pending();
    const decide = (id: string, digest: string, how: 'approve' | 'deny') =>
      approvals.decide(id, digest, how, 'session-1');
    expect(decide(one!.id, two!.digest, 'approve')).toBe(false);
    expect(decide(one!.id, one!.digest, 'deny')).toBe(true);
    expect(decide(one!.id, one!.digest, 'approve')).toBe(false);
    expect(approvals.consume([email('one@example.com')], run)).toEqual(NO);
    expect(decide(two!.id, two!.digest, 'approve')).toBe(true);
    expect(decide(two!.id, two!.digest, 'approve')).toBe(false);
    expect(approvals.consume([email('three@example.com')], run)).toEqual(NO);
    expect(ended()).toEqual(['denied']);
  });

  it('is not used if the work can not start', () => {
    const { approvals, read, approve } = setUp();
    approvals.propose(read());
    approve();
    expect(() =>
      approvals.consume([read()], () => {
        throw new Error('disk full');
      }),
    ).toThrow('disk full');
    expect(approvals.consume([read()], run)).toMatchObject({ ok: true });
  });

  it('is asked for once, and not without end', () => {
    const { approvals, email } = setUp();
    for (let count = 0; count < 5; count++) approvals.propose(email());
    expect(approvals.pending()).toHaveLength(1);
    const last = Array.from({ length: 25 }, (_, index) =>
      approvals.propose(email(`person${String(index)}@example.com`)),
    ).at(-1);
    expect(last).toEqual({ outcome: 'denied', reason: 'too_many' });
    expect(approvals.pending()).toHaveLength(20);
  });

  it('keeps no details once it is over', () => {
    const { approvals, email, read, approve, storage, entries } = setUp();
    approvals.propose(email());
    const [request] = approvals.pending();
    approvals.decide(request!.id, request!.digest, 'deny', 'session-1');
    approvals.propose(read());
    approve();
    approvals.consume([read()], run);
    const all = JSON.stringify([approvals.history(), entries()]);
    const stored = storage.database.prepare('SELECT * FROM approvals').all();
    for (const secret of [
      'example.com',
      'Secret words',
      'private-name',
      'Zephyrine',
      request!.digest,
    ]) {
      expect(all).not.toContain(secret);
      for (const row of stored) {
        expect(
          Object.values(row).some((value) =>
            Buffer.from(
              value instanceof Uint8Array ? value : String(value),
            ).includes(secret),
          ),
        ).toBe(false);
      }
    }
  });
});

describe('the time', () => {
  it('ends it exactly 60 minutes after the request', () => {
    const { approvals, state, read, approve, ended, events } = setUp();
    expect(APPROVAL_MINUTES).toBe(60);
    approvals.propose(read());
    state.now += 30 * MINUTE;
    // Approving doesn't make it longer.
    approve();
    state.now = START + 60 * MINUTE;
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(ended()).toEqual(['expired']);
    expect(events.at(-1)).toBe('approval-expired');
  });

  it('counts to the last moment, and a late decision does not', () => {
    const { approvals, state, read, approve, email } = setUp();
    approvals.propose(read());
    approve();
    approvals.propose(email());
    const [request] = approvals.pending();
    state.now = START + 60 * MINUTE - 1;
    expect(approvals.consume([read()], run)).toMatchObject({ ok: true });
    state.now += 1;
    expect(approvals.pending()).toEqual([]);
    expect(
      approvals.decide(request!.id, request!.digest, 'approve', 'session-1'),
    ).toBe(false);
  });

  it('ends it also if nobody asks', () => {
    vi.useFakeTimers();
    const { approvals, state, email, ended } = setUp();
    approvals.propose(email());
    state.now += 60 * MINUTE;
    vi.advanceTimersByTime(MINUTE);
    expect(ended()).toEqual(['expired']);
  });

  it('withdraws everything if the clock is set back', () => {
    const { approvals, state, read, approve, email, ended, entries } = setUp();
    approvals.propose(read());
    approve();
    state.now += 10 * MINUTE;
    approvals.propose(email());
    state.now -= MINUTE;
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(ended()).toEqual([
      'withdrawn: clock_changed',
      'withdrawn: clock_changed',
    ]);
    // The new time counts from now on.
    approvals.propose(email());
    expect(approvals.pending()).toHaveLength(1);
    return vi.waitFor(() => {
      expect(entries()).toContainEqual({ type: 'clock-set-back' });
    }, 10_000);
  });

  it('notices it after a restart too', () => {
    const { approvals, open, state, email, ended } = setUp();
    approvals.propose(email());
    approvals.stop();
    state.now -= DAY;
    const next = open();
    next.start();
    expect(next.pending()).toEqual([]);
    expect(ended(next)).toEqual(['withdrawn: clock_changed']);
  });

  it('allows small corrections, which make nothing last longer', () => {
    const { approvals, state, read, approve } = setUp();
    approvals.propose(read());
    approve();
    state.now = START + 60 * MINUTE - 1;
    approvals.recheck();
    state.now -= 4_000;
    approvals.recheck();
    state.now += 2_000;
    approvals.recheck();
    expect(approvals.history()).toEqual([]);
    state.now = START + 60 * MINUTE;
    expect(approvals.consume([read()], run)).toEqual(NO);
  });

  it.each([NaN, Infinity, 0, -5, 1.5])('refuses the time %s', (now) => {
    const { approvals, state, read, approve } = setUp();
    approvals.propose(read());
    approve();
    state.now = now;
    expect(() => approvals.consume([read()], run)).toThrow('time');
    expect(() => approvals.propose(read())).toThrow('time');
  });
});

describe('nothing counts any more after', () => {
  const changes: [string, string, (office: Office) => void][] = [
    [
      'the permission is taken away',
      'not_allowed',
      ({ storage }) => {
        forbid(storage, SOPHIE, 'file.read', 'security-logs');
      },
    ],
    [
      'it is allowed without asking',
      'not_allowed',
      ({ storage }) => {
        storeGrants(storage, SOPHIE, () => ({
          'file.read': { 'security-logs': 'allowed' },
        }));
      },
    ],
    [
      'the file is moved to another area',
      'changed',
      ({ files, fileId }) => {
        const before = files.find(fileId)!;
        files.change(fileId, { ...before, area: 'ceo-private' });
      },
    ],
    [
      'the file is renamed',
      'changed',
      ({ files, fileId }) => {
        const before = files.find(fileId)!;
        files.change(fileId, { ...before, path: 'other.txt' });
      },
    ],
    [
      'the file is deleted',
      'changed',
      ({ files, fileId }) => {
        files.remove(fileId);
      },
    ],
    [
      'the task is given to somebody else',
      'changed',
      ({ state }) => {
        state.task = { assigneeId: WILL };
      },
    ],
    [
      'the task says something else',
      'changed',
      ({ state }) => {
        state.task = { description: 'Something else' };
      },
    ],
    [
      'the task has other files',
      'changed',
      ({ state }) => {
        state.task = { files: [null] };
      },
    ],
    [
      'the task is cancelled',
      'changed',
      ({ state }) => {
        state.task = { state: 'cancelled' };
      },
    ],
    [
      'the session of the CEO ends',
      'signed_out',
      ({ state }) => {
        state.sessions.clear();
      },
    ],
    [
      'the office is paused',
      'paused',
      ({ state }) => {
        state.paused = true;
      },
    ],
  ];
  it.each(changes)('%s', (_name, reason, change) => {
    for (const first of ['recheck', 'consume'] as const) {
      const office = setUp();
      const { approvals, read, approve, ended, events } = office;
      approvals.propose(read());
      approve();
      change(office);
      // At once, or at the latest when it would be used.
      if (first === 'recheck') approvals.recheck();
      else expect(approvals.consume([read()], run).ok).toBe(false);
      expect(ended()).toEqual([`withdrawn: ${reason}`]);
      expect(events.at(-1)).toBe('approval-cancelled');
      office.state.paused = false;
      expect(approvals.consume([read()], run).ok).toBe(false);
    }
  });

  it('the start of the next task state, but not by its progress', () => {
    const { approvals, state, read, approve } = setUp();
    approvals.propose(read());
    approve();
    for (const one of ['queued', 'awaiting_approval', 'running'] as const) {
      state.task = { state: one, version: 40 };
      approvals.recheck();
    }
    expect(approvals.consume([read()], run)).toMatchObject({ ok: true });
  });

  it('signing out, also for what was not decided', () => {
    const { approvals, read, approve, email, ended } = setUp();
    approvals.propose(read());
    approve();
    approvals.propose(email());
    approvals.withdrawAll('signed_out');
    expect(approvals.pending()).toEqual([]);
    expect(ended()).toEqual(['withdrawn: signed_out', 'withdrawn: signed_out']);
  });

  it('a restart, except for requests that still wait', () => {
    const { approvals, open, state, read, approve, email, ended } = setUp();
    approvals.propose(read());
    approve();
    approvals.propose(email());
    const waiting = approvals.pending();
    approvals.stop();
    state.now += MINUTE;
    const next = open();
    next.start();
    expect(next.pending()).toEqual(waiting);
    expect(next.consume([read()], run)).toEqual(NO);
    expect(ended(next)).toEqual(['withdrawn: restarted']);
  });

  it('a restart, also if it is used before anything was checked', () => {
    const { approvals, open, read, approve } = setUp();
    approvals.propose(read());
    approve();
    expect(open().consume([read()], run)).toEqual(NO);
  });

  it('a pause that could not be saved, also after a restart', () => {
    const { approvals, open, state, storage, email, ended } = setUp();
    approvals.propose(email());
    storage.database.exec(
      `CREATE TEMP TRIGGER full BEFORE UPDATE ON main.approvals
       BEGIN SELECT RAISE(ABORT, 'full'); END`,
    );
    state.paused = true;
    approvals.withdrawAll('paused');
    expect(approvals.pending()).toEqual([]);
    approvals.stop();
    storage.database.exec('DROP TRIGGER temp.full');
    const next = open();
    next.start();
    expect(ended(next)).toEqual(['withdrawn: paused']);
  });

  it('a use that was interrupted, whose end is then unknown', () => {
    const { approvals, open, read, approve, entries } = setUp();
    approvals.propose(read());
    approve();
    approvals.consume([read()], run);
    const next = open();
    next.start();
    expect(next.history()).toMatchObject([
      { state: 'consumed', outcome: 'unknown' },
    ]);
    return vi.waitFor(() => {
      expect(entries().at(-1)).toMatchObject({ outcome: 'unknown' });
    }, 10_000);
  });
});

describe('an approval never replaces', () => {
  it('a permission, an open tool or a forbidden one', () => {
    const { approvals, caller, email, read, storage } = setUp();
    const asks = (wanted: Wanted) => {
      const result = approvals.propose(wanted);
      expect(approvals.consume([wanted], run).ok).toBe(false);
      return result;
    };
    // Will may not do it, and it isn't Will's task either.
    expect(
      asks({ ...email(), caller: { ...caller, agentId: WILL } }).outcome,
    ).toBe('denied');
    for (const tool of ['approval.decide', 'permission.change', 'shell.run']) {
      const modelText = JSON.stringify({ tool, parameters: {} });
      expect(asks({ caller, modelText }).outcome).toBe('denied');
    }
    storeGrants(storage, SOPHIE, () => ({}));
    expect(asks(read()).outcome).toBe('denied');
    expect(approvals.pending()).toEqual([]);
    const off = setUp({ tools: ENABLED_TOOLS });
    expect(ENABLED_TOOLS.has('email.send')).toBe(false);
    expect(off.approvals.propose(off.email())).toEqual({
      outcome: 'denied',
      reason: 'tool_disabled',
    });
  });

  it('a task that is still to be done', () => {
    const { approvals, state, read, email } = setUp();
    const denied = { outcome: 'denied', reason: 'no_task' };
    for (const one of ['completed', 'failed', 'draft'] as const) {
      state.task = { state: one };
      expect(approvals.propose(read())).toEqual(denied);
    }
    state.task = {};
    const caller = { agentId: SOPHIE, taskId: 'unknown' };
    expect(approvals.propose({ ...email(), caller })).toEqual(denied);
  });

  it('the right file', () => {
    const { approvals, read, email, keep, fileId, caller } = setUp();
    const other = keep('words', 'finance-documents', { path: 'rent.txt' });
    const without = { caller, modelText: read().modelText };
    for (const wanted of [
      without,
      { ...email(), fileId },
      read('unknown'),
      read(fileId, 'rent.txt'),
      // Named as something that may be asked for.
      read(other, 'rent.txt'),
    ]) {
      expect(approvals.propose(wanted)).toMatchObject({ outcome: 'denied' });
    }
    expect(caller.agentId).toBe(SOPHIE);
    expect(approvals.pending()).toEqual([]);
  });

  it('the file with the same name that came later', () => {
    const { approvals, read, approve, files, fileId, keep } = setUp();
    approvals.propose(read());
    approve();
    files.remove(fileId);
    const later = keep('Other words', 'security-logs', {
      path: 'private-name.txt',
    });
    expect(approvals.consume([read(later)], run)).toEqual(NO);
  });

  it('what is missing behind a file of the workspace', () => {
    const { approvals, storage, keep, caller } = setUp();
    storeGrants(storage, SOPHIE, () => ({
      'file.read': { 'own-workspace': 'approval' },
    }));
    const wanted = (agentId: string): Wanted => {
      const path = `${agentId}.txt`;
      const fileId = keep('words', 'own-workspace', { agentId, path });
      const parameters = { area: 'own-workspace', path };
      const modelText = JSON.stringify({ tool: 'file.read', parameters });
      return { caller, fileId, modelText };
    };
    expect(approvals.propose(wanted(WILL))).toMatchObject({
      reason: 'out_of_scope',
    });
    expect(approvals.propose(wanted(SOPHIE)).outcome).toBe('approval_required');
  });

  it('a session, or the end of a pause', () => {
    const { approvals, state, read, approve, email } = setUp();
    approvals.propose(read());
    expect(approve(approvals, 'another')).toBe(false);
    expect(approvals.pending()).toHaveLength(1);
    state.paused = true;
    expect(approvals.propose(email())).toMatchObject({ reason: 'paused' });
    expect(approvals.proposeTest()).toMatchObject({ reason: 'paused' });
    expect(approvals.consume([read()], run)).toMatchObject({
      reason: 'paused',
    });
  });
});

describe('in the database', () => {
  const change = ({ storage }: Office, sql: string) => {
    storage.database.exec(sql);
  };

  it.each([
    "UPDATE approvals SET state = 'approved', decided_at = requested_at",
    'UPDATE approvals SET requested_at = requested_at + 60000, expires_at = expires_at + 60000',
    "UPDATE approvals SET scope = 'finance-documents'",
    "UPDATE approvals SET agent_id = 'agent-02'",
    'UPDATE approvals SET revision = 2',
    'UPDATE approvals SET content = zeroblob(99)',
    'UPDATE approval_state SET content = zeroblob(99)',
    'DELETE FROM approval_state',
    'DELETE FROM approvals',
  ])('nothing counts after: %s', (sql) => {
    const office = setUp();
    const { approvals, read, problems, entries } = office;
    approvals.propose(read());
    change(office, sql);
    expect(approvals.pending()).toEqual([]);
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(problems).toHaveLength(1);
    return vi.waitFor(() => {
      expect(entries()).toContainEqual({ type: 'approvals-damaged', count: 1 });
    }, 10_000);
  });

  it('an earlier state can not be put back, not even with its marker', () => {
    const office = setUp();
    const { approvals, read, approve, storage } = office;
    approvals.propose(read());
    approve();
    change(
      office,
      `CREATE TEMP TABLE one AS SELECT * FROM approvals;
       CREATE TEMP TABLE two AS SELECT * FROM approval_state;`,
    );
    expect(approvals.consume([read()], run)).toMatchObject({ ok: true });
    change(
      office,
      'DELETE FROM approvals; INSERT INTO approvals SELECT * FROM temp.one',
    );
    expect(approvals.consume([read()], run)).toEqual(NO);
    change(
      office,
      `DELETE FROM approvals; INSERT INTO approvals SELECT * FROM temp.one;
       DELETE FROM approval_state;
       INSERT INTO approval_state SELECT * FROM temp.two;`,
    );
    expect(approvals.consume([read()], run)).toEqual(NO);
    expect(
      storage.database.prepare('SELECT count(*) AS n FROM approvals').get()?.n,
    ).toBe(0);
  });

  it('a second use at the same time is not possible', () => {
    const { approvals, read, approve } = setUp();
    approvals.propose(read());
    approve();
    let inner: unknown;
    const used = approvals.consume([read()], () => {
      try {
        inner = approvals.consume([read()], run);
      } catch (error) {
        inner = error;
      }
    });
    expect(used.ok).toBe(true);
    expect(inner).toBeInstanceOf(Error);
    expect(approvals.consume([read()], run)).toEqual(NO);
  });

  it('nothing is asked, approved or used without its entry', () => {
    const office = setUp();
    const { approvals, read, approve, email, ended } = office;
    approvals.propose(read());
    const block = () => {
      change(
        office,
        `CREATE TEMP TRIGGER full BEFORE INSERT ON main.audit_events
         BEGIN SELECT RAISE(ABORT, 'full'); END`,
      );
    };
    block();
    expect(() => approvals.propose(email())).toThrow();
    expect(() => approve()).toThrow();
    change(office, 'DROP TRIGGER temp.full');
    expect(approve()).toBe(true);
    block();
    expect(() => approvals.consume([read()], run)).toThrow();
    change(office, 'DROP TRIGGER temp.full');
    expect(approvals.consume([read()], run)).toMatchObject({ ok: true });
    approvals.propose(email());
    block();
    // Saying no, and taking back, never need one.
    const [request] = approvals.pending();
    expect(
      approvals.decide(request!.id, request!.digest, 'deny', 'session-1'),
    ).toBe(true);
    expect(ended()).toEqual(['consumed', 'denied']);
  });

  it('what is over is deleted after exactly 90 days', () => {
    const { approvals, state, open, email } = setUp();
    approvals.propose(email());
    const [request] = approvals.pending();
    approvals.decide(request!.id, request!.digest, 'deny', 'session-1');
    approvals.stop();
    state.now = START + 90 * DAY - 1;
    const before = open();
    before.start();
    expect(before.history()).toHaveLength(1);
    before.stop();
    state.now += 1;
    const after = open();
    after.start();
    expect(after.history()).toEqual([]);
  });
});

describe('a test of the controls', () => {
  it('works while every real tool is off, and again after approving', () => {
    const { approvals, approve, events } = setUp({ tools: new Set() });
    for (let count = 0; count < 25; count++) {
      expect(approvals.proposeTest().outcome).toBe('approval_required');
      expect(approvals.pending()).toMatchObject([{ test: true }]);
      expect(approve()).toBe(true);
    }
    expect(events).toHaveLength(50);
  });

  it('can never be used, and ends like the others', () => {
    const { approvals, approve, state, ended, events, caller } = setUp();
    approvals.proposeTest();
    const { parameters } = approvals.pending()[0]!;
    approve();
    const modelText = JSON.stringify({ tool: 'email.send', parameters });
    for (const taskId of [caller.taskId, 'approval-test']) {
      const wanted = { caller: { ...caller, taskId }, modelText };
      expect(approvals.consume([wanted], run).ok).toBe(false);
    }
    state.now += 60 * MINUTE;
    approvals.recheck();
    expect(ended()).toEqual(['expired']);
    // Long after it was tried, that is no news.
    expect(events).toEqual(['approval-requested', 'approval-approved']);
  });
});
