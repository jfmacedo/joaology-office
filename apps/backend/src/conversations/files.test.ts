// Files in messages to an employee. Synthetic data only.
import { randomUUID } from 'node:crypto';
import type { ChatTurn, LiveEvent } from '@office/shared';
import { describe, expect, it } from 'vitest';
import type { AiJob, AiResult } from '../ai/ai.ts';
import { createQueue } from '../ai/queue.ts';
import { openOffice, SOPHIE, WILL } from '../testMission.ts';
import { forbid, storeGrants } from '../testPermissions.ts';
import { TEST_ORIGIN } from '../testing.ts';
import { createConversations } from './conversations.ts';

const WORDS = 'Synthetic rent 812';
const tick = () => new Promise((resolve) => setImmediate(resolve));

/** Conversations with the files of an office, and a model that a test plays. */
function open(office = openOffice()) {
  const queue = createQueue({ stopMs: 20 });
  const asked: {
    job: AiJob;
    text: string;
    say: (text: string, end?: boolean) => void;
  }[] = [];
  const events: LiveEvent[] = [];
  const ai = {
    status: () => Promise.resolve({ status: 'disabled' as const }),
    generate: (job: AiJob) => {
      let { messages } = job;
      const onStart = () => {
        messages = job.onStart?.(TEST_ORIGIN) ?? messages;
      };
      return queue.run(
        { ...job, onStart, lane: { id: 'test', limit: 1 } },
        (_onWriting, signal) =>
          new Promise<AiResult>((resolve, reject) => {
            signal.throwIfAborted();
            signal.addEventListener('abort', () => {
              reject(signal.reason as Error);
            });
            asked.push({
              job,
              text: messages.map(({ content }) => content).join('\n=====\n'),
              say: (text, end = true) => {
                job.onText?.(text);
                if (end) {
                  resolve({
                    ...TEST_ORIGIN,
                    text,
                    complete: true,
                  } as AiResult);
                }
              },
            });
          }),
      );
    },
  };
  const conversations = createConversations({
    storage: office.storage,
    ai,
    roster: office.roster,
    live: {
      publish: (event: LiveEvent) => events.push(event),
      record: () => {},
    },
    memories: office.memories,
    reader: office.reader,
    audit: office.audit,
  });
  conversations.start();
  const turns = async (id: string): Promise<readonly ChatTurn[]> => {
    const found = await conversations.view(id);
    if (typeof found === 'string') throw new Error(found);
    return found.turns;
  };
  const tell = async (id: string, text: string, files: string[] = []) => {
    const after = (await turns(id)).at(-1)?.id ?? 0;
    const message = { text, files, language: 'en-GB', after } as const;
    const result = conversations.ask(id, message);
    await tick();
    return result;
  };
  const create = (agentId = WILL) => {
    const id = randomUUID();
    conversations.create({ id, agentId });
    return id;
  };
  const say = async (text: string) => {
    asked.at(-1)!.say(text);
    await tick();
    await tick();
  };
  const last = async (id: string) => (await turns(id)).at(-1)!;
  return {
    office,
    conversations,
    asked,
    events,
    tell,
    create,
    say,
    turns,
    last,
  };
}

const close = (office: ReturnType<typeof openOffice>) => {
  forbid(office.storage, WILL, 'file.read', 'finance-documents');
};

