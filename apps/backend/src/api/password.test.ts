import {
  CSRF_HEADER,
  EVENTS_PATH,
  LOGIN_PATH,
  PASSWORD_PATH,
  SETUP_PATH,
} from '@office/shared';
import { once } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { removePassword } from '../auth/auth.ts';
import {
  credentials,
  expectError,
  ORIGIN,
  PASSWORD,
  startTestOffice,
} from '../testing.ts';

// Up to ten real password hashes in one test, one after another.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 });

const NEW = 'another synthetic phrase';

let office: Awaited<ReturnType<typeof startTestOffice>>;

beforeEach(async () => {
  office = await startTestOffice();
});

afterEach(async () => {
  await office.stop();
});

const signIn = (password: string) => office.post(LOGIN_PATH, { password });

const statusOf = async ({ cookie }: { cookie: string }) =>
  (await fetch(`${office.baseUrl}/api/agents`, { headers: { cookie } })).status;

const change = (
  session: Record<string, string>,
  password = PASSWORD,
  newPassword = NEW,
) => office.post(PASSWORD_PATH, { password, newPassword }, session);

/** These change with a password. The audit log has its own tests. */
const CHANGING = ['users', 'sessions', 'audit_events', 'audit_state'];
/** Everything else that is stored. */
const everythingElse = () =>
  office.database
    .prepare(`SELECT name FROM sqlite_schema WHERE type = 'table'`)
    .all()
    .map(({ name }) => String(name))
    .filter((name) => !CHANGING.includes(name))
    .map((name) => [
      name,
      office.database.prepare(`SELECT * FROM ${name}`).all(),
    ]);

describe('changing the password', () => {
  it('ends every earlier session, and keeps this browser signed in', async () => {
    const session = await office.setUp();
    const other = await credentials(await signIn(PASSWORD));
    const before = everythingElse();
    const response = await change(session);
    expect(response.headers.get('set-cookie')).toMatch(/HttpOnly/);
    const renewed = await credentials(response);
    expect(renewed.cookie).not.toBe(session.cookie);
    expect(await statusOf(renewed)).toBe(200);
    expect(await statusOf(session)).toBe(401);
    expect(await statusOf(other)).toBe(401);
    await expectError(await signIn(PASSWORD), 401, 'invalid_password');
    expect((await signIn(NEW)).status).toBe(200);
    expect(everythingElse()).toEqual(before);
  });

  it('closes the live connections of the earlier sessions', async () => {
    const session = await office.setUp();
    const socket = new WebSocket(
      `${office.baseUrl.replace('http', 'ws')}${EVENTS_PATH}`,
      { headers: { cookie: session.cookie, origin: ORIGIN } },
    );
    await once(socket, 'message');
    const closed = once(socket, 'close');
    expect((await change(session)).status).toBe(200);
    expect((await closed)[0]).toBe(1008);
  });

  it('needs the present password, with the limit of the sign-in', async () => {
    const session = await office.setUp();
    for (let i = 0; i < 5; i++) {
      await expectError(
        await change(session, 'synthetic wrong'),
        401,
        'invalid_password',
      );
    }
    await expectError(await change(session), 429, 'too_many_attempts');
    await expectError(await signIn(PASSWORD), 429, 'too_many_attempts');
    office.clock.now += 30_000;
    expect((await change(session)).status).toBe(200);
  });

  it.each([
    ['shorter', 'weak_password', 400],
    ['Senha2027!', 'weak_password', 400],
    ['words '.repeat(50), 'weak_password', 400],
    [PASSWORD, 'password_unchanged', 409],
  ])('refuses %j as the new one', async (password, error, status) => {
    const session = await office.setUp();
    await expectError(await change(session, PASSWORD, password), status, error);
    expect(await statusOf(session)).toBe(200);
  });

  it('needs the session, the CSRF token and exactly two texts', async () => {
    const session = await office.setUp();
    const { cookie } = session;
    await expectError(await change({}), 401, 'not_authenticated');
    await expectError(await change({ cookie }), 403, 'csrf_failed');
    await expectError(
      await change({ cookie, [CSRF_HEADER]: 'wrong' }),
      403,
      'csrf_failed',
    );
    await expectError(
      await change({ ...session, origin: 'https://evil.example' }),
      403,
      'forbidden_origin',
    );
    await expectError(
      await office.post(PASSWORD_PATH, { newPassword: NEW }, session),
      400,
      'invalid_request',
    );
    expect((await signIn(PASSWORD)).status).toBe(200);
  });

  it('happens once if it is asked twice at the same time', async () => {
    const session = await office.setUp();
    const answers = await Promise.all([
      change(session),
      change(session, PASSWORD, 'third synthetic phrase'),
    ]);
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
  });

  it('does nothing if the password was reset meanwhile', async () => {
    const session = await office.setUp();
    const answer = change(session);
    removePassword(office.database);
    expect((await answer).ok).toBe(false);
    expect(office.auth.needsSetup()).toBe(true);
  });

  it('logs nothing and stores only a hash', async () => {
    const spies = (['log', 'error', 'warn'] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation(() => undefined),
    );
    await change(await office.setUp());
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
    const stored = JSON.stringify(
      office.database.prepare('SELECT * FROM users').all(),
    );
    expect(stored).not.toContain(NEW);
  });
});

describe('a forgotten password', () => {
  it('is replaced with a code, and everything else stays', async () => {
    const session = await office.setUp();
    const wrong = Array.from({ length: 6 }, () => signIn('synthetic wrong'));
    await Promise.all(wrong);
    const before = everythingElse();
    expect(removePassword(office.database)).toBe(true);
    expect(await statusOf(session)).toBe(401);
    await expectError(await signIn(PASSWORD), 409, 'setup_required');
    expect(office.codes).toHaveLength(1);
    office.auth.needsSetup();
    expect(office.codes).toHaveLength(2);
    // The code from the first time is worth nothing any more.
    await expectError(
      await office.post(SETUP_PATH, {
        setupCode: office.codes[0],
        password: NEW,
      }),
      401,
      'invalid_setup_code',
    );
    await credentials(
      await office.post(SETUP_PATH, {
        setupCode: office.codes[1],
        password: NEW,
      }),
    );
    // The earlier wrong attempts don't block the new password.
    expect((await signIn(NEW)).status).toBe(200);
    expect(everythingElse()).toEqual(before);
  });
});
