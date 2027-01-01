import { randomUUID } from 'node:crypto';
import {
  LONGEST_CONTEXT,
  type ConversationSummary,
  type LiveEvent,
} from '@office/shared';
import { describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import type { AiJob, AiResult } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import { createMemories } from '../memories/memories.ts';
import type { Storage } from '../storage/database.ts';
import { TEST_ORIGIN, openTestStorage } from '../testing.ts';
import { titleFrom } from './conversationStore.ts';
import { createConversations } from './conversations.ts';

const SOPHIE = 'agent-01';
const WILL = 'agent-02';

type Answer = (job: AiJob) => Promise<string>;

/** One run of the office. Another one with the same storage is a restart. */
function run(
  storage: Storage = openTestStorage(),
  answer: Answer = () => Promise.resolve('Yes'),
) {
  const clock = { now: Date.UTC(2030, 0, 1) };
  const jobs: AiJob[] = [];
  const events: LiveEvent[] = [];
  const problems: string[] = [];
  const roster = createRoster(storage);
  const live = {
    publish: (event: LiveEvent) => events.push(event),
    record: () => {},
    add: () => {},
  };
  const ai = {
    status: () => Promise.resolve({ status: 'disabled' as const }),
    async generate(job: AiJob) {
      // What the model really gets is decided when it starts.
      jobs.push({
        ...job,
        messages: job.onStart?.(TEST_ORIGIN) ?? job.messages,
      });
      const text = await answer(job);
      job.onText?.(text);
      return {
        complete: true,
        provider: 'test',
        model: 'test:1',
        simulated: true,
      } as AiResult;
    },
  };
  const memories = createMemories({
    storage,
    ai,
    roster,
    live,
    wordsOf: () => undefined,
  });
  const conversations = createConversations({
    storage,
    ai,
    roster,
    live,
    memories,
    now: () => clock.now,
    saveEvery: 1_000,
    onProblem: (problem) => problems.push(problem),
  });
  conversations.start();
  const create = (agentId = SOPHIE, more: object = {}) => {
    const id = randomUUID();
    conversations.create({ id, agentId, ...more });
    return id;
  };
  const ask = async (id: string, text: string) => {
    clock.now += 1_000;
    const after = (await view(id)).turns.at(-1)?.id ?? 0;
    const asked = conversations.ask(id, { text, language: 'en-GB', after });
    if (typeof asked === 'string') return asked;
    await asked.done;
    return jobs.at(-1)!.messages;
  };
  const view = async (id: string, before?: number) => {
    const found = await conversations.view(id, before);
    if (typeof found === 'string') throw new Error(found);
    return found;
  };
  const one = (id: string): ConversationSummary =>
    conversations.list().find((each) => each.id === id)!;
  return {
    storage,
    clock,
    jobs,
    events,
    problems,
    memories,
    conversations,
    create,
    ask,
    view,
    one,
  };
}

/** Everything in the database as one text. */
const everything = ({ database }: Storage) =>
  database
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
    .all()
    .flatMap(({ name }) =>
      database.prepare(`SELECT * FROM "${String(name)}"`).all(),
    )
    .flatMap((row) =>
      Object.values(row).map((value) =>
        value instanceof Uint8Array
          ? Buffer.from(value).toString('latin1')
          : String(value),
      ),
    )
    .join('\n');

const untilStopped: Answer = ({ signal, onText }) => {
  onText?.('Half');
  return new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => {
      reject(new AiError('cancelled'));
    });
  });
};

/** The first message of a conversation. */
const first = (text: string) =>
  ({ text, language: 'en-GB', after: 0 }) as const;