describe('a message with files', () => {
  it('gives their words once, and keeps only which they were', async () => {
    const { office, asked, tell, create, say, last, events } = open();
    const id = create();
    const files = [office.keep(WORDS), office.keep('b '.repeat(9_000))];
    await tell(id, 'How much is the rent?', files);
    expect(asked[0]?.text).toContain(`> ${WORDS}`);
    expect(asked[0]?.job.holdsFiles?.()).toBe(true);
    await say('It is 812.');
    expect(await last(id)).toMatchObject({
      question: 'How much is the rent?',
      state: 'complete',
      files: [
        { id: files[0], version: 1 },
        { id: files[1], version: 1, shortened: true },
      ],
    });
    expect(JSON.stringify(events)).not.toContain(WORDS);
    // The next message is without them, but the answer stays.
    await tell(id, 'And in a year?');
    expect(asked[1]?.text).not.toContain(WORDS);
    expect(asked[1]?.text).toContain('It is 812.');
    // That answer can still hold words of the file.
    expect(asked[1]?.job.holdsFiles?.()).toBe(true);
    expect((await last(id)).files).toBeUndefined();
  });

  it('is refused for files that this employee may not read', async () => {
    const { office, tell, create, turns, asked } = open();
    const id = create(SOPHIE);
    const file = office.keep(WORDS);
    expect(await tell(id, 'Look', [file])).toBe('no_access');
    expect(await tell(id, 'Look', [randomUUID()])).toBe('no_access');
    const picture = office.keep('%PDF-1', 'approved-summaries', {
      path: 'a.pdf',
    });
    expect(await tell(id, 'Look', [picture])).toBe('file_unusable');
    expect(await turns(id)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('keeps to the limit, also with a long history', async () => {
    const { office, asked, tell, create, say } = open();
    const id = create();
    const file = office.keep('words of a file '.repeat(1_000));
    for (let round = 0; round < 6; round++) {
      await tell(id, `Question ${String(round)} ${'x '.repeat(400)}`, [file]);
      await say('answer '.repeat(200));
    }
    for (const { text } of asked) {
      expect(text.length).toBeLessThan(13_000);
      expect(text.match(/words of a file/g)!.length).toBeLessThan(330);
    }
  });

  it('leaves room for the latest answer of an ordinary length', async () => {
    const { office, asked, tell, create, say } = open();
    const id = create();
    const file = office.keep('words of a file '.repeat(1_000));
    await tell(id, 'What does it say?', [file]);
    await say('answer '.repeat(130));
    await tell(id, 'Make that shorter, please', [file]);
    expect(asked[1]?.text).toContain('answer answer');
    expect(asked[1]?.text).toContain('words of a file');
  });

  it('is the same one when it is sent again, and another with other files', async () => {
    const { office, conversations, tell, create, say, turns } = open();
    const id = create();
    const file = office.keep(WORDS);
    await tell(id, 'Look', [file]);
    const same = { text: 'Look', language: 'en-GB', after: 0 } as const;
    expect(typeof conversations.ask(id, { ...same, files: [file] })).toBe(
      'object',
    );
    await say('Seen');
    expect(conversations.ask(id, same)).toBe('outdated');
    expect(await turns(id)).toHaveLength(1);
  });

  it.each([
    ['not allowed', close],
    [
      'deleted',
      (office: ReturnType<typeof openOffice>, file: string) => {
        office.files.remove(file);
      },
    ],
  ] as const)(
    'is never answered if a file is %s while it waits',
    async (_, take) => {
      const { office, asked, tell, create, say, last } = open();
      const other = create(SOPHIE);
      await tell(other, 'Hello');
      const id = create();
      const file = office.keep(WORDS);
      await tell(id, 'Look', [file]);
      take(office, file);
      await say('Hello!');
      expect(asked).toHaveLength(1);
      expect(await last(id)).toMatchObject({
        state: 'file_revoked',
        answer: '',
      });
    },
  );

  it('ends at once if a file is taken away while it is answered', async () => {
    const { office, conversations, asked, tell, create, last } = open();
    const id = create();
    await tell(id, 'Look', [office.keep(WORDS)]);
    close(office);
    conversations.revalidate();
    await tick();
    expect(asked[0]?.job.signal?.aborted).toBe(true);
    expect((await last(id)).state).toBe('access_revoked');
  });

  it('is checked again at the end, even if nobody has noticed', async () => {
    const { office, tell, create, say, last } = open();
    const id = create();
    await tell(id, 'Look', [office.keep(WORDS)]);
    close(office);
    await say('It is 812.');
    expect((await last(id)).state).toBe('access_revoked');
  });

  it('can be tried again after the permission is back', async () => {
    const { office, tell, create, say, turns, asked } = open();
    const other = create(SOPHIE);
    await tell(other, 'Hello');
    const id = create();
    const file = office.keep(WORDS);
    await tell(id, 'Look', [file]);
    close(office);
    await say('Hello!');
    expect(await tell(id, 'Look', [file])).toBe('no_access');
    storeGrants(office.storage, WILL, (grants) => ({
      ...grants,
      'file.read': { ...grants['file.read'], 'finance-documents': 'allowed' },
    }));
    await tell(id, 'Look', [file]);
    expect(asked.at(-1)?.text).toContain(WORDS);
    await say('Seen');
    expect(await turns(id)).toHaveLength(1);
  });
});

describe('an answer about a file', () => {
  it.each([
    ['taken away', close],
    [
      'deleted',
      (office: ReturnType<typeof openOffice>, file: string) => {
        office.files.remove(file);
      },
    ],
  ] as const)('is not read again after the file is %s', async (_, take) => {
    const { office, asked, tell, create, say, turns } = open();
    const id = create();
    const file = office.keep(WORDS);
    await tell(id, 'How much is the rent?', [file]);
    await say('It is 812.');
    await tell(id, 'Say it again');
    await say('Again: 812.');
    take(office, file);
    await tell(id, 'What now?');
    expect(asked.at(-1)?.text).not.toContain('812');
    expect(asked.at(-1)?.job.holdsFiles?.()).toBe(false);
    await say('I do not know.');
    // The CEO still sees everything.
    const all = await turns(id);
    expect(all.map(({ answer }) => answer)).toEqual([
      'It is 812.',
      'Again: 812.',
      'I do not know.',
    ]);
    if (take !== close) {
      expect(all[0]?.files).toEqual([{ id: null, version: 1 }]);
    }
  });

  it('never gets into another conversation or to another employee', async () => {
    const { office, asked, tell, create, say } = open();
    const id = create();
    await tell(id, 'How much is the rent?', [office.keep(WORDS)]);
    await say('It is 812.');
    for (const agentId of [WILL, SOPHIE]) {
      await tell(create(agentId), 'How much is the rent?');
      expect(asked.at(-1)?.text).not.toContain('812');
      await say('I do not know.');
    }
  });

  it('is not offered as a memory', async () => {
    const { office, conversations, tell, create, say } = open();
    const id = create();
    await tell(id, 'How much is the rent?', [office.keep(WORDS)]);
    await say('It is 812.');
    expect(conversations.questionsIn(id, WILL)).toEqual([
      'How much is the rent?',
    ]);
  });
});

describe('the audit log', () => {
  it('knows who has read what, and why an answer had to stop', async () => {
    const { office, tell, create, say, last } = open();
    const fileId = office.keep(WORDS);
    const conversationId = create();
    await tell(conversationId, 'How much?', [fileId]);
    await say('812');
    close(office);
    await tell(conversationId, 'And now?', [fileId]);
    const about = { agentId: WILL, conversationId };
    const file = { fileId, scope: 'finance-documents' };
    expect((await last(conversationId)).question).toBe('How much?');
    expect(
      office.audit
        .entries()
        .slice(1)
        .map(({ event }) => event),
    ).toEqual([
      { type: 'file-read', ...about, ...file, version: 1 },
      {
        type: 'tool-refused',
        ...about,
        ...file,
        tool: 'file.read',
        reason: 'out_of_scope',
      },
    ]);
  });
});
