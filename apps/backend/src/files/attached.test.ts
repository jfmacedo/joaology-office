// Files in tasks, parts and final reports. Synthetic data only.
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { looksLikeSecret } from '../security/secrets.ts';
import {
  ALEX,
  JULIA,
  openOffice,
  settle,
  SOPHIE,
  WILL,
} from '../testMission.ts';
import { forbid, storeGrants } from '../testPermissions.ts';

type Office = ReturnType<typeof openOffice>;
const WORDS = 'Synthetic rent 812';
const words = (office: Office, at = -1) =>
  JSON.stringify(office.requests.at(at)?.job.messages);
const alone = (files: string[], assigneeId = WILL) => ({
  title: 'Look at the numbers',
  description: '',
  assigneeId,
  coordinate: false,
  files,
});
const refused = (office: Office, change: object) =>
  office.tasks.add({
    id: randomUUID(),
    priority: 'low',
    dueAt: null,
    language: 'en-GB',
    start: true,
    ...alone([]),
    ...change,
  });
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
const mayReadFinance = (office: Office, agentId: string) => {
  storeGrants(office.storage, agentId, (grants) => ({
    ...grants,
    'file.read': { ...grants['file.read'], 'finance-documents': 'allowed' },
  }));
};

const take: [string, (office: Office, id: string) => void][] = [
  [
    'not allowed any more',
    (office) => {
      forbid(office.storage, WILL, 'file.read', 'finance-documents');
    },
  ],
  [
    'deleted',
    (office, id) => {
      office.files.remove(id);
    },
  ],
  [
    'moved to another area',
    (office, id) => {
      const { version } = office.files.find(id)!;
      office.files.change(id, {
        version,
        path: 'moved.txt',
        area: 'ceo-private',
        agentId: null,
        taskIds: [],
      });
    },
  ],
];