describe('several conversations with one employee', () => {
  it('stay separate, with a project of their own', async () => {
    const { create, ask, jobs } = run();
    const garden = create(SOPHIE, { context: 'Project Garden: budget 300' });
    const house = create(SOPHIE, { context: 'Project House: new roof' });
    const plain = create();
    await ask(garden, 'Which flowers?');
    await ask(house, 'Which tiles?');
    await ask(plain, 'Hello');
    await ask(garden, 'And trees?');
    const [first, second, third, fourth] = jobs.map(({ messages }) =>
      JSON.stringify(messages),
    );
    expect(first).toContain('budget 300');
    expect(second).toContain('new roof');
    expect(second).not.toMatch(/Garden|flowers/);
    expect(third).not.toMatch(/Project|project of the CEO|flowers|tiles/);
    expect(fourth).toMatch(/budget 300.*flowers.*And trees/);
    expect(fourth).not.toContain('tiles');
    expect(jobs[0]!.messages[0]!.content).toContain('They allow nothing new');
  });

  it('are answered one at a time by the same employee', async () => {
    const { create, conversations, view } = run(undefined, untilStopped);
    const one = create();
    const other = create();
    const will = create(WILL);
    const asked = conversations.ask(one, first('First'));
    expect(conversations.ask(other, first('Second'))).toBe('already_answering');
    expect((await view(other)).turns).toEqual([]);
    expect(conversations.ask(will, first('Third'))).toBeTypeOf('object');
    // Stopping another conversation doesn't stop this one.
    conversations.stop(other);
    expect((await view(one)).turns[0]?.state).toBe('writing');
    conversations.stopAll();
    if (typeof asked !== 'string') await asked.done;
    expect((await view(one)).turns[0]).toMatchObject({
      answer: 'Half',
      state: 'cancelled',
    });
  });

  it('get a title from the first message, until the CEO chooses one', async () => {
    const { create, ask, one, conversations } = run();
    const id = create();
    expect(one(id).title).toBe('');
    await ask(id, 'Plan my week\nwith two meetings');
    expect(one(id)).toMatchObject({
      title: 'Plan my week with two meetings',
      messages: 1,
      version: 1,
    });
    expect(conversations.change(id, { version: 1, title: 'Week' })).toEqual(
      one(id),
    );
    await ask(id, 'More');
    expect(one(id)).toMatchObject({ title: 'Week', version: 2 });
    expect(conversations.change(id, { version: 1, title: 'Old' })).toBe(
      'outdated',
    );
    expect(titleFrom('word '.repeat(40)).length).toBeLessThanOrEqual(61);
    expect(titleFrom('😀'.repeat(60))).not.toMatch(/[\uD800-\uDBFF]…/);
  });

  it('can be put aside, and are then only read', async () => {
    const { create, ask, one, view, conversations } = run();
    const id = create();
    await ask(id, 'Hello');
    conversations.change(id, { version: 1, archived: true });
    expect(one(id).archivedAt).not.toBeNull();
    expect(await ask(id, 'Again')).toBe('archived');
    expect((await view(id)).turns).toHaveLength(1);
    conversations.change(id, { version: 2, archived: false });
    expect(await ask(id, 'Again')).toBeTypeOf('object');
  });

  it('are deleted with everything in them', async () => {
    const { create, ask, storage, conversations, memories } = run();
    memories.add({
      id: randomUUID(),
      kind: 'project',
      text: 'Aurora ends in Kyoto',
      audience: { type: 'everyone' },
    });
    const id = create(SOPHIE, { context: 'Notes' });
    const kept = create(WILL);
    await ask(id, 'How is Aurora?');
    await ask(kept, 'How is Aurora?');
    const count = (table: string) =>
      storage.database.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n;
    expect(count('turn_memories')).toBe(2);
    expect(conversations.remove(id)).toBe(true);
    expect(conversations.remove(id)).toBe(false);
    expect(count('conversation_turns')).toBe(1);
    expect(count('turn_memories')).toBe(1);
    conversations.removeAll();
    expect(conversations.list()).toEqual([]);
    expect(count('conversation_turns')).toBe(0);
  });

  it('are deleted for good while an answer is written', async () => {
    const { create, conversations, storage, problems } = run(
      undefined,
      untilStopped,
    );
    const id = create();
    const asked = conversations.ask(id, first('Hello'));
    conversations.remove(id);
    if (typeof asked !== 'string') await asked.done;
    expect(
      storage.database.prepare('SELECT * FROM conversation_turns').all(),
    ).toEqual([]);
    expect(problems).toEqual([]);
  });

  it('refuse a project with a secret, and strangers', () => {
    const { conversations, create } = run();
    const id = randomUUID();
    const context = 'The password is banana';
    expect(conversations.create({ id, agentId: SOPHIE, context })).toBe(
      'contains_secret',
    );
    expect(conversations.change(create(), { version: 1, context })).toBe(
      'contains_secret',
    );
    expect(conversations.create({ id, agentId: 'nobody' })).toBe('not_found');
    conversations.create({ id, agentId: SOPHIE });
    // Sent twice.
    expect(conversations.create({ id, agentId: SOPHIE })).toBeTypeOf('object');
    expect(conversations.create({ id, agentId: WILL })).toBe('outdated');
    expect(conversations.list()).toHaveLength(2);
  });

  it('never send more than fits, with the longest project', async () => {
    const { create, ask, jobs } = run(undefined, () =>
      Promise.resolve('a'.repeat(1_500)),
    );
    const id = create(SOPHIE, { context: 'c'.repeat(LONGEST_CONTEXT) });
    for (let count = 0; count < 6; count++) await ask(id, 'q'.repeat(3_500));
    for (const { messages } of jobs) {
      const [, ...others] = messages;
      const size = others.reduce((sum, { content }) => sum + content.length, 0);
      expect(size + LONGEST_CONTEXT).toBeLessThanOrEqual(6_200);
    }
  });

  it('show long ones in parts', async () => {
    const { create, ask, view } = run();
    const id = create();
    for (let count = 1; count <= 103; count++) await ask(id, `No ${count}`);
    const latest = await view(id);
    expect(latest.earlier).toBe(true);
    expect(latest.turns).toHaveLength(100);
    const before = await view(id, latest.turns[0]!.id);
    expect(before.earlier).toBe(false);
    expect(before.turns.map(({ question }) => question)).toEqual([
      'No 1',
      'No 2',
      'No 3',
    ]);
  });
});

