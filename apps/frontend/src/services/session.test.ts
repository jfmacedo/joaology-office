import { afterEach, describe, expect, it, vi } from 'vitest';
import { changePassword, loadSession, signIn, signOut } from './session.ts';

function mockFetch(answer: () => Promise<Response>) {
  const mock = vi.fn<typeof fetch>(answer);
  vi.stubGlobal('fetch', mock);
  return mock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('session service', () => {
  it('passes on valid answers', async () => {
    mockFetch(() => Promise.resolve(Response.json({ status: 'signed_out' })));
    expect(await loadSession()).toEqual({ status: 'signed_out' });
    mockFetch(() =>
      Promise.resolve(
        Response.json({ error: 'invalid_password' }, { status: 401 }),
      ),
    );
    expect(await signIn('synthetic')).toEqual({ error: 'invalid_password' });
  });

  it.each([
    ['no connection', () => Promise.reject(new TypeError('failed'))],
    ['an error page', () => Promise.resolve(new Response('', { status: 502 }))],
    ['another body', () => Promise.resolve(Response.json({ status: 'ok' }))],
    [
      'success with an error status',
      () =>
        Promise.resolve(
          Response.json(
            { status: 'signed_in', csrfToken: 'x', expiresAt: 1 },
            { status: 500 },
          ),
        ),
    ],
  ])('never counts %s as signed in', async (_, answer) => {
    mockFetch(answer);
    expect(await loadSession()).toEqual({ error: 'unreachable' });
  });

  it('sends the password in the body, and the CSRF token', async () => {
    const mock = mockFetch(() =>
      Promise.resolve(Response.json({ status: 'signed_out' })),
    );
    await signIn('synthetic');
    await signOut('token');
    await changePassword('synthetic', 'another', 'token');
    const [login, logout, change] = mock.mock.calls;
    expect(login?.[0]).not.toContain('synthetic');
    expect(login?.[1]?.body).toBe('{"password":"synthetic"}');
    expect(change?.[0]).toBe('/api/auth/password');
    expect(change?.[1]?.body).toBe(
      '{"password":"synthetic","newPassword":"another"}',
    );
    expect(new Headers(change?.[1]?.headers).get('x-csrf-token')).toBe('token');
    expect(new Headers(logout?.[1]?.headers).get('x-csrf-token')).toBe('token');
  });
});
