import { randomUUID } from 'node:crypto';
import {
  INITIAL_TEAM,
  isMemoryList,
  LOGOUT_PATH,
  LONGEST_MEMORY,
  MEMORIES_PATH,
  TASKS_PATH,
  type Memory,
  type MemoryList,
} from '@office/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectError, ORIGIN, startTestOffice } from '../testing.ts';

const SOPHIE = INITIAL_TEAM.employees[0]!.id;
let office: Awaited<ReturnType<typeof startTestOffice>>;
let ceo: Record<string, string>;
// One for all, because choosing a password is slow on purpose.
beforeAll(async () => {
  office = await startTestOffice();
  ceo = await office.setUp();
});
afterAll(() => office.stop());

const call = (method: string, path = '', body?: unknown, headers = ceo) =>
  fetch(office.baseUrl + MEMORIES_PATH + path, {
    method,
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
const newMemory = (change: object = {}) => ({
  id: randomUUID(),
  kind: 'fact',
  text: 'Synthetic memory',
  audience: { type: 'private', agentId: SOPHIE },
  ...change,
});
const list = async () => (await (await call('GET')).json()) as MemoryList;

describe('the memories', () => {
  it('are added, listed, changed and deleted', async () => {
    const added = (await (
      await call('POST', '', newMemory())
    ).json()) as Memory;
    const all = await list();
    expect(isMemoryList(all)).toBe(true);
    expect(all.memories.map(({ id }) => id)).toContain(added.id);
    const { kind, text } = newMemory();
    const changed = await call('PATCH', `/${added.id}`, {
      version: 1,
      kind,
      text,
      audience: { type: 'everyone' },
    });
    expect(await changed.json()).toMatchObject({
      version: 2,
      audience: { type: 'everyone' },
    });
    expect((await call('DELETE', `/${added.id}`)).status).toBe(204);
    await expectError(await call('DELETE', `/${added.id}`), 404, 'not_found');
  });

  it('need a session, the origin and the CSRF token', async () => {
    const { cookie = '' } = ceo;
    const changes = [
      ['POST', '', newMemory()],
      ['PATCH', '/one', {}],
      ['DELETE', '/one'],
      ['PUT', '/mode', { mode: 'manual' }],
      ['POST', '/suggest', {}],
      ['POST', '/suggest/stop', {}],
      ['DELETE', '/suggestions/one'],
    ] as const;
    await expectError(
      await call('GET', '', undefined, {}),
      401,
      'not_authenticated',
    );
    for (const [method, path, body] of changes) {
      await expectError(
        await call(method, path, body, {}),
        401,
        'not_authenticated',
      );
      await expectError(
        await call(method, path, body, { cookie }),
        403,
        'csrf_failed',
      );
      await expectError(
        await call(method, path, body, { ...ceo, origin: 'https://x.example' }),
        403,
        'forbidden_origin',
      );
    }
    expect((await list()).memories).toEqual([]);
  });

  it.each([
    ['nothing', undefined],
    ['no text', newMemory({ text: ' \n ' })],
    ['a text that is too long', newMemory({ text: 'x'.repeat(601) })],
    ['a hidden character', newMemory({ text: 'a\0b' })],
    ['an unknown kind', newMemory({ kind: 'rule' })],
    ['an unknown part', newMemory({ origin: 'ceo' })],
    ['an invented origin', newMemory({ suggested: { edited: false } })],
    ['a wrong ID', newMemory({ id: '../x' })],
    ['no audience', newMemory({ audience: undefined })],
    [
      'nobody',
      newMemory({
        audience: { type: 'selected', agentIds: [], departmentIds: [] },
      }),
    ],
    [
      'an extra permission',
      newMemory({ audience: { type: 'everyone', agentId: SOPHIE } }),
    ],
    [
      'an unknown employee',
      newMemory({ audience: { type: 'private', agentId: 'agent-99' } }),
    ],
  ])('refuse %s', async (_what, body) => {
    await expectError(await call('POST', '', body), 400, 'invalid_request');
  });

  it('take the longest text, and refuse a secret', async () => {
    const text = 'é'.repeat(LONGEST_MEMORY);
    const longest = await call('POST', '', newMemory({ text }));
    const { id } = (await longest.json()) as Memory;
    expect(longest.status).toBe(200);
    await call('DELETE', `/${id}`);
    await expectError(
      await call('POST', '', newMemory({ text: 'A senha é girassol' })),
      422,
      'contains_secret',
    );
    expect((await list()).memories).toEqual([]);
  });

  it('can not become automatic', async () => {
    await expectError(
      await call('PUT', '/mode', { mode: 'automatic' }),
      409,
      'not_available',
    );
    await expectError(
      await call('PUT', '/mode', { mode: 'secret' }),
      400,
      'invalid_request',
    );
    expect((await call('PUT', '/mode', { mode: 'manual' })).status).toBe(204);
    expect((await list()).mode).toBe('manual');
  });

  it('are suggested only from what belongs to the employee', async () => {
    const ask = (source: object, agentId = SOPHIE) =>
      call('POST', '/suggest', { agentId, source, language: 'en-GB' });
    await expectError(
      await ask({ type: 'conversation', conversationId: randomUUID() }),
      404,
      'not_found',
    );
    const taskId = randomUUID();
    await office.post(
      TASKS_PATH,
      {
        id: taskId,
        title: 'Plan',
        description: '',
        assigneeId: SOPHIE,
        priority: 'low',
        dueAt: null,
        language: 'en-GB',
        start: false,
      },
      ceo,
    );
    const source = { type: 'task', taskId };
    // The mock writes no suggestion.
    expect(await (await ask(source)).json()).toEqual({
      count: 0,
      withheld: false,
    });
    await expectError(await ask(source, 'agent-02'), 404, 'not_found');
    await expectError(await ask({ type: 'web' }), 400, 'invalid_request');
    const counted = office.database
      .prepare('SELECT agent_id, purpose, status FROM ai_requests')
      .all();
    expect(counted).toEqual([
      { agent_id: SOPHIE, purpose: 'memory', status: 'completed' },
    ]);
  });

  it('stay after signing out, but nobody can read them then', async () => {
    await call('POST', '', newMemory());
    await office.post(LOGOUT_PATH, {}, ceo);
    await expectError(await call('GET'), 401, 'not_authenticated');
    const kept = office.database.prepare('SELECT id FROM memories').all();
    expect(kept).toHaveLength(1);
  });
});
