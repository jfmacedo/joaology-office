import { request } from 'node:http';
import {
  HEALTH_PATH,
  LOGIN_PATH,
  SESSION_PATH,
  SETUP_PATH,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, TRUSTED_ORIGINS } from '../config.ts';
import { expectError, ORIGIN, PASSWORD, startTestOffice } from '../testing.ts';

// Up to ten real password hashes in one test, one after another.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 });

let office: Awaited<ReturnType<typeof startTestOffice>>;

beforeEach(async () => {
  office = await startTestOffice();
});

afterEach(async () => {
  await office.stop();
});

const get = (path: string, headers: Record<string, string> = {}) =>
  fetch(office.baseUrl + path, { headers });

/** fetch does not allow another host name. */
function statusForHost(host: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request(
      { host: HOST, port: office.port, path: HEALTH_PATH, headers: { host } },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    )
      .on('error', reject)
      .end();
  });
}

describe('API', () => {
  it('is for this computer only', () => {
    expect(HOST).toBe('127.0.0.1');
    for (const origin of TRUSTED_ORIGINS) {
      expect(['127.0.0.1', 'localhost']).toContain(new URL(origin).hostname);
    }
  });

  it('reports its health without identifying the framework', async () => {
    const response = await get(HEALTH_PATH);
    expect(response.status).toBe(200);
    expect(response.headers.has('x-powered-by')).toBe(false);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('hides from strangers which addresses exist', async () => {
    await expectError(await get('/api/unknown'), 401, 'not_authenticated');
    await expectError(await get('/api/unknown'), 401, 'not_authenticated');
    const { cookie } = await office.setUp();
    await expectError(await get('/api/unknown', { cookie }), 404, 'not_found');
  });

  it.each(['evil.example', 'evil.example:3001', '127.0.0.1.evil.example'])(
    'refuses the host name %j',
    async (host) => {
      expect(await statusForHost(host)).toBeGreaterThanOrEqual(400);
    },
  );

  it('answers on both local names', async () => {
    expect(await statusForHost(`localhost:${office.port}`)).toBe(200);
    expect(await statusForHost('127.0.0.1')).toBe(200);
  });
});

describe('setup', () => {
  it('needs the code from the terminal', async () => {
    expect(await (await get(SESSION_PATH)).json()).toEqual({
      status: 'setup_required',
    });
    const wrong = { setupCode: 'AAAA-AAAA-AAAA', password: PASSWORD };
    await expectError(
      await office.post(SETUP_PATH, wrong),
      401,
      'invalid_setup_code',
    );
    await expectError(
      await office.post(LOGIN_PATH, { password: PASSWORD }),
      409,
      'setup_required',
    );
    expect(office.codes).toHaveLength(1);
  });

  it('refuses a weak password', async () => {
    office.auth.needsSetup();
    for (const password of ['short', 'Password2027!', 'x y '.repeat(65)]) {
      await expectError(
        await office.post(SETUP_PATH, { setupCode: office.codes[0], password }),
        400,
        'weak_password',
      );
    }
  });

  it('signs in at once, and works only one time', async () => {
    const { cookie } = await office.setUp();
    expect(await (await get(SESSION_PATH, { cookie })).json()).toMatchObject({
      status: 'signed_in',
    });
    const again = { setupCode: office.codes[0], password: PASSWORD };
    await expectError(
      await office.post(SETUP_PATH, again),
      409,
      'already_set_up',
    );
  });

  it('stops guessing of the code', async () => {
    const wrong = { setupCode: 'x', password: PASSWORD };
    for (let i = 0; i < 5; i++) await office.post(SETUP_PATH, wrong);
    await expectError(
      await office.post(SETUP_PATH, wrong),
      429,
      'too_many_attempts',
    );
  });
});

describe('sign-in', () => {
  it('gives a protected cookie that scripts cannot read', async () => {
    await office.setUp();
    const response = await office.post(LOGIN_PATH, { password: PASSWORD });
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api']) {
      expect(cookie).toContain(part);
    }
    const token = cookie.split(/[=;]/)[1]!;
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(await response.text()).not.toContain(token);
  });

  it('refuses a wrong password without saying more', async () => {
    await office.setUp();
    const response = await office.post(LOGIN_PATH, {
      password: 'synthetic wrong phrase',
    });
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(await response.json()).toEqual({ error: 'invalid_password' });
    expect(response.status).toBe(401);
  });

  it('slows down guessing, also with many attempts at once', async () => {
    await office.setUp();
    const wrong = { password: 'synthetic wrong phrase' };
    const answers = await Promise.all(
      Array.from({ length: 12 }, () => office.post(LOGIN_PATH, wrong)),
    );
    expect(answers.filter(({ status }) => status === 401)).toHaveLength(5);
    const right = await office.post(LOGIN_PATH, { password: PASSWORD });
    expect(right.headers.get('retry-after')).toBe('30');
    await expectError(right, 429, 'too_many_attempts');
    office.clock.now += 30_000;
    expect((await office.post(LOGIN_PATH, { password: PASSWORD })).status).toBe(
      200,
    );
  });

  it.each([
    ['no password', {}],
    ['another type', { password: 5 }],
    ['a list', ['password']],
    ['extra parts', { password: PASSWORD, role: 'admin' }],
    ['a huge password', { password: 'x'.repeat(2_000) }],
    ['a huge body', { password: 'x'.repeat(20_000) }],
  ])('refuses %s', async (_, body) => {
    await office.setUp();
    await expectError(
      await office.post(LOGIN_PATH, body),
      400,
      'invalid_request',
    );
  });

  it('refuses forms and damaged JSON, and logs no content', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await office.setUp();
    for (const type of ['text/plain', 'application/json']) {
      const response = await fetch(office.baseUrl + LOGIN_PATH, {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': type },
        body: `password=${PASSWORD}`,
      });
      const text = await response.text();
      expect(response.status).toBe(400);
      expect(text).toBe('{"error":"invalid_request"}');
    }
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
