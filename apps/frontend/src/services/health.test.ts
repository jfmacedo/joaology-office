import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkBackend } from './health.ts';

function mockFetch(implementation: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(implementation));
}

describe('checkBackend', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is true for a valid response', async () => {
    mockFetch(() => Promise.resolve(Response.json({ status: 'ok' })));
    expect(await checkBackend()).toBe(true);
  });

  it('is false for an unexpected body', async () => {
    mockFetch(() => Promise.resolve(Response.json({ status: 'down' })));
    expect(await checkBackend()).toBe(false);
  });

  it('is false for an error status', async () => {
    mockFetch(() =>
      Promise.resolve(Response.json({ status: 'ok' }, { status: 502 })),
    );
    expect(await checkBackend()).toBe(false);
  });

  it('is false when the backend cannot be reached', async () => {
    mockFetch(() => Promise.reject(new TypeError('fetch failed')));
    expect(await checkBackend()).toBe(false);
  });
});
