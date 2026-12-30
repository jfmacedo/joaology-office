import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHECK_INTERVAL,
  CHECK_TIMEOUT,
  checkBackend,
  watchBackend,
  type BackendState,
} from './health.ts';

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

describe('watchBackend', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('notices when the backend stops and comes back', async () => {
    const states: BackendState[] = [];
    let running = true;
    mockFetch(() =>
      running
        ? Promise.resolve(Response.json({ status: 'ok' }))
        : Promise.reject(new TypeError('fetch failed')),
    );
    const stop = watchBackend((state) => states.push(state));
    await vi.advanceTimersByTimeAsync(0);
    running = false;
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL);
    running = true;
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL);
    expect(states).toEqual(['connected', 'unavailable', 'connected']);
    stop();
  });

  it('gives up on a backend that never answers', async () => {
    const onState = vi.fn();
    vi.stubGlobal(
      'fetch',
      (_: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    const stop = watchBackend(onState);
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT - 1);
    expect(onState).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onState).toHaveBeenCalledExactlyOnceWith('unavailable');
    stop();
  });

  it('reports and checks nothing after it is stopped', async () => {
    const onState = vi.fn();
    mockFetch(() => Promise.resolve(Response.json({ status: 'ok' })));
    watchBackend(onState)();
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL * 3);
    expect(onState).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
