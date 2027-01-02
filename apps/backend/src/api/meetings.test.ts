// Meetings through HTTP, with the labelled mock. Synthetic data only.
import {
  CSRF_HEADER,
  INITIAL_TEAM,
  isMeetingDetails,
  isMeetingList,
  LOGOUT_PATH,
  MEETINGS_PATH,
  PAUSE_PATH,
  QUEUE_CANCEL_PATH,
  type Meeting,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectError, ORIGIN, startTestOffice } from '../testing.ts';

const [SOPHIE, WILL] = INITIAL_TEAM.employees.map(({ id }) => id);
let office: Awaited<ReturnType<typeof startTestOffice>>;
let session: Awaited<ReturnType<typeof office.setUp>>;
beforeEach(async () => {
  office = await startTestOffice();
  session = await office.setUp();
});
afterEach(async () => {
  await office.stop();
});

const newMeeting = (change: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  title: 'Synthetic meeting',
  purpose: '',
  agenda: ['One point'],
  participants: [SOPHIE, WILL],
  taskId: null,
  language: 'en-GB',
  ...change,
});
const request = (
  method: string,
  path = '',
  body?: unknown,
  headers: Record<string, string> = session,
) =>
  fetch(`${office.baseUrl}${MEETINGS_PATH}${path}`, {
    method,
    headers: { ...headers, origin: ORIGIN, 'content-type': 'application/json' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
const add = async (change = {}) =>
  (await (await request('POST', '', newMeeting(change))).json()) as Meeting;

describe('meetings in the API', () => {
  it('need a session, and a CSRF token for every change', async () => {
    const { id, version } = await add();
    await expectError(
      await request('GET', '', undefined, {}),
      401,
      'not_authenticated',
    );
    const { cookie } = session;
    for (const [path, body] of [
      ['', newMeeting()],
      ['/propose', { id, taskId: id, language: 'en-GB' }],
      [`/${id}/start`, { version }],
      [`/${id}/stop`, {}],
      [`/${id}/finish`, {}],
      [`/${id}/cancel`, {}],
      [`/${id}/tasks`, { positions: [0] }],
      [`/${id}/attendance`, { mode: 'attend' }],
      [`/${id}/remarks`, { id, to: null, text: 'x', answer: true }],
      [`/${id}/answers`, { remarkId: id, agentId: SOPHIE }],
      [`/${id}/skip`, { version }],
    ] as const) {
      await expectError(
        await request('POST', path, body, { cookie }),
        403,
        'csrf_failed',
      );
    }
    expect(session[CSRF_HEADER]).toBeTruthy();
  });

  it.each([
    ['an unknown field', { state: 'completed' }],
    ['no title', { title: ' ' }],
    ['a title with a new line', { title: 'a\nb' }],
    ['no agenda', { agenda: [] }],
    ['somebody twice', { participants: [SOPHIE, SOPHIE] }],
    ['another language', { language: 'fr' }],
    ['a wrong ID', { id: 'one' }],
    ['a hidden character', { purpose: 'a\u0000b' }],
  ])('refuse %s', async (_, change) => {
    await expectError(
      await request('POST', '', newMeeting(change)),
      400,
      'invalid_request',
    );
  });

  it('go from a draft to minutes that the mock can not write', async () => {
    const { id, version } = await add();
    const list: unknown = await (await request('GET')).json();
    expect(isMeetingList(list) && list.meetings[0]?.id).toBe(id);
    expect((await request('POST', `/${id}/start`, { version })).status).toBe(
      200,
    );
    await expectError(
      await request('POST', `/${id}/start`, { version }),
      409,
      'outdated',
    );
    await vi.waitFor(async () => {
      const details: unknown = await (await request('GET', `/${id}`)).json();
      if (!isMeetingDetails(details)) throw new Error('Invalid');
      // Never completed with something invented.
      expect(details.meeting).toMatchObject({
        state: 'waiting',
        problem: 'invalid_minutes',
        spoken: 6,
      });
      expect(details.contributions.every(({ simulated }) => simulated)).toBe(
        true,
      );
    }, 10_000);
    await expectError(
      await request('POST', `/${id}/tasks`, { positions: [0] }),
      409,
      'outdated',
    );
    const cancelled = await request('POST', `/${id}/cancel`, {});
    expect(await cancelled.json()).toMatchObject({ state: 'cancelled' });
  });

  it('say what is not possible', async () => {
    await expectError(await request('GET', '/none'), 404, 'not_found');
    await expectError(
      await request('POST', '', newMeeting({ participants: [SOPHIE] })),
      409,
      'not_available',
    );
    const { id, version } = await add();
    await office.post(PAUSE_PATH, {}, session);
    await expectError(
      await request('POST', `/${id}/start`, { version }),
      423,
      'office_paused',
    );
  });

  it('are stopped with the whole queue, and not by signing out', async () => {
    const { id, version } = await add();
    await request('POST', `/${id}/start`, { version });
    const answer = await office.post(QUEUE_CANCEL_PATH, {}, session);
    expect(answer.ok).toBe(true);
    const other = await add();
    await office.post(LOGOUT_PATH, {}, session);
    expect(
      office.database
        .prepare('SELECT count(*) AS count FROM meetings WHERE id = ?')
        .get(other.id),
    ).toEqual({ count: 1 });
    expect(
      office.database
        .prepare(`SELECT status FROM meetings WHERE id = ?`)
        .get(id)?.status,
    ).toBe('waiting');
  });

  it('take remarks of an attending CEO, and only well-formed ones', async () => {
    const { id } = await add();
    const remark = { id: randomUUID(), to: null, text: 'Why?', answer: true };
    for (const [path, body] of [
      ['attendance', { mode: 'lead' }],
      ['attendance', { mode: 'attend', extra: 1 }],
      ['remarks', { ...remark, text: '  ' }],
      ['remarks', { ...remark, text: 'a\u0000b' }],
      ['remarks', { ...remark, id: 'one' }],
      ['remarks', { ...remark, state: 'answered' }],
      ['answers', { remarkId: 'one', agentId: SOPHIE }],
      ['skip', {}],
    ] as const) {
      await expectError(
        await request('POST', `/${id}/${path}`, body),
        400,
        'invalid_request',
      );
    }
    // Not before it has started.
    const attending = (await (
      await request('POST', `/${id}/attendance`, { mode: 'attend' })
    ).json()) as Meeting;
    expect(attending.ceoMode).toBe('attend');
    await expectError(
      await request('POST', `/${id}/remarks`, remark),
      409,
      'outdated',
    );
    const { version } = attending;
    await request('POST', `/${id}/start`, { version });
    expect((await request('POST', `/${id}/remarks`, remark)).status).toBe(200);
    // No page is connected, and it still goes on until it is the CEO's turn.
    await vi.waitFor(async () => {
      const details: unknown = await (await request('GET', `/${id}`)).json();
      if (!isMeetingDetails(details)) throw new Error('Invalid');
      expect(details.meeting).toMatchObject({
        problem: 'your_turn',
        spoken: 6,
        answers: 1,
        asked: [],
      });
      expect(details.remarks).toHaveLength(1);
    }, 10_000);
  });
});
