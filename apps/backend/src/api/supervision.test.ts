import {
  APPROVALS_PATH,
  BACKUPS_PATH,
  CSRF_HEADER,
  EVENTS_PATH,
  LOGIN_PATH,
  LOGOUT_PATH,
  PAUSE_EVERYWHERE_PATH,
  PAUSE_PATH,
  RESUME_PATH,
  type BackupOverview,
  type LiveEvent,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { openDatabase } from '../storage/database.ts';
import { createKeyMemory } from '../storage/keychain.ts';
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
    PAUSE_EVERYWHERE_PATH,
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

  it('signs out every browser, and the next one finds the office paused', async () => {
    const other = await credentials(
      await office.post(LOGIN_PATH, { password: PASSWORD }),
    );
    const response = await send(PAUSE_EVERYWHERE_PATH);
    expect(response.headers.get('set-cookie')).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
    for (const one of [session, other]) {
      await expectError(
        await office.post(PAUSE_PATH, {}, one),
        401,
        'not_authenticated',
      );
    }
    session = await credentials(
      await office.post(LOGIN_PATH, { password: PASSWORD }),
    );
    const { control } = await snapshot();
    expect(control).toMatchObject({
      paused: true,
      report: expect.arrayContaining([
        { part: 'sessions', stopped: 2, pending: 0, unconfirmed: false },
      ]) as unknown,
    });
  });

  it('lets automatic backups go on', async () => {
    const root = mkdtempSync(join(tmpdir(), 'office-test-'));
    const base = join(root, 'office');
    for (const name of ['database', 'files']) {
      mkdirSync(join(base, name), { recursive: true });
    }
    const keys = createKeyMemory();
    await office.stop();
    office = await startTestOffice({
      storage: openDatabase(join(base, 'database'), keys),
      pauseStore: createPauseMemory({ paused: true, id: 'kept', since: 1 }),
      backups: {
        base,
        store: keys,
        restart: () => undefined,
        firstCheck: 100,
        checkEvery: 100,
      },
    });
    session = await office.setUp();
    await vi.waitFor(async () => {
      const response = await fetch(office.baseUrl + BACKUPS_PATH, {
        headers: session,
      });
      const { backups } = (await response.json()) as BackupOverview;
      expect(backups[0]).toMatchObject({ kind: 'automatic', state: 'ok' });
    }, 10_000);
    expect((await snapshot()).control.paused).toBe(true);
    rmSync(root, { recursive: true });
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
    }, 10_000);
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
