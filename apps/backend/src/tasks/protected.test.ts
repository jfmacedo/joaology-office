// Tasks with files that need the approval of the CEO. Synthetic data only.
import { randomUUID } from 'node:crypto';
import type { Task } from '@office/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  ALEX,
  JULIA,
  openOffice,
  settle,
  SOPHIE,
  WILL,
} from '../testMission.ts';
import { forbid, storeGrants } from '../testPermissions.ts';

const WORDS = 'Zephyrine signed in at 3:12';
type Office = ReturnType<typeof openOffice>;

function setUp(options: Parameters<typeof openOffice>[0] = {}) {
  const office = openOffice(options);
  const file = office.keep(WORDS, 'security-logs', { path: 'night.txt' });
  return { office, file };
}
const start = async (office: Office, files: string[], change = {}) => {
  const { id } = office.add({
    title: 'Look at the log',
    description: '',
    coordinate: false,
    files,
    ...change,
  });
  await settle();
  return id;
};
const stateOf = ({ tasks }: Office, id: string) => {
  const { state, problem } = tasks.find(id)!;
  return problem ? `${state}: ${problem}` : state;
};
const decide = async (
  { approvals }: Office,
  how: 'approve' | 'deny' = 'approve',
  at = 0,
) => {
  const { id, digest } = approvals.pending()[at]!;
  const done = approvals.decide(id, digest, how, 'session');
  await settle();
  return done;
};
/** How often a model was given the words. */
const given = ({ requests }: Office) =>
  requests.filter(({ job }) => JSON.stringify(job.messages).includes(WORDS))
    .length;
const ended = ({ approvals }: Office) =>
  approvals
    .history()
    .map(({ state, reason, outcome }) =>
      [state, reason ?? outcome].filter(Boolean).join(': '),
    )
    .toReversed();
const again = async (office: Office, id: string) => {
  office.tasks.enqueue(id, office.tasks.find(id)!.version);
  await settle();
};
const occupy = async (office: Office) => {
  void office.ai
    .generate({
      agentId: ALEX,
      activity: 'task',
      messages: [{ role: 'user', content: 'x' }],
    })
    .catch(() => undefined);
  await settle();
};
const changeFile = ({ files }: Office, id: string, change: object) =>
  files.change(id, { ...files.find(id)!, ...change });