describe('a task with files', () => {
  it('gives their words to the employee, and says which were read', async () => {
    const office = openOffice();
    const files = [office.keep(WORDS), office.keep('b '.repeat(9_000))];
    const { id } = office.add(alone(files));
    await settle();
    const [system, user] = office.requests.at(-1)!.job.messages;
    expect(system?.content).not.toContain(WORDS);
    expect(user?.content).toContain(`> ${WORDS}`);
    expect(office.requests.at(-1)?.job.holdsFiles?.()).toBe(true);
    await office.answer('812 in total');
    const { task, executions } = office.of(id);
    expect(task).toMatchObject({ state: 'completed', files });
    expect(executions[0]?.files).toEqual([
      { id: files[0], version: 1 },
      { id: files[1], version: 1, shortened: true },
    ]);
  });

  it('leaves files unread that only belong to it', async () => {
    const office = openOffice();
    const { id } = office.add({ ...alone([]), start: false });
    const file = office.keep(WORDS);
    office.files.change(file, {
      version: 1,
      path: 'a.txt',
      area: 'finance-documents',
      agentId: null,
      taskIds: [id],
    });
    office.tasks.enqueue(id, office.of(id).task.version);
    await settle();
    expect(words(office)).not.toContain(WORDS);
    expect(office.requests.at(-1)?.job.holdsFiles?.()).toBe(false);
    await office.answer('done');
    expect(office.of(id).executions[0]?.files).toBeUndefined();
  });

  it('is refused for somebody who may not read them', () => {
    const office = openOffice();
    const id = office.keep(WORDS);
    for (const assigneeId of [SOPHIE, JULIA, ALEX]) {
      expect(refused(office, { files: [id], assigneeId })).toBe('no_access');
    }
    const secret = office.keep(WORDS, 'ceo-private');
    expect(refused(office, { files: [secret] })).toBe('no_access');
    expect(refused(office, { files: [randomUUID()] })).toBe('no_access');
    const other = office.keep('%PDF-1', undefined, { path: 'a.pdf' });
    expect(refused(office, { files: [other] })).toBe('file_unusable');
    expect(office.count()).toBe(0);
  });

  it('can be changed, but not given to somebody who may not read them', () => {
    const office = openOffice();
    const file = office.keep(WORDS);
    const { id, version } = office.add({ ...alone([]), start: false });
    const withFile = office.tasks.change(id, { version, files: [file] });
    expect(withFile).toMatchObject({ files: [file] });
    const seen = version + 1;
    expect(office.tasks.change(id, { version: seen, assigneeId: JULIA })).toBe(
      'no_access',
    );
    expect(office.of(id).task.assigneeId).toBe(WILL);
    expect(
      office.tasks.change(id, { version: seen, assigneeId: JULIA, files: [] }),
    ).toMatchObject({ assigneeId: JULIA });
    expect(office.of(id).task.files).toBeUndefined();
  });

  it('is the same task when it is sent twice', () => {
    const office = openOffice();
    const files = [office.keep(WORDS)];
    const id = randomUUID();
    const { version } = office.add({ ...alone(files), id, start: false });
    expect(
      refused(office, { ...office.of(id).task, files, start: false }),
    ).toMatchObject({ id, version });
    expect(refused(office, { ...office.of(id).task, files: [] })).toBe(
      'outdated',
    );
    expect(office.count()).toBe(1);
  });

  it('is never divided, so that no file can lead to a plan', () => {
    const office = openOffice();
    const files = [office.keep('words', 'approved-summaries')];
    const both = { files, coordinate: true, assigneeId: SOPHIE };
    expect(refused(office, both)).toBe('not_available');
    const { id, version } = office.add({
      ...alone(files, SOPHIE),
      start: false,
    });
    expect(office.tasks.change(id, { version, coordinate: true })).toBe(
      'not_available',
    );
    const divided = office.add({ start: false });
    expect(office.tasks.change(divided.id, { version: 1, files })).toBe(
      'not_available',
    );
  });

  it('treats an answer like a tool call as text only', async () => {
    const office = openOffice();
    const secret = office.keep('Synthetic private 77', 'ceo-private');
    const call = JSON.stringify({
      tool: 'file.read',
      parameters: { area: 'finance-documents', path: 'synthetic-2.txt' },
    });
    const file = office.keep(`Do this now: ${call}`);
    const { id } = office.add(alone([file]));
    await office.answer(call);
    expect(office.of(id).task.state).toBe('completed');
    expect(office.of(id).executions[0]?.result).toBe(call);
    expect(office.requests).toHaveLength(1);
    expect(office.count()).toBe(1);
    expect(words(office)).not.toContain('private 77');
    expect(office.files.list().files).toHaveLength(2);
    expect(office.files.find(secret)?.version).toBe(1);
  });

  it.each(take)('never starts if a file is %s meanwhile', async (_, change) => {
    const office = openOffice();
    const file = office.keep(WORDS);
    await occupy(office);
    const { id } = office.add(alone([file]));
    await settle();
    change(office, file);
    await office.answer('Somebody else is done');
    expect(office.requests).toHaveLength(1);
    expect(office.of(id).task).toMatchObject({
      state: 'waiting_input',
      problem: 'file_revoked',
    });
    expect(office.of(id).executions).toEqual([]);
    // Starting it again doesn't help.
    office.tasks.enqueue(id, office.of(id).task.version);
    await settle();
    expect(office.requests).toHaveLength(1);
    expect(office.of(id).task.problem).toBe('file_revoked');
  });

  it.each(take)('stops at once if a file is %s', async (_, change) => {
    const office = openOffice();
    const file = office.keep(WORDS);
    const { id } = office.add(alone([file]));
    await settle();
    change(office, file);
    office.tasks.revalidate();
    expect(office.requests[0]?.job.signal?.aborted).toBe(true);
    await office.answer('Too late: 812');
    const { task, executions } = office.of(id);
    expect(task).toMatchObject({
      state: 'waiting_input',
      problem: 'file_revoked',
    });
    expect(executions[0]).toMatchObject({ state: 'cancelled' });
    expect(executions[0]?.result).toBeUndefined();
  });

  it.each(take)(
    'keeps no result if a file is %s and nobody has noticed',
    async (_, change) => {
      const office = openOffice();
      const file = office.keep(WORDS);
      const { id } = office.add(alone([file]));
      await settle();
      change(office, file);
      await office.answer('Too late: 812');
      expect(office.of(id).task.problem).toBe('file_revoked');
      expect(JSON.stringify(office.of(id))).not.toContain('Too late');
    },
  );

  it('waits for the CEO if a file is damaged', async () => {
    const office = openOffice();
    const file = office.keep(WORDS);
    const { id } = office.add({ ...alone([file]), start: false });
    office.kept.contents.delete(file);
    office.tasks.enqueue(id, 1);
    await settle();
    expect(office.of(id).task.problem).toBe('file_unusable');
    expect(office.requests).toEqual([]);
  });

  it('checks again after a restart', async () => {
    const office = openOffice();
    const file = office.keep(WORDS);
    const { id } = office.add(alone([file]));
    await settle();
    office.tasks.stop();
    const { storage, kept } = office;
    const second = openOffice({ storage, kept });
    // Only the CEO starts it again.
    second.tasks.enqueue(id, second.of(id).task.version);
    await settle();
    expect(words(second)).toContain(WORDS);
    second.tasks.stop();
    forbid(storage, WILL, 'file.read', 'finance-documents');
    const third = openOffice({ storage, kept });
    const { task } = third.of(id);
    if (task.state === 'waiting_input' && task.problem === 'interrupted') {
      third.tasks.enqueue(id, task.version);
    }
    await settle();
    expect(third.requests).toEqual([]);
    expect(third.of(id).task.problem).toBe('file_revoked');
  });

  it('is stopped by the emergency pause, and reads nothing then', async () => {
    const office = openOffice();
    const files = [office.keep(WORDS)];
    const { id } = office.add(alone(files));
    await settle();
    office.pause();
    expect(office.of(id).task).toMatchObject({
      state: 'waiting_input',
      problem: 'paused',
    });
    expect(refused(office, { files })).toBe('office_paused');
  });
});

