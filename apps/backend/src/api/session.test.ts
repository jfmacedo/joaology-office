import {
  CSRF_HEADER,
  LOGIN_PATH,
  LOGOUT_PATH,
  SESSION_PATH,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SESSION_LENGTH } from '../auth/auth.ts';
import {
  credentials,
  expectError,
  PASSWORD,
  startTestOffice,
} from '../testing.ts';

let office: Awaited<ReturnType<typeof startTestOffice>>;

beforeEach(async () => {
  office = await startTestOffice();
});

afterEach(async () => {
  await office.stop();
});

const get = (path: string, headers: Record<string, string> = {}) =>
  fetch(office.baseUrl + path, { headers });

describe('session', () => {
  it.each([
    'office_session=',
    'office_session=wrong',
    "office_session=' OR 1=1 --",
    'other=1',
  ])('refuses the cookie %j', async (cookie) => {
    await office.setUp();
    await expectError(
      await get('/api/unknown', { cookie }),
      401,
      'not_authenticated',
    );
    expect(await (await get(SESSION_PATH, { cookie })).json()).toEqual({
      status: 'signed_out',
    });
  });

  it('ends after its time', async () => {
    const { cookie } = await office.setUp();
    office.clock.now += SESSION_LENGTH - 1;
    expect((await get('/api/unknown', { cookie })).status).toBe(404);
    office.clock.now += 1;
    expect((await get('/api/unknown', { cookie })).status).toBe(401);
  });

  it('ends on the server when signing out', async () => {
    const session = await office.setUp();
    const other = await credentials(
      await office.post(LOGIN_PATH, { password: PASSWORD }),
    );
    const response = await office.post(LOGOUT_PATH, {}, session);
    expect(await response.json()).toEqual({ status: 'signed_out' });
    expect(response.headers.get('set-cookie')).toMatch(/office_session=;/);
    // A copy of the cookie is useless, and another browser stays signed in.
    const { cookie } = session;
    expect((await get('/api/unknown', { cookie })).status).toBe(401);
    expect((await get('/api/unknown', { cookie: other.cookie })).status).toBe(
      404,
    );
  });

  it('is replaced when the same browser signs in again', async () => {
    const { cookie } = await office.setUp();
    await office.post(LOGIN_PATH, { password: PASSWORD }, { cookie });
    expect((await get('/api/unknown', { cookie })).status).toBe(401);
  });
});

describe('requests from other websites', () => {
  it.each([
    'https://evil.example',
    'http://127.0.0.1:8080',
    'http://127.0.0.1:5173.evil.example',
    'https://127.0.0.1:5173',
    'null',
    '',
  ])('are refused from %j', async (origin) => {
    const session = await office.setUp();
    await expectError(
      await office.post(LOGOUT_PATH, {}, { ...session, origin }),
      403,
      'forbidden_origin',
    );
    await expectError(
      await office.post(LOGIN_PATH, { password: PASSWORD }, { origin }),
      403,
      'forbidden_origin',
    );
    const { cookie } = session;
    expect((await get('/api/unknown', { cookie })).status).toBe(404);
  });

  it('are refused without an origin, or if the browser says so', async () => {
    const session = await office.setUp();
    const response = await fetch(office.baseUrl + LOGOUT_PATH, {
      method: 'POST',
      headers: session,
    });
    await expectError(response, 403, 'forbidden_origin');
    for (const site of ['cross-site', 'same-site']) {
      await expectError(
        await get(SESSION_PATH, {
          cookie: session.cookie,
          'sec-fetch-site': site,
        }),
        403,
        'forbidden_origin',
      );
    }
  });

  it('need the CSRF token of the same session', async () => {
    const session = await office.setUp();
    const other = await credentials(
      await office.post(LOGIN_PATH, { password: PASSWORD }),
    );
    const { cookie } = session;
    const tokens = ['', 'wrong', other[CSRF_HEADER]];
    for (const token of tokens) {
      await expectError(
        await office.post(LOGOUT_PATH, {}, { cookie, [CSRF_HEADER]: token }),
        403,
        'csrf_failed',
      );
    }
    await expectError(
      await office.post(LOGOUT_PATH, {}, { cookie }),
      403,
      'csrf_failed',
    );
    expect((await office.post(LOGOUT_PATH, {}, session)).status).toBe(200);
  });
});
