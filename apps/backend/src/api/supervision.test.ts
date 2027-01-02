import {
  APPROVALS_PATH,
  CSRF_HEADER,
  EVENTS_PATH,
  LOGIN_PATH,
  LOGOUT_PATH,
  PAUSE_PATH,
  RESUME_PATH,
  type LiveEvent,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createPauseMemory } from '../supervision/pauseFile.ts';
import {
  credentials,
  expectError,
  ORIGIN,
  PASSWORD,
  startTestOffice,
} from '../testing.ts';

let office: Awaited<ReturnType<typeof startTestOffice>>;
let session: Awaited<ReturnType<typeof office.setUp>>;
let events: LiveEvent[];

type Snapshot = Extract<LiveEvent, { type: 'snapshot' }>;

/** What a page that opens now would show. */
async function snapshot() {
  const socket = new WebSocket(`ws://127.0.0.1:${office.port}${EVENTS_PATH}`, {
    headers: { origin: ORIGIN, cookie: session.cookie },
  });
  events = [];
  socket.on('message', (data: Buffer) => {
    const event = JSON.parse(data.toString()) as LiveEvent;
    // Follows a second after an entry in the audit log, whatever is done here.
    if (event.type !== 'security') events.push(event);
  });
  await once(socket, 'message');
  return events[0] as Snapshot;
}

const send = (path: string, body: unknown = {}) =>
  office.post(path, body, session);
/** In a new conversation. */
const ask = async (agentId: string) => {
  const id = randomUUID();
  await send('/api/conversations', { id, agentId });
  return send(`/api/conversations/${id}/messages`, {
    text: 'Hello',
    language: 'en-GB',
    after: 0,
  });
};

beforeEach(async () => {
  office = await startTestOffice();
  session = await office.setUp();
});
afterEach(async () => {
  await office.stop();
});

describe('supervision', () => {
  it.each([
    PAUSE_PATH,
    RESUME_PATH,
    `${APPROVALS_PATH}/test`,
    `${APPROVALS_PATH}/x/decision`,
  ])('needs the CEO, and the CSRF token: %s', async (path) => {
    await expectError(await office.post(path, {}), 401, 'not_authenticated');
    const { cookie } = session;
    await expectError(
      await office.post(path, {}, { cookie }),
      403,
      'csrf_failed',
    );
    await expectError(
      await office.post(path, {}, { cookie, [CSRF_HEADER]: 'wrong' }),
      403,
      'csrf_failed',
    );
    await expectError(
      await office.post(path, {}, { ...session, origin: 'https://evil.test' }),
      403,
      'forbidden_origin',
    );
    expect((await snapshot()).control).toEqual({ paused: false });
  });

  it('pauses, refuses new work, and resumes only this pause', async () => {
    await snapshot();
    expect((await send(PAUSE_PATH)).status).toBe(204);
    await expectError(await ask('agent-01'), 423, 'office_paused');
    await expectError(
      await send(`${APPROVALS_PATH}/test`),
      423,
      'office_paused',
    );
    const { control } = await snapshot();
    if (!control.paused) throw new Error('Not paused');
    await expectError(await send(RESUME_PATH), 400, 'invalid_request');
    await expectError(
      await send(RESUME_PATH, { id: 'older' }),
      409,
      'outdated',
    );
    expect((await send(RESUME_PATH, { id: control.id })).status).toBe(204);
    expect((await ask('agent-01')).status).toBe(202);
    const after = await snapshot();
    expect(after.control).toEqual({ paused: false });
    expect(after.activity.map(({ event }) => event)).toEqual(
      expect.arrayContaining(['office-paused', 'office-resumed']),
    );
  });

  it('is still paused after signing out, and after a restart', async () => {
    const store = createPauseMemory({ paused: true, id: 'kept', since: 1 });
    await office.stop();
    office = await startTestOffice({ pauseStore: store });
    session = await office.setUp();
    await expectError(await ask('agent-01'), 423, 'office_paused');
    await send(LOGOUT_PATH);
    expect(store.load()).toMatchObject({ id: 'kept' });
  });

  it('shows an approval live, and takes one exact decision', async () => {
    await snapshot();
    await send(`${APPROVALS_PATH}/test`);
    const { approvals } = await snapshot();
    const [request] = approvals;
    expect(request?.test).toBe(true);
    const { id, digest } = request!;
    const decide = (body: unknown) =>
      send(`${APPROVALS_PATH}/${id}/decision`, body);
    for (const body of [
      {},
      { decision: 'maybe', digest },
      { decision: 'approve' },
    ]) {
      await expectError(await decide(body), 400, 'invalid_request');
    }
    await expectError(
      await decide({ decision: 'approve', digest: 'other' }),
      409,
      'outdated',
    );
    const both = await Promise.all([
      decide({ decision: 'approve', digest }),
      decide({ decision: 'approve', digest }),
    ]);
    expect(both.map(({ status }) => status).toSorted()).toEqual([204, 409]);
    await vi.waitFor(() => {
      expect(events.at(-1)).toMatchObject({
        type: 'activity',
        activity: { event: 'approval-approved', test: true },
      });
    });
    // The feed never holds the details.
    expect(JSON.stringify((await snapshot()).activity)).not.toContain('@');
  });

  it('withdraws open approvals when pausing and when signing out', async () => {
    await send(`${APPROVALS_PATH}/test`);
    await send(PAUSE_PATH);
    const { approvals, control } = await snapshot();
    expect(approvals).toEqual([]);
    if (control.paused) await send(RESUME_PATH, { id: control.id });
    await send(`${APPROVALS_PATH}/test`);
    expect((await snapshot()).approvals).toHaveLength(1);
    await send(LOGOUT_PATH);
    session = await credentials(
      await office.post(LOGIN_PATH, { password: PASSWORD }),
    );
    expect((await snapshot()).approvals).toEqual([]);
  });
});
