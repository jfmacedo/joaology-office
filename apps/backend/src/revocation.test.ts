// What happens to waiting and running work when a memory or a permission is
// taken away. Synthetic data only.
import { randomUUID } from 'node:crypto';
import type { Audience, Memory } from '@office/shared';
import { describe, expect, it } from 'vitest';
import {
  ALEX,
  JULIA,
  openOffice,
  PAUL,
  settle,
  SOPHIE,
  WILL,
} from './testMission.ts';
import { forbid } from './testPermissions.ts';

type Office = ReturnType<typeof openOffice>;
const EVERYONE: Audience = { type: 'everyone' };
const ONLY_PAUL: Audience = { type: 'private', agentId: PAUL };

const remember = (office: Office, text = 'Budget is 900 euros'): Memory => {
  const added = office.memories.add({
    id: randomUUID(),
    kind: 'fact',
    text,
    audience: EVERYONE,
  });
  if (typeof added === 'string') throw new Error(added);
  return added;
};
const change = (office: Office, { id }: Memory, to: Partial<Memory>) => {
  const { kind, text, audience, version } = {
    ...office.memories.list().memories.find((one) => one.id === id)!,
    ...to,
  };
  const changed = office.memories.change(id, {
    kind,
    text,
    audience,
    version,
  });
  if (typeof changed === 'string') throw new Error(changed);
};
const words = (office: Office) =>
  JSON.stringify(office.requests.at(-1)?.job.messages);
const order = {
  title: 'Budget',
  description: 'Of the trip',
  coordinate: false,
};
const everything = (office: Office, id: string) =>
  JSON.stringify(office.of(id));

/** Somebody else has the model, so that the next one has to wait. */
const occupy = async (office: Office) => {
  void office.ai
    .generate({
      agentId: ALEX,
      activity: 'task',
      messages: [{ role: 'user', content: 'x' }],
      maxTokens: 1,
    })
    .catch(() => undefined);
  await settle();
};

const revoke: [string, (office: Office, memory: Memory) => void][] = [
  [
    'taken away',
    (office, memory) => {
      change(office, memory, { audience: ONLY_PAUL });
    },
  ],
  [
    'deleted',
    (office, memory) => {
      office.memories.remove(memory.id);
    },
  ],
];

describe('an ordinary task', () => {
  it.each(revoke)(
    'never starts with a memory that was %s while it waited',
    async (_name, take) => {
      const office = openOffice();
      const memory = remember(office);
      await occupy(office);
      const { id } = office.add({ ...order, assigneeId: WILL });
      await settle();
      expect(office.requests).toHaveLength(1);
      take(office, memory);
      await office.answer('Somebody else is done');
      await settle();
      // Either it waits for the CEO, or the model has never seen the memory.
      expect(office.of(id).task).toMatchObject({
        state: 'waiting_input',
        problem: 'memory_revoked',
      });
      expect(office.requests).toHaveLength(1);
      const { version } = office.of(id).task;
      office.tasks.enqueue(id, version);
      await settle();
      expect(words(office)).not.toContain('900');
      await office.answer('Without it');
      expect(office.of(id).task.state).toBe('completed');
    },
  );

  it('gets the present words if they were corrected while it waited', async () => {
    const office = openOffice();
    const memory = remember(office);
    await occupy(office);
    const { id } = office.add({ ...order, assigneeId: WILL });
    await settle();
    change(office, memory, { text: 'Budget is 950 euros' });
    await office.answer('Somebody else is done');
    await settle();
    expect(office.of(id).task.state).toBe('running');
    expect(words(office)).toContain('950');
    expect(words(office)).not.toContain('900');
  });

  it.each(revoke)(
    'stops at once if its memory is %s while it runs',
    async (_name, take) => {
      const office = openOffice();
      const memory = remember(office);
      const { id } = office.add({ ...order, assigneeId: WILL });
      await settle();
      expect(words(office)).toContain('900');
      take(office, memory);
      office.tasks.revalidate();
      expect(office.of(id).task).toMatchObject({
        state: 'waiting_input',
        problem: 'memory_revoked',
      });
      await settle();
      await office.answer('Too late: 900');
      const { executions } = office.of(id);
      expect(executions).toMatchObject([
        { state: 'cancelled', problem: 'memory_revoked' },
      ]);
      expect(everything(office, id)).not.toContain('Too late');
      // The next one is not held up.
      const other = office.add({ ...order, assigneeId: JULIA });
      await settle();
      expect(office.of(other.id).task.state).toBe('running');
    },
  );

  it('keeps no result, even if nobody had time to stop it', async () => {
    const office = openOffice();
    const memory = remember(office);
    const { id } = office.add({ ...order, assigneeId: WILL });
    await settle();
    change(office, memory, { audience: ONLY_PAUL });
    await office.answer('Based on 900');
    expect(office.of(id).task.problem).toBe('memory_revoked');
    expect(everything(office, id)).not.toContain('Based on 900');
  });

  it('goes on if something else was changed', async () => {
    const office = openOffice();
    remember(office);
    const other = remember(office, 'The garden has roses');
    const { id } = office.add({ ...order, assigneeId: WILL });
    await settle();
    office.memories.remove(other.id);
    forbid(office.storage, WILL, 'file.read', 'finance-documents');
    office.tasks.revalidate();
    await office.answer('Fine');
    expect(office.of(id).task.state).toBe('completed');
  });
});

