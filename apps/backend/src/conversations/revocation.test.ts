// A memory that is taken away while messages wait, run or are in the history.
// Synthetic data only.
// Places stand for what must not be given: every request also holds the date,
// so the name of a month could be in it by chance.
import { randomUUID } from 'node:crypto';
import type { Audience } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import type { AiJob, AiResult } from '../ai/ai.ts';
import { createQueue } from '../ai/queue.ts';
import { createMemories } from '../memories/memories.ts';
import { TEST_ORIGIN, openTestStorage } from '../testing.ts';
import { createConversations } from './conversations.ts';

const [SOPHIE, WILL] = ['agent-01', 'agent-02'];
const EVERYONE: Audience = { type: 'everyone' };
const ONLY_WILL: Audience = { type: 'private', agentId: WILL };

function open() {
  const storage = openTestStorage();
  const roster = createRoster(storage);
  const queue = createQueue({ stopMs: 20 });
  /** What the model has really been asked, and how to answer it. */
  const asked: { text: string; say: (text: string, end?: boolean) => void }[] =
    [];
  const live = { publish: () => {}, record: () => {}, add: () => {} };
  const ai = {
    status: () => Promise.resolve({ status: 'disabled' as const }),
    generate: (job: AiJob) => {
      let { messages } = job;
      const onStart = () => {
        messages = job.onStart?.(TEST_ORIGIN) ?? messages;
      };
      const ticket = { ...job, onStart, lane: { id: 'test', limit: 1 } };
      return queue.run(
        ticket,
        (_onWriting, signal) =>
          new Promise<AiResult>((resolve, reject) => {
            signal.throwIfAborted();
            signal.addEventListener('abort', () => {
              reject(signal.reason as Error);
            });
            asked.push({
              text: JSON.stringify(messages),
              say: (text, end = true) => {
                job.onText?.(text);
                if (end) {
                  resolve({
                    complete: true,
                    model: 'test:1',
                    simulated: true,
                  } as AiResult);
                }
              },
            });
          }),
      );
    },
  };
  const memories = createMemories({
    storage,
    roster,
    live,
    ai,
    wordsOf: () => undefined,
  });
  const conversations = createConversations({
    storage,
    ai,
    roster,
    live,
    memories,
  });
  conversations.start();
  const create = (agentId: string) => {
    const id = randomUUID();
    conversations.create({ id, agentId });
    return id;
  };
  const view = async (id: string) => {
    const found = await conversations.view(id);
    if (typeof found === 'string') throw new Error(found);
    return found;
  };
  /** Returns as soon as the message waits or runs. */
  const ask = async (id: string, text: string) => {
    const after = (await view(id)).turns.at(-1)?.id ?? 0;
    const result = conversations.ask(id, { text, language: 'en-GB', after });
    if (typeof result === 'string') throw new Error(result);
    await new Promise((resolve) => setImmediate(resolve));
    // Not the promise itself, or this would wait for the answer.
    return { done: result.done };
  };
  const talk = async (id: string, text: string, answer: string) => {
    const { done } = await ask(id, text);
    asked.at(-1)!.say(answer);
    await done;
    return asked.at(-1)!.text;
  };
  const remember = (text = 'Aurora ends in Kyoto') => {
    const id = randomUUID();
    memories.add({ id, kind: 'project', text, audience: EVERYONE });
    return id;
  };
  const take = (id: string) =>
    memories.change(id, {
      version: 1,
      kind: 'project',
      text: 'Aurora ends in Kyoto',
      audience: ONLY_WILL,
    });
  return {
    storage,
    roster,
    memories,
    conversations,
    asked,
    create,
    view,
    ask,
    talk,
    remember,
    take,
  };
}
type Office = ReturnType<typeof open>;

const REVOKE: [string, (office: Office, id: string) => void][] = [
  ['taken away', (office, id) => void office.take(id)],
  [
    'deleted',
    (office, id) => {
      office.memories.remove(id);
    },
  ],
];