describe('after a restart', () => {
  it('a conversation goes on with all that was said', async () => {
    const before = run();
    before.memories.add({
      id: randomUUID(),
      kind: 'project',
      text: 'Aurora ends in Kyoto',
      audience: { type: 'private', agentId: SOPHIE },
    });
    const id = before.create(SOPHIE, { context: 'Only for tests' });
    const first = await before.ask(id, 'Como vai o projeto Aurora?');
    const shown = await before.view(id);
    expect(shown.turns[0]).toMatchObject({
      memories: 1,
      model: 'test:1',
      simulated: true,
    });

    const after = run(before.storage);
    expect(await after.view(id)).toEqual(shown);
    after.clock.now += 60_000;
    const next = await after.ask(id, 'ok');
    // Exactly what the model got before, with the memory and the language.
    expect(next.slice(0, 2)).toEqual(first);
    expect(JSON.stringify(first)).toContain('Aurora ends in Kyoto');
    expect((next.at(-1) as { content: string }).content).toContain('português');
  });

  // A place and no month, because every request also holds today's date.
  it('a memory that was deleted meanwhile is not given again', async () => {
    const before = run();
    const memoryId = randomUUID();
    before.memories.add({
      id: memoryId,
      kind: 'project',
      text: 'Aurora ends in Kyoto',
      audience: { type: 'everyone' },
    });
    const id = before.create();
    await before.ask(id, 'How is Aurora?');
    const after = run(before.storage);
    after.memories.remove(memoryId);
    after.clock.now += 60_000;
    expect(JSON.stringify(await after.ask(id, 'And now?'))).not.toContain(
      'Kyoto',
    );
  });

  it('an answer that was cut keeps its words, and is never repeated', async () => {
    const before = run(undefined, (job) => {
      job.onText?.('One ');
      before.clock.now += 2_000;
      job.onText?.('two ');
      job.onText?.('three');
      return new Promise(() => {});
    });
    const id = before.create();
    before.conversations.ask(id, first('Count'));
    // The process is gone without a word.
    const after = run(before.storage);
    expect((await after.view(id)).turns).toMatchObject([
      { question: 'Count', answer: 'One two ', state: 'interrupted' },
    ]);
    expect(after.jobs).toEqual([]);
    after.clock.now += 60_000;
    expect(await after.ask(id, 'Go on')).toHaveLength(4);
  });

  it('one that ended in order is marked in the same way', async () => {
    const before = run(undefined, untilStopped);
    const id = before.create();
    before.conversations.ask(id, first('Count'));
    before.conversations.close();
    await before.conversations.settled();
    expect((await before.view(id)).turns[0]).toMatchObject({
      answer: 'Half',
      state: 'interrupted',
    });
  });
});

describe('saved conversations', () => {
  it('have no readable word in the database', async () => {
    const { storage, create, ask } = run(undefined, () =>
      Promise.resolve('Horizon answer'),
    );
    const id = create(SOPHIE, {
      title: 'Horizon title',
      context: 'Horizon context',
    });
    await ask(id, 'Horizon question');
    expect(everything(storage)).toContain(id);
    expect(everything(storage)).not.toContain('Horizon');
  });

  it('notice words that were moved to another place', async () => {
    const { storage, create, ask, view, one, problems } = run();
    const id = create();
    const other = create(WILL);
    await ask(id, 'For Sophie');
    await ask(other, 'For Will');
    // The database itself doesn't let a turn move with its messages.
    expect(() =>
      storage.database
        .prepare('UPDATE conversation_turns SET conversation_id = ?')
        .run(other),
    ).toThrow('FOREIGN KEY');
    const [own] = storage.database
      .prepare('SELECT id FROM messages WHERE conversation_id = ?')
      .all(id);
    storage.database
      .prepare(
        `UPDATE message_parts SET content = (SELECT content FROM message_parts
           WHERE message_id = ?)
         WHERE message_id IN (SELECT id FROM messages
           WHERE conversation_id = ? AND role = 'assistant')`,
      )
      .run(own!.id!, other);
    expect((await view(id)).turns).toHaveLength(1);
    expect((await view(other)).turns).toEqual([]);
    expect(problems).toHaveLength(1);
    storage.database
      .prepare(
        'UPDATE conversations SET title = (SELECT title FROM conversations WHERE id = ?) WHERE id = ?',
      )
      .run(id, other);
    expect(one(id).title).toBe('For Sophie');
    expect(one(other)).toBeUndefined();
  });
});