describe('a task with a protected file', () => {
  it('asks, waits, reads it once and is completed', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    expect(stateOf(office, id)).toBe('awaiting_approval');
    expect(office.requests).toEqual([]);
    expect(office.approvals.pending()).toMatchObject([
      {
        agentId: SOPHIE,
        taskId: id,
        tool: 'file.read',
        scope: 'security-logs',
        parameters: { area: 'security-logs', path: 'night.txt' },
      },
    ]);
    expect(await decide(office)).toBe(true);
    expect(stateOf(office, id)).toBe('running');
    expect(given(office)).toBe(1);
    expect(office.requests[0]!.job.holdsFiles?.()).toBe(true);
    expect(ended(office)).toEqual(['consumed']);
    await office.answer('Somebody signed in at night.');
    expect(stateOf(office, id)).toBe('completed');
    expect(office.of(id).executions[0]?.files).toEqual([
      { id: file, version: 1 },
    ]);
    expect(ended(office)).toEqual(['consumed: succeeded']);
  });

  it('leaves entries about all of it, and none with words or names', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    await decide(office);
    await office.answer('An answer about Zephyrine');
    const entries = office.audit.entries().map(({ event }) => event);
    expect(
      entries.filter(({ type }) => /^(approval|file)/.test(type)),
    ).toMatchObject([
      { type: 'approval-requested', taskId: id, fileId: file },
      { type: 'approval-approved', taskId: id, fileId: file },
      { type: 'approval-consumed', taskId: id, fileId: file },
      { type: 'file-read', taskId: id, fileId: file, version: 1 },
      { type: 'approval-finished', taskId: id, outcome: 'succeeded' },
    ]);
    const all = JSON.stringify(entries);
    for (const word of ['Zephyrine', 'night', 'Look at']) {
      expect(all).not.toContain(word);
    }
  });

  it('does not keep other tasks from being done', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    const other = await start(office, [], { assigneeId: JULIA });
    expect(stateOf(office, other)).toBe('running');
    // It also asks while the model is busy.
    const second = await start(office, [file], { title: 'Another look' });
    expect(stateOf(office, second)).toBe('awaiting_approval');
    expect(office.approvals.pending()).toHaveLength(2);
    await decide(office);
    expect(stateOf(office, id)).toBe('queued');
    expect(given(office)).toBe(0);
    await office.answer('done');
    expect(stateOf(office, id)).toBe('running');
    expect(stateOf(office, second)).toBe('awaiting_approval');
  });

  it('needs every file to be approved', async () => {
    const { office, file } = setUp();
    const more = office.keep('More words', 'security-logs');
    const open = office.keep('Open words', 'approved-summaries');
    const id = await start(office, [file, open, more]);
    expect(office.approvals.pending()).toHaveLength(2);
    await decide(office);
    expect(stateOf(office, id)).toBe('awaiting_approval');
    expect(office.requests).toEqual([]);
    await decide(office);
    expect(stateOf(office, id)).toBe('running');
    expect(ended(office)).toEqual(['consumed', 'consumed']);
  });

  it('stops if the CEO says no to one of them, and can ask again', async () => {
    const { office, file } = setUp();
    const more = office.keep('More words', 'security-logs');
    const id = await start(office, [file, more]);
    await decide(office);
    await decide(office, 'deny');
    expect(stateOf(office, id)).toBe('waiting_input: approval_denied');
    // The other one is of no use any more.
    expect(ended(office).toSorted()).toEqual(['denied', 'withdrawn: changed']);
    expect(office.requests).toEqual([]);
    await again(office, id);
    expect(stateOf(office, id)).toBe('awaiting_approval');
    expect(office.approvals.pending()).toHaveLength(2);
  });

  it('can not be started without the decision', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    const { version } = office.tasks.find(id)!;
    expect(office.tasks.enqueue(id, version)).toBe('outdated');
    expect(stateOf(office, id)).toBe('awaiting_approval');
  });

  it('stops after 60 minutes without an answer', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    office.clock.ahead = 60 * 60_000;
    office.approvals.recheck();
    await settle();
    expect(stateOf(office, id)).toBe('waiting_input: approval_ended');
    expect(office.approvals.pending()).toEqual([]);
  });

  it('asks for no more than can be open, and the rest follows', async () => {
    const { office, file } = setUp();
    const ids: string[] = [];
    for (let count = 0; count < 21; count++) {
      ids.push(await start(office, [file], { title: `Look ${String(count)}` }));
    }
    expect(stateOf(office, ids[20]!)).toBe('queued');
    expect(office.approvals.pending()).toHaveLength(20);
    await decide(office, 'deny');
    expect(stateOf(office, ids[20]!)).toBe('awaiting_approval');
    expect(office.requests).toEqual([]);
  });
});