describe('a mission', () => {
  it('stops a part at once when its giver may no longer give it', async () => {
    const office = openOffice();
    const { id, parts } = await office.divided([[WILL, 'Budget']]);
    await settle();
    expect(office.of(parts[0]!.id).task.state).toBe('running');
    forbid(office.storage, SOPHIE, 'task.create', 'finance');
    office.tasks.revalidate();
    expect(office.of(parts[0]!.id).task).toMatchObject({
      state: 'waiting_input',
      problem: 'not_allowed',
    });
    expect(office.of(id).task.state).toBe('waiting_input');
  });

  it('stops a plan when its author may no longer give work', async () => {
    const office = openOffice();
    const { id } = office.add();
    await settle();
    for (const scope of [
      'operations',
      'finance',
      'education',
      'cybersecurity',
      'research',
      'development',
      'languages',
    ]) {
      forbid(office.storage, SOPHIE, 'task.create', scope);
    }
    office.tasks.revalidate();
    expect(office.of(id).task).toMatchObject({
      state: 'waiting_input',
      problem: 'not_allowed',
    });
  });

  it('stops a part that works with a result now out of reach', async () => {
    const office = openOffice();
    const { id } = await office.divided([
      [WILL, 'Budget'],
      [JULIA, 'Lesson', [1]],
    ]);
    await office.answer('Costs are 850 euros');
    await settle();
    const julia = () => office.of(id).parts![1]!;
    expect(julia().state).toBe('running');
    // Julia's own work is still allowed, but not what she was given.
    forbid(office.storage, SOPHIE, 'task.create', 'finance');
    office.tasks.revalidate();
    expect(julia()).toMatchObject({
      state: 'waiting_input',
      problem: 'not_allowed',
    });
  });
});

describe('a meeting', () => {
  const meet = async (office: Office) => {
    const added = office.meetings.add({
      id: randomUUID(),
      title: 'Budget',
      purpose: 'Agree on a budget.',
      agenda: ['Costs'],
      participants: [SOPHIE, WILL],
      taskId: null,
      language: 'en-GB',
    });
    if (typeof added === 'string') throw new Error(added);
    office.meetings.begin(added.id, added.version);
    const details = () => office.meetings.details(added.id)!;
    await settle();
    return { details };
  };

  it.each(revoke)(
    'stops at once if a memory in it is %s',
    async (_name, take) => {
      const office = openOffice();
      const memory = remember(office);
      const { details } = await meet(office);
      expect(words(office)).toContain('900');
      take(office, memory);
      office.meetings.revalidate();
      expect(details().meeting).toMatchObject({
        state: 'waiting',
        problem: 'memory_revoked',
      });
      await settle();
      await office.answer('Too late: 900');
      expect(JSON.stringify(details())).not.toContain('Too late');
    },
  );
});