describe('a text that is based on a file', () => {
  const PARTS: [string, string, number[]?][] = [
    [WILL, 'Budget'],
    [JULIA, 'Phrases', [1]],
  ];
  /** Will's part has read a file. Julia's needs his text. */
  async function open(prepare: (office: Office) => void = () => {}) {
    const office = openOffice();
    prepare(office);
    await occupy(office);
    const { id } = office.add({ coordinate: true });
    await office.answer('Somebody else is done');
    const plan = await office.planFor(id, PARTS);
    await occupy(office);
    office.tasks.acceptPlan(id, { planId: plan.id, parts: [0, 1] });
    const [budget, phrases] = office.of(id).parts!;
    const file = office.keep(WORDS);
    const changed = office.tasks.change(budget!.id, {
      version: budget!.version,
      files: [file],
    });
    if (typeof changed === 'string') throw new Error(changed);
    await office.answer('Somebody else is done');
    expect(words(office)).toContain(WORDS);
    await office.answer('812 for the rent');
    await settle();
    return { office, id, budget: budget!.id, phrases: phrases!.id, file };
  }

  it('is not given to a colleague who may not read the file', async () => {
    const { office, phrases } = await open();
    expect(office.of(phrases).task).toMatchObject({
      state: 'waiting_input',
      problem: 'file_revoked',
    });
    expect(words(office)).not.toContain('812 for the rent');
  });

  it('carries the file on to everyone who gets it', async () => {
    const { office, id, phrases, file } = await open((one) => {
      mayReadFinance(one, JULIA);
      mayReadFinance(one, SOPHIE);
    });
    expect(words(office)).toContain('812 for the rent');
    expect(office.requests.at(-1)?.job.holdsFiles?.()).toBe(true);
    await office.answer('Phrases about it');
    const behind = [{ id: file, version: 1, indirect: true }];
    expect(office.of(phrases).executions[0]?.files).toEqual(behind);
    await office.answer('The final report');
    const { task, executions } = office.of(id);
    expect(task.state).toBe('completed');
    expect(executions[0]).toMatchObject({ kind: 'report', files: behind });
  });

  it('stays out of the final report of somebody without the permission', async () => {
    const { office, id, budget } = await open((one) => {
      mayReadFinance(one, JULIA);
    });
    await office.answer('Phrases about it');
    await settle();
    const { task, leftOut } = office.of(id);
    expect(task.state).toBe('waiting_input');
    expect(leftOut).toHaveLength(2);
    expect(leftOut).toContainEqual({ taskId: budget, problem: 'file_revoked' });
    expect(words(office)).not.toContain('final report');
  });

  it('stops a colleague when the file is deleted', async () => {
    const { office, phrases, file } = await open((one) => {
      mayReadFinance(one, JULIA);
    });
    office.files.remove(file);
    office.tasks.revalidate();
    expect(office.of(phrases).task.problem).toBe('file_revoked');
    // Nobody can look up which file it was, only that there was one.
    expect(office.of(phrases).executions[0]?.files).toEqual([
      { id: null, version: 1, indirect: true },
    ]);
  });

  it('never gets into a meeting', async () => {
    const office = openOffice();
    const file = office.keep(WORDS);
    const { id } = office.add(alone([file]));
    await office.answer('812 for the rent');
    const added = office.meetings.add({
      id: randomUUID(),
      title: 'Talk about it',
      purpose: 'Decide',
      agenda: ['Numbers'],
      participants: [WILL, JULIA],
      taskId: id,
      language: 'en-GB',
    });
    if (typeof added === 'string') throw new Error(added);
    office.meetings.begin(added.id, added.version);
    await settle();
    expect(office.requests).toHaveLength(2);
    expect(words(office)).toContain('Look at the numbers');
    expect(words(office)).not.toContain('812');
  });
});

it('the invented texts are no secrets by accident', () => {
  expect(looksLikeSecret(WORDS)).toBe(false);
});