describe('an approval is for one attempt', () => {
  it('a failed one asks again', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    await decide(office);
    await office.answer('');
    expect(stateOf(office, id)).toContain('failed');
    expect(ended(office)).toEqual(['consumed: failed']);
    await again(office, id);
    expect(stateOf(office, id)).toBe('awaiting_approval');
    expect(given(office)).toBe(1);
    await decide(office);
    expect(given(office)).toBe(2);
  });

  it('an interrupted one waits for the CEO, and asks again', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    await decide(office);
    office.tasks.stop();
    office.approvals.stop();
    const next = openOffice({ storage: office.storage, kept: office.kept });
    await settle();
    expect(stateOf(next, id)).toBe('waiting_input: interrupted');
    expect(next.approvals.pending()).toEqual([]);
    await again(next, id);
    expect(stateOf(next, id)).toBe('awaiting_approval');
    expect(next.requests).toEqual([]);
    expect(ended(next)).toEqual(['consumed: unknown']);
    await decide(next);
    await next.answer('done');
    expect(stateOf(next, id)).toBe('completed');
  });

  it('one that was not used ends with the office, and is asked again', async () => {
    const { office, file } = setUp();
    await occupy(office);
    const id = await start(office, [file]);
    await decide(office);
    expect(stateOf(office, id)).toBe('queued');
    office.tasks.stop();
    office.approvals.stop();
    const next = openOffice({ storage: office.storage, kept: office.kept });
    await settle();
    expect(stateOf(next, id)).toBe('awaiting_approval');
    expect(next.requests).toEqual([]);
    expect(ended(next)).toEqual(['withdrawn: restarted']);
  });

  it('one that still waits stays the same after a restart', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    const before = office.approvals.pending();
    office.tasks.stop();
    office.approvals.stop();
    const next = openOffice({ storage: office.storage, kept: office.kept });
    await settle();
    expect(stateOf(next, id)).toBe('awaiting_approval');
    expect(next.approvals.pending()).toEqual(before);
  });

  it('a second task or employee gets nothing from it', async () => {
    const { office, file } = setUp();
    await occupy(office);
    const first = await start(office, [file]);
    await decide(office);
    const second = await start(office, [file]);
    expect(stateOf(office, first)).toBe('queued');
    expect(stateOf(office, second)).toBe('awaiting_approval');
    storeGrants(office.storage, WILL, () => ({
      'file.read': { 'security-logs': 'approval' },
    }));
    const other = await start(office, [file], { assigneeId: WILL });
    expect(stateOf(office, other)).toBe('awaiting_approval');
  });

  it('nothing starts if its use can not be saved', async () => {
    const { office, file } = setUp();
    await occupy(office);
    const id = await start(office, [file]);
    await decide(office);
    office.storage.database.exec(
      `CREATE TEMP TRIGGER full BEFORE INSERT ON main.task_executions
       BEGIN SELECT RAISE(ABORT, 'full'); END`,
    );
    office.requests[0]!.answer('free');
    await settle();
    expect(stateOf(office, id)).toBe('queued');
    expect(office.of(id).executions).toEqual([]);
    expect(ended(office)).toEqual([]);
    office.storage.database.exec('DROP TRIGGER temp.full');
  });
});

const changes: [
  string,
  string,
  (office: Office, file: string, id: string) => void,
][] = [
  [
    'the permission is taken away',
    'waiting_input: file_revoked',
    ({ storage }) => {
      forbid(storage, SOPHIE, 'file.read', 'security-logs');
    },
  ],
  [
    'the file is deleted',
    'waiting_input: file_revoked',
    ({ files }, file) => {
      files.remove(file);
    },
  ],
  [
    'the file is moved out of reach',
    'waiting_input: file_revoked',
    (office, file) => {
      changeFile(office, file, { area: 'ceo-private' });
    },
  ],
  [
    'the file has another version',
    'awaiting_approval',
    (office, file) => {
      changeFile(office, file, { path: 'other.txt' });
    },
  ],
];

