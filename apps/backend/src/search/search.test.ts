import { randomUUID } from 'node:crypto';
import {
  CHAT_PATH,
  FILES_PATH,
  FILE_DETAILS_HEADER,
  isSearchResult,
  SEARCH_PATH,
  TASKS_PATH,
  type SearchResult,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectError, ORIGIN, startTestOffice } from '../testing.ts';
import { createMatcher } from './match.ts';
import { createSearch } from './search.ts';

describe('matching', () => {
  it('ignores accents and capitals, and wants every word', () => {
    const { matches } = createMatcher('  REUNIAO amanha ')!;
    expect(matches('Agende uma reunião para amanhã')).toBe(true);
    expect(matches('Agende uma reunião')).toBe(false);
    expect(matches('reunião', 'amanhã')).toBe(true);
    expect(createMatcher('   ')).toBeUndefined();
  });

  it('shows the words around it, exactly as they were written', () => {
    const { excerpt } = createMatcher('acao')!;
    const text = `${'é '.repeat(40)}Ação!\n${'ß '.repeat(80)}`;
    const found = excerpt(text);
    expect(found).toContain('é Ação! ß');
    expect(found).toMatch(/^….*…$/);
    expect(found.length).toBeLessThan(130);
    expect(excerpt('Ação')).toBe('Ação');
    // Letters that become longer or shorter don't move the place.
    expect(createMatcher('x')!.excerpt('ﬁ İ 😀 x')).toBe('ﬁ İ 😀 x');
  });

  it('takes everything literally', () => {
    expect(createMatcher('.*')!.matches('anything')).toBe(false);
    expect(createMatcher('50%')!.matches('about 50% done')).toBe(true);
  });
});

describe('the search in the API', () => {
  let office: Awaited<ReturnType<typeof startTestOffice>>;
  let ceo: Awaited<ReturnType<typeof office.setUp>>;
  beforeEach(async () => {
    office = await startTestOffice();
    ceo = await office.setUp();
  });
  afterEach(() => office.stop());

  const search = async (text: string, scope = 'all') => {
    const response = await office.post(SEARCH_PATH, { text, scope }, ceo);
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(isSearchResult(body)).toBe(true);
    return body as SearchResult;
  };

  it('finds tasks, files and words in conversations', async () => {
    await office.post(
      TASKS_PATH,
      {
        id: randomUUID(),
        title: 'Weekly plan',
        description: 'With the Horizon numbers',
        assigneeId: 'agent-02',
        priority: 'low',
        dueAt: null,
        language: 'en-GB',
        start: false,
      },
      ceo,
    );
    const file = {
      id: randomUUID(),
      path: 'Reports/horizon.txt',
      area: 'ceo-private',
      agentId: null,
      taskIds: [],
    };
    const added = await fetch(office.baseUrl + FILES_PATH, {
      method: 'POST',
      headers: {
        ...ceo,
        origin: ORIGIN,
        'content-type': 'application/octet-stream',
        [FILE_DETAILS_HEADER]: encodeURIComponent(JSON.stringify(file)),
      },
      body: 'Text',
    });
    expect(added.status).toBe(200);
    const id = randomUUID();
    await office.post(CHAT_PATH, { id, agentId: 'agent-01', title: 'A' }, ceo);
    await office.post(
      `${CHAT_PATH}/${id}/messages`,
      { text: 'What is new at Horizon?', language: 'en-GB', after: 0 },
      ceo,
    );
    const { hits, more } = await search('horizon');
    expect(more).toBe(false);
    expect(hits).toMatchObject(
      [
        { kind: 'task', title: 'Weekly plan', excerpt: /Horizon numbers/ },
        { kind: 'file', id: file.id, title: file.path },
        { kind: 'conversation', id, excerpt: /Horizon/ },
      ].map((hit) => ({
        ...hit,
        ...('excerpt' in hit && {
          excerpt: expect.stringMatching(hit.excerpt) as unknown,
        }),
      })),
    );
    expect((await search('horizon', 'conversations')).hits).toHaveLength(1);
    expect((await search('nothing like this')).hits).toEqual([]);
    // Nothing of it is written down anywhere.
    const tables = office.database
      .prepare("SELECT name FROM sqlite_schema WHERE sql LIKE '%fts%'")
      .all();
    expect(tables).toEqual([]);
  });

  it('is only for the signed-in CEO, and refuses nonsense', async () => {
    const wanted = { text: 'plan', scope: 'all' };
    await expectError(
      await office.post(SEARCH_PATH, wanted),
      401,
      'not_authenticated',
    );
    await expectError(
      await office.post(SEARCH_PATH, wanted, { cookie: ceo.cookie }),
      403,
      'csrf_failed',
    );
    for (const body of [
      { text: 'x', scope: 'all' },
      { text: 'plan', scope: 'secrets' },
      { text: 'x'.repeat(101), scope: 'all' },
      { text: 'plan' },
    ]) {
      await expectError(
        await office.post(SEARCH_PATH, body, ceo),
        400,
        'invalid_request',
      );
    }
  });
});

it('stops when nobody waits for the answer', async () => {
  const opened = vi.fn();
  const search = createSearch({
    tasks: { list: () => [] },
    files: { list: () => ({ files: [] }) },
    conversations: {
      *texts() {
        yield {
          conversation: {
            id: 'one',
            agentId: 'agent-01',
            title: '',
            hasContext: false,
            archivedAt: null,
            messages: 1,
            createdAt: 1,
            updatedAt: 1,
            version: 1,
          },
          context: '',
          *turns() {
            for (;;) {
              opened();
              yield {
                id: 1,
                question: 'a',
                answer: 'b',
                state: 'complete',
                createdAt: 1,
              } as const;
            }
          },
        };
      },
    },
  });
  const controller = new AbortController();
  const found = search.find('zz', 'all', controller.signal);
  controller.abort();
  await expect(found).rejects.toThrow();
  expect(opened.mock.calls.length).toBeLessThan(500);
});
