import {
  APPROVALS_PATH,
  EVENTS_PATH,
  isApprovalHistory,
  isLiveEvent,
  isSecurityOverview,
  PAUSE_PATH,
  SECURITY_APPROVALS_PATH,
  SECURITY_LOG_PATH,
  SECURITY_PATH,
  SECURITY_REVIEW_PATH,
  type ApprovalHistory,
  type LiveEvent,
  type SecurityLog,
  type SecurityOverview,
} from '@office/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { expectError, ORIGIN, PASSWORD, startTestOffice } from '../testing.ts';

let office: Awaited<ReturnType<typeof startTestOffice>>;
let ceo: Record<string, string>;
// One for all, because choosing a password is slow on purpose.
beforeAll(async () => {
  office = await startTestOffice();
  ceo = await office.setUp();
});
afterAll(async () => {
  await office.stop();
});

const get = (path: string, headers: Record<string, string> = ceo) =>
  fetch(office.baseUrl + path, { headers });
const read = async <Body>(path: string) =>
  (await (await get(path)).json()) as Body;
const review = (body: unknown, headers: Record<string, string> = ceo) =>
  office.post(SECURITY_REVIEW_PATH, body, headers);

/** Everything that an open page is told from now on. */
function listen() {
  const events: LiveEvent[] = [];
  const socket = new WebSocket(
    `ws://127.0.0.1:${String(office.port)}${EVENTS_PATH}`,
    { headers: { cookie: ceo.cookie!, origin: ORIGIN } },
  );
  socket.on('message', (data: Buffer) => {
    const event: unknown = JSON.parse(data.toString());
    if (isLiveEvent(event)) events.push(event);
  });
  return { events, socket };
}
async function firstPending() {
  const { events, socket } = listen();
  const request = await vi.waitFor(() => {
    const [snapshot] = events;
    if (snapshot?.type !== 'snapshot') throw new Error('Not yet');
    return snapshot.approvals[0]!;
  }, 10_000);
  socket.close();
  return request;
}

describe('the Security Center', () => {
  it('is only for the signed-in CEO', async () => {
    for (const path of [
      SECURITY_PATH,
      SECURITY_LOG_PATH,
      SECURITY_APPROVALS_PATH,
      `${SECURITY_PATH}/anything`,
    ]) {
      await expectError(await get(path, {}), 401, 'not_authenticated');
      await expectError(
        await get(path, { cookie: 'office_session=invented' }),
        401,
        'not_authenticated',
      );
      await expectError(
        await get(path, { ...ceo, origin: 'https://example.com' }),
        403,
        'forbidden_origin',
      );
    }
    const body = { first: 1, last: 1 };
    const { cookie = '' } = ceo;
    await expectError(await review(body, {}), 401, 'not_authenticated');
    await expectError(await review(body, { cookie }), 403, 'csrf_failed');
    await expectError(
      await review(body, { ...ceo, origin: 'https://example.com' }),
      403,
      'forbidden_origin',
    );
  });

  it('shows real entries and states, and is never cached', async () => {
    const response = await get(SECURITY_PATH);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const overview = (await response.json()) as SecurityOverview;
    expect(isSecurityOverview(overview)).toBe(true);
    expect(overview).toMatchObject({
      paused: false,
      pending: 0,
      execution: false,
      backups: null,
    });
    expect(overview.audit?.entries).toBe(office.audit.entries().length);
    expect(overview.alerts?.shown).toContainEqual(
      expect.objectContaining({ type: 'request-refused', severity: 'warning' }),
    );
  });

  it('accepts only known filters', async () => {
    for (const query of [
      'category=other',
      'outcome=',
      'agentId=',
      `agentId=${'a'.repeat(65)}`,
      "agentId=';--",
      'from=-1',
      'from=1.5',
      'to=soon',
      'before=99999999999999999',
      'before=1&before=2',
      'before[a]=1',
      'limit=1000',
    ]) {
      await expectError(
        await get(`${SECURITY_LOG_PATH}?${query}`),
        400,
        'invalid_request',
      );
    }
    const { entries } = await read<SecurityLog>(
      `${SECURITY_LOG_PATH}?category=access&outcome=done`,
    );
    expect(entries.map(({ type }) => type)).toEqual(['password-set']);
    await expectError(
      await get(`${SECURITY_APPROVALS_PATH}?after=gone`),
      409,
      'outdated',
    );
    await expectError(
      await get(`${SECURITY_APPROVALS_PATH}?all=1`),
      400,
      'invalid_request',
    );
  });

  it('reviews exactly what was shown', async () => {
    const before = await read<SecurityOverview>(SECURITY_PATH);
    const [alert] = before.alerts!.shown;
    for (const body of [
      {},
      { first: 1 },
      { first: 0, last: 1 },
      { first: 2, last: 1 },
      { first: '1', last: '1' },
      { first: 1, last: 1, all: true },
      [1, 1],
    ]) {
      await expectError(await review(body), 400, 'invalid_request');
    }
    await expectError(
      await review({ first: 1, last: 1_000_000 }),
      409,
      'outdated',
    );
    const body = { first: alert!.sequence, last: alert!.sequence };
    expect((await review(body)).status).toBe(204);
    await expectError(await review(body), 409, 'outdated');
    const after = await read<SecurityOverview>(SECURITY_PATH);
    expect(after.alerts?.unreviewed).toBe(before.alerts!.unreviewed - 1);
    expect(after.events?.[0]?.type).toBe('alerts-reviewed');
  });

  it('shows how each request for approval went on', async () => {
    const pending = async () => {
      await office.post(`${APPROVALS_PATH}/test`, {}, ceo);
      return firstPending();
    };
    const decide = async (decision: string) => {
      const { id, digest } = await pending();
      await office.post(
        `${APPROVALS_PATH}/${id}/decision`,
        { decision, digest },
        ceo,
      );
    };
    await decide('deny');
    await decide('approve');
    await pending();
    expect((await read<SecurityOverview>(SECURITY_PATH)).pending).toBe(1);
    const states = async () => {
      const history = await read<ApprovalHistory>(SECURITY_APPROVALS_PATH);
      expect(isApprovalHistory(history)).toBe(true);
      expect(JSON.stringify(history)).not.toMatch(/example\.com|digest/);
      return history.records
        .map(({ state, reason }) => `${state} ${reason ?? '-'}`)
        .toSorted();
    };
    expect(await states()).toEqual(['approved -', 'denied -']);
    await office.post(PAUSE_PATH, {}, ceo);
    expect(await states()).toEqual([
      'denied -',
      'withdrawn paused',
      'withdrawn paused',
    ]);
    expect(await read<SecurityOverview>(SECURITY_PATH)).toMatchObject({
      paused: true,
      pending: 0,
    });
  });

  it('tells open pages that there is something new, without what', async () => {
    const { events, socket } = listen();
    await vi.waitFor(() => {
      expect(events[0]?.type).toBe('snapshot');
    }, 10_000);
    await office.post('/api/auth/login', { password: 'synthetic wrong' });
    await vi.waitFor(
      () => {
        expect(events).toContainEqual({ type: 'security' });
      },
      { timeout: 4_000 },
    );
    socket.close();
  });

  it('never repeats what was typed or read', async () => {
    const all = JSON.stringify([
      await read(SECURITY_PATH),
      await read(SECURITY_LOG_PATH),
      await read(SECURITY_APPROVALS_PATH),
    ]);
    expect(all).not.toContain(PASSWORD);
    expect(all).not.toContain('synthetic wrong');
    expect(all).not.toContain(ceo.cookie);
  });
});