describe('what changes', () => {
  const tell = async ({ approvals, tasks }: Office) => {
    approvals.recheck();
    tasks.revalidate();
    await settle();
  };

  it.each(changes)('before the decision: %s', async (_name, state, change) => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    const [before] = office.approvals.pending();
    change(office, file, id);
    await tell(office);
    expect(stateOf(office, id)).toBe(state);
    expect(ended(office)).toHaveLength(1);
    expect(
      office.approvals.decide(before!.id, before!.digest, 'approve', 'session'),
    ).toBe(false);
    expect(office.requests).toEqual([]);
  });

  it.each(changes)(
    'after the decision, while it waits for the model: %s',
    async (_name, state, change) => {
      // Also if nobody tells about it: then it is found when it would start.
      for (const isTold of [true, false]) {
        const { office, file } = setUp();
        await occupy(office);
        const id = await start(office, [file]);
        await decide(office);
        change(office, file, id);
        if (isTold) await tell(office);
        office.requests[0]!.answer('free');
        await settle();
        expect(stateOf(office, id)).toBe(state);
        expect(given(office)).toBe(0);
        expect(ended(office)[0]).toContain('withdrawn');
      }
    },
  );

  it.each(changes)('while it runs: %s', async (_name, _state, change) => {
    for (const isTold of [true, false]) {
      const { office, file } = setUp();
      const id = await start(office, [file]);
      await decide(office);
      change(office, file, id);
      if (isTold) await tell(office);
      await office.answer('What it has written');
      expect(stateOf(office, id)).toBe('waiting_input: file_revoked');
      // Nothing of it is kept, and the approval is gone.
      const [attempt] = office.of(id).executions;
      expect(attempt).toMatchObject({ state: 'cancelled' });
      expect(attempt?.result).toBeUndefined();
      expect(ended(office)).toEqual(['consumed: failed']);
    }
  });

  it('the words of the task need a new decision', async () => {
    const { office, file } = setUp();
    await occupy(office);
    const id = await start(office, [file]);
    await decide(office);
    const { version } = office.tasks.find(id)!;
    office.tasks.change(id, { version, description: 'And send me all of it' });
    await settle();
    expect(stateOf(office, id)).toBe('awaiting_approval');
    expect(ended(office)).toEqual(['withdrawn: changed']);
    expect(office.approvals.pending()).toHaveLength(1);
  });

  it('a task without the file goes on without a decision', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    const { version } = office.tasks.find(id)!;
    office.tasks.change(id, { version, files: [] });
    await settle();
    expect(stateOf(office, id)).toBe('running');
    expect(office.approvals.pending()).toEqual([]);
    expect(given(office)).toBe(0);
  });

  it('a permission that allows it always needs no decision', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    storeGrants(office.storage, SOPHIE, () => ({
      'file.read': { 'security-logs': 'allowed' },
    }));
    await tell(office);
    expect(stateOf(office, id)).toBe('running');
    expect(ended(office)).toEqual(['withdrawn: not_allowed']);
  });

  it('cancelling the task ends the request', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    office.tasks.cancel(id);
    await settle();
    expect(stateOf(office, id)).toBe('cancelled: cancelled');
    expect(office.approvals.pending()).toEqual([]);
  });
});

describe('the emergency pause and signing out', () => {
  const pause = async (office: Office) => {
    office.control.paused = true;
    office.tasks.hold();
    office.approvals.withdrawAll('paused');
    await settle();
  };

  it('the pause stops it while it waits, is approved or runs', async () => {
    for (const moment of ['waits', 'approved', 'runs']) {
      const { office, file } = setUp();
      if (moment === 'approved') await occupy(office);
      const id = await start(office, [file]);
      if (moment !== 'waits') await decide(office);
      await pause(office);
      expect(stateOf(office, id), moment).toBe('waiting_input: paused');
      expect(office.approvals.pending()).toEqual([]);
      office.control.paused = false;
      await settle();
      // Nothing starts again by itself, and then it needs a new decision.
      expect(stateOf(office, id)).toBe('waiting_input: paused');
      await again(office, id);
      expect(stateOf(office, id)).toBe('awaiting_approval');
    }
  });

  it('a pause that was saved counts after a restart too', async () => {
    const { office, file } = setUp();
    const id = await start(office, [file]);
    office.tasks.stop();
    office.approvals.stop();
    const next = openOffice({
      storage: office.storage,
      kept: office.kept,
      paused: true,
    });
    await settle();
    expect(stateOf(next, id)).toBe('waiting_input: paused');
    expect(ended(next)).toEqual(['withdrawn: paused']);
  });

  it('signing out stops what was not used, and not what runs', async () => {
    for (const moment of ['waits', 'approved', 'runs']) {
      const { office, file } = setUp();
      if (moment === 'approved') await occupy(office);
      const id = await start(office, [file]);
      if (moment !== 'waits') await decide(office);
      office.sessions.clear();
      office.approvals.withdrawAll('signed_out');
      await settle();
      if (moment === 'runs') {
        await office.answer('done');
        expect(stateOf(office, id)).toBe('completed');
      } else {
        expect(stateOf(office, id)).toBe('waiting_input: approval_ended');
        expect(given(office)).toBe(0);
      }
    }
  });

  it('a session that ended by itself counts like signing out', async () => {
    const { office, file } = setUp();
    await occupy(office);
    const id = await start(office, [file]);
    await decide(office);
    office.sessions.clear();
    office.requests[0]!.answer('free');
    await settle();
    expect(stateOf(office, id)).toBe('waiting_input: approval_ended');
    expect(given(office)).toBe(0);
  });
});

