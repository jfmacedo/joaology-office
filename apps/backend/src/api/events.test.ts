import { once } from 'node:events';
import { EVENTS_PATH, INITIAL_TEAM, LOGOUT_PATH } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { SESSION_LENGTH } from '../auth/auth.ts';
import { ORIGIN, startTestOffice } from '../testing.ts';

let office: Awaited<ReturnType<typeof startTestOffice>>;
let session: Awaited<ReturnType<typeof office.setUp>>;

beforeEach(async () => {
  office = await startTestOffice();
  session = await office.setUp();
});

afterEach(async () => {
  await office.stop();
});

const connect = (headers: Record<string, string>, path = EVENTS_PATH) =>
  new WebSocket(`ws://127.0.0.1:${office.port}${path}`, { headers });

/** The HTTP status of a refused connection. */
async function refusal(socket: WebSocket): Promise<number | undefined> {
  socket.on('error', () => undefined);
  const [request, response] = (await once(socket, 'unexpected-response')) as [
    { destroy: () => void },
    { statusCode?: number },
  ];
  request.destroy();
  return response.statusCode;
}

async function connected() {
  const socket = connect({ origin: ORIGIN, cookie: session.cookie });
  const [data] = (await once(socket, 'message')) as [Buffer];
  expect(JSON.parse(data.toString())).toEqual({
    type: 'snapshot',
    control: { paused: false },
    queue: [],
    states: {
      revision: 1,
      agents: INITIAL_TEAM.employees.map(({ id }) => ({
        agentId: id,
        state: 'available',
      })),
    },
    approvals: [],
    activity: [],
  });
  return socket;
}

describe('live events', () => {
  it('open for the signed-in interface', async () => {
    const socket = await connected();
    expect(socket.readyState).toBe(WebSocket.OPEN);
  });

  it('need a valid session', async () => {
    expect(await refusal(connect({ origin: ORIGIN }))).toBe(401);
    expect(
      await refusal(
        connect({ origin: ORIGIN, cookie: 'office_session=wrong' }),
      ),
    ).toBe(401);
  });

  it('need the interface as origin', async () => {
    const { cookie } = session;
    expect(await refusal(connect({ cookie }))).toBe(403);
    for (const origin of ['https://evil.example', 'http://127.0.0.1:8080']) {
      expect(await refusal(connect({ cookie, origin }))).toBe(403);
    }
    expect(
      await refusal(connect({ cookie, origin: ORIGIN, host: 'evil.example' })),
    ).toBe(403);
  });

  it('have one address', async () => {
    const { cookie } = session;
    expect(
      await refusal(connect({ cookie, origin: ORIGIN }, '/api/other')),
    ).toBe(404);
  });

  it('end when signing out', async () => {
    const socket = await connected();
    const closed = once(socket, 'close');
    await office.post(LOGOUT_PATH, {}, session);
    expect((await closed)[0]).toBe(1008);
  });

  it('end with the session', async () => {
    const socket = await connected();
    const closed = once(socket, 'close');
    office.clock.now += SESSION_LENGTH;
    expect((await closed)[0]).toBe(1008);
  });

  it('accept no messages', async () => {
    const socket = await connected();
    const closed = once(socket, 'close');
    socket.send('{"type":"permission.change"}');
    expect((await closed)[0]).toBe(1008);
  });
});