describe('messages sent again', () => {
  const texts = (turns: readonly { question: string }[]) =>
    turns.map(({ question }) => question);
  const send = (
    { conversations }: ReturnType<typeof run>,
    id: string,
    text: string,
    after: number,
  ) => {
    const asked = conversations.ask(id, { text, language: 'en-GB', after });
    return typeof asked === 'string' ? asked : 'taken';
  };

  it('are not asked twice, however late they arrive', async () => {
    const office = run();
    const id = office.create();
    await office.ask(id, 'One');
    const after = (await office.view(id)).turns.at(-1)!.id;
    await office.ask(id, 'Two');
    expect(send(office, id, 'Two', after)).toBe('taken');
    await office.ask(id, 'Three');
    expect(send(office, id, 'Two', after)).toBe('taken');
    // Also when the clock was put back, and after a restart.
    office.clock.now -= 1_000_000;
    await office.ask(id, 'Four');
    const later = run(office.storage);
    expect(send(later, id, 'Two', after)).toBe('taken');
    expect(texts((await later.view(id)).turns)).toEqual([
      'One',
      'Two',
      'Three',
      'Four',
    ]);
    expect(office.jobs).toHaveLength(4);
    expect(later.jobs).toEqual([]);
  });

  it('can be meant, once the page has seen the first one', async () => {
    const office = run();
    const id = office.create();
    for (let i = 0; i < 3; i++) await office.ask(id, 'Go on');
    expect(texts((await office.view(id)).turns)).toEqual([
      'Go on',
      'Go on',
      'Go on',
    ]);
    expect(office.jobs).toHaveLength(3);
  });

  it('replace an attempt without an answer only once', async () => {
    const office = run(undefined, () => Promise.reject(new Error('Broken')));
    const id = office.create();
    await office.ask(id, 'Hello');
    const { id: failed } = (await office.view(id)).turns[0]!;
    await office.ask(id, 'Hello');
    expect(office.jobs).toHaveLength(2);
    // The first attempt is gone, but the page has seen nothing newer.
    expect(send(office, id, 'Hello', failed)).toBe('taken');
    expect(send(office, id, 'Hello', 0)).toBe('taken');
    expect(office.jobs).toHaveLength(2);
    expect((await office.view(id)).turns).toHaveLength(1);
  });

  it('are refused as something else if the page is behind', async () => {
    const office = run();
    const id = office.create();
    const other = office.create();
    await office.ask(id, 'One');
    expect(send(office, id, 'Two', 0)).toBe('outdated');
    // The same words in another conversation are another message.
    expect(send(office, other, 'One', 0)).toBe('taken');
    expect(texts((await office.view(id)).turns)).toEqual(['One']);
    // One that has arrived is confirmed also in the archive, others are not.
    const { version } = office.one(id);
    office.conversations.change(id, { version, archived: true });
    expect(send(office, id, 'One', 0)).toBe('taken');
    expect(send(office, id, 'Two', 0)).toBe('archived');
    await office.conversations.settled();
  });

  it('are not held up by a message that is damaged', async () => {
    const office = run();
    const id = office.create();
    await office.ask(id, 'One');
    const { id: seen } = (await office.view(id)).turns[0]!;
    await office.ask(id, 'Two');
    office.storage.database
      .prepare(
        `UPDATE message_parts SET content = zeroblob(40) WHERE message_id IN
           (SELECT id FROM messages WHERE turn_id > ?)`,
      )
      .run(seen);
    const { turns } = await office.view(id);
    expect(texts(turns)).toEqual(['One']);
    await office.ask(id, 'Three');
    expect(send(office, id, 'Three', seen)).toBe('taken');
    expect(texts((await office.view(id)).turns)).toEqual(['One', 'Three']);
    expect(office.jobs).toHaveLength(3);
  });
});