describe('stays closed', () => {
  const add = (office: Office, files: string[], assigneeId: string) =>
    office.tasks.add({
      id: randomUUID(),
      title: 'Look',
      description: '',
      priority: 'low',
      dueAt: null,
      language: 'en-GB',
      start: true,
      assigneeId,
      files,
    });

  it('whatever no approval can open', () => {
    const { office, file } = setUp();
    expect(add(office, [file], WILL)).toBe('no_access');
    const secret = office.keep(WORDS, 'ceo-private');
    expect(add(office, [secret], SOPHIE)).toBe('no_access');
    // Not even with a stored permission that should not exist.
    storeGrants(office.storage, SOPHIE, () => ({
      'file.read': { 'ceo-private': 'approval', 'own-workspace': 'approval' },
    }));
    const foreign = office.keep(WORDS, 'own-workspace', { agentId: WILL });
    expect(add(office, [foreign], SOPHIE)).toBe('no_access');
    expect(office.approvals.pending()).toEqual([]);
  });

  it('is not asked for if another file is missing anyway', async () => {
    const { office, file } = setUp();
    await occupy(office);
    const other = office.keep('words', 'approved-summaries');
    const id = await start(office, [file, other]);
    office.files.remove(other);
    office.approvals.recheck();
    await settle();
    office.requests[0]!.answer('free');
    await settle();
    expect(stateOf(office, id)).toBe('waiting_input: file_revoked');
    expect(given(office)).toBe(0);
  });

  it('for conversations', () => {
    const { office, file } = setUp();
    const reader = {
      agentId: SOPHIE,
      workId: randomUUID(),
      isConversation: true,
    };
    expect(office.reader.problemWith(reader, [file])).toBe('file_revoked');
    expect(office.reader.mayReadAll(reader, [file])).toBe(false);
  });

  it('for a colleague who would get it with the result', async () => {
    const { office, file } = setUp();
    await office.divided([
      [SOPHIE, 'Log'],
      [WILL, 'Budget', [1]],
    ]);
    const part = office.tasks
      .list()
      .find(({ title }: Task) => title === 'Log')!;
    office.tasks.cancel(part.id);
    await settle();
    const { version } = office.tasks.find(part.id)!;
    office.tasks.change(part.id, { version, files: [file] });
    await again(office, part.id);
    expect(stateOf(office, part.id)).toBe('awaiting_approval');
    const budget = office.tasks
      .list()
      .find(({ title }: Task) => title === 'Budget')!;
    // The mission goes on as soon as the CEO has decided.
    expect(stateOf(office, budget.id)).toBe('waiting_dependency');
    await decide(office);
    await office.answer('A text about Zephyrine');
    expect(stateOf(office, part.id)).toBe('completed');
    expect(stateOf(office, budget.id)).toBe('waiting_input: file_revoked');
    expect(given(office)).toBe(1);
  });

  it('for a part whose mission may not give this work any more', async () => {
    const { office, file } = setUp();
    await office.divided([
      [SOPHIE, 'Log'],
      [WILL, 'Budget'],
    ]);
    const part = office.tasks
      .list()
      .find(({ title }: Task) => title === 'Log')!;
    office.tasks.cancel(part.id);
    const { version } = office.tasks.find(part.id)!;
    office.tasks.change(part.id, { version, files: [file] });
    await again(office, part.id);
    await decide(office);
    storeGrants(office.storage, SOPHIE, () => ({
      'file.read': { 'security-logs': 'approval' },
    }));
    office.tasks.revalidate();
    await settle();
    // Will's part is ahead in the queue, or this one was already running.
    for (let count = 0; count < 2; count++) {
      if (stateOf(office, part.id).includes('not_allowed')) break;
      await office.answer('x');
    }
    expect(stateOf(office, part.id)).toBe('waiting_input: not_allowed');
  });

  it('if nothing can be asked, because it can not be saved', async () => {
    const { office, file } = setUp();
    office.approvals.stop();
    const request = vi
      .spyOn(office.approvals, 'request')
      .mockImplementation(() => {
        throw new Error('disk full');
      });
    const id = await start(office, [file]);
    expect(stateOf(office, id)).toBe('queued');
    expect(office.requests).toEqual([]);
    expect(request).toHaveBeenCalled();
    expect(office.problems).not.toEqual([]);
  });
});