describe('a message that waits', () => {
  it.each(REVOKE)(
    'is asked without a memory that was %s meanwhile',
    async (_name, revoke) => {
      const office = open();
      const [other, own] = [office.create(WILL), office.create(SOPHIE)];
      const memory = office.remember();
      const { done: first } = await office.ask(other, 'Hello');
      const { done: second } = await office.ask(own, 'How is Aurora?');
      expect(office.asked).toHaveLength(1);
      revoke(office, memory);
      office.conversations.revalidate();
      office.asked[0]!.say('Hi');
      await first;
      await new Promise((resolve) => setImmediate(resolve));
      expect(office.asked).toHaveLength(2);
      expect(office.asked[1]!.text).toContain('How is Aurora?');
      expect(office.asked[1]!.text).not.toContain('Kyoto');
      office.asked[1]!.say('I do not know');
      await second;
      // The CEO sees that none was given.
      const [turn] = (await office.view(own)).turns;
      expect(turn).toMatchObject({ state: 'complete' });
      expect(turn?.memories).toBeUndefined();
      const left = office.storage.database
        .prepare('SELECT count(*) AS n FROM turn_memories')
        .get();
      expect(left?.n).toBe(0);
    },
  );
});

describe('an answer that is being written', () => {
  it.each(REVOKE)(
    'stops if its memory is %s, and is never read again',
    async (_name, revoke) => {
      const office = open();
      const id = office.create(SOPHIE);
      const memory = office.remember();
      const { done } = await office.ask(id, 'How is Aurora?');
      office.asked[0]!.say('It ends in Kyoto', false);
      revoke(office, memory);
      office.conversations.revalidate();
      await done;
      const [turn] = (await office.view(id)).turns;
      expect(turn?.state).toBe('access_revoked');
      const text = await office.talk(id, 'And now?', 'No idea');
      expect(text).not.toContain('Kyoto');
    },
  );

  it('goes on if the memory was for something else', async () => {
    const office = open();
    const id = office.create(SOPHIE);
    const memory = office.remember();
    const { done } = await office.ask(id, 'Which flowers?');
    office.take(memory);
    office.conversations.revalidate();
    office.asked[0]!.say('Roses');
    await done;
    expect((await office.view(id)).turns[0]).toMatchObject({
      state: 'complete',
    });
  });
});

describe('the history of a conversation', () => {
  it.each(REVOKE)(
    'is left out once a memory behind it was %s',
    async (_name, revoke) => {
      const office = open();
      const id = office.create(SOPHIE);
      const memory = office.remember();
      await office.talk(id, 'How is Aurora?', 'It ends in Kyoto');
      // Repeats it without having been given it again.
      await office.talk(id, 'Say it once more', 'In Kyoto, as I said');
      expect(await office.talk(id, 'Thanks', 'Welcome')).toContain('Kyoto');
      revoke(office, memory);
      office.conversations.revalidate();
      const after = await office.talk(id, 'And now?', 'I do not know');
      expect(after).not.toContain('Kyoto');
      expect(after).toContain('And now?');
      // It goes on from there, and the CEO still sees everything.
      const next = await office.talk(id, 'Really?', 'Yes');
      expect(next).toContain('I do not know');
      expect(next).not.toContain('Kyoto');
      const { turns } = await office.view(id);
      expect(turns).toHaveLength(5);
      expect(JSON.stringify(turns)).toContain('It ends in Kyoto');
    },
  );

  it('stays out if the memory is given back', async () => {
    const office = open();
    const id = office.create(SOPHIE);
    const memory = office.remember();
    await office.talk(id, 'How is Aurora?', 'It ends in Kyoto, he said');
    office.take(memory);
    await office.talk(id, 'And now?', 'I do not know');
    office.memories.change(memory, {
      version: 2,
      kind: 'project',
      text: 'Aurora ends in Kyoto',
      audience: EVERYONE,
    });
    const text = await office.talk(id, 'Which flowers?', 'Roses');
    expect(text).not.toContain('he said');
    expect(text).toContain('I do not know');
  });

  it('is kept if nothing in it was taken away', async () => {
    const office = open();
    const id = office.create(SOPHIE);
    office.remember();
    const other = office.remember('The garden has roses');
    await office.talk(id, 'How is Aurora?', 'It ends in Kyoto');
    office.memories.remove(other);
    expect(await office.talk(id, 'And now?', 'Same')).toContain(
      'It ends in Kyoto',
    );
  });
});
