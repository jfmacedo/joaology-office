import { describe, expect, it, vi } from 'vitest';
import { laneOf } from './ai.ts';
import { AiError } from './provider.ts';
import { createQueue, type Lane } from './queue.ts';

const LANE: Lane = { id: 'one', limit: 1 };

function setUp(options?: { mostWaiting?: number; stopMs?: number }) {
  const queue = createQueue(options);
  const started: string[] = [];
  const finish = new Map<string, () => void>();
  const run = (agentId: string, lane = LANE, signal?: AbortSignal) => {
    const result = queue.run({ agentId, lane, signal }, () => {
      started.push(agentId);
      return new Promise<string>((resolve) => {
        finish.set(agentId, () => {
          resolve('done');
        });
      });
    });
    return result.catch((error: unknown) =>
      error instanceof AiError ? error.problem : 'unknown',
    );
  };
  return { queue, started, finish, run };
}

/** Lets everything that is ready happen. */
async function settle() {
  for (let count = 0; count < 3; count++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe('queue', () => {
  it('runs one at a time, first come, first served', async () => {
    const { started, finish, run } = setUp();
    const all = ['a', 'b', 'c'].map((id) => run(id));
    for (const [index, id] of ['a', 'b', 'c'].entries()) {
      await settle();
      expect(started).toHaveLength(index + 1);
      finish.get(id)!();
    }
    expect(await Promise.all(all)).toEqual(['done', 'done', 'done']);
    expect(started).toEqual(['a', 'b', 'c']);
  });

  it('refuses a second request of the same employee', async () => {
    const { finish, run } = setUp();
    const first = run('a');
    void run('b');
    expect(await run('a')).toBe('busy');
    expect(await run('b')).toBe('busy');
    finish.get('a')!();
    await first;
    // Free again.
    void run('a');
  });

  it('refuses more than the limit', async () => {
    const { queue, run } = setUp({ mostWaiting: 2 });
    for (const id of ['a', 'b', 'c']) void run(id);
    expect(await run('d')).toBe('queue_full');
    expect(queue.entries()).toHaveLength(3);
  });

  it('never starts what was cancelled while waiting', async () => {
    const { queue, started, finish, run } = setUp();
    void run('a');
    const controller = new AbortController();
    const cancelled = run('b', LANE, controller.signal);
    void run('c');
    // In the same moment as the place becomes free.
    await settle();
    finish.get('a')!();
    controller.abort();
    expect(await cancelled).toBe('cancelled');
    await settle();
    expect(started).toEqual(['a', 'c']);
    expect(queue.entries()).toEqual([{ agentId: 'c', state: 'reading' }]);
    expect(await run('d', LANE, AbortSignal.abort())).toBe('cancelled');
  });

  it('gives up work that ignores a stop, so nobody is locked out', async () => {
    const { queue, started, finish, run } = setUp({ stopMs: 20 });
    // The work of setUp never listens to its signal.
    const stubborn = run('a');
    await settle();
    queue.pause();
    queue.resume();
    expect(await run('a')).toBe('busy');
    expect(await stubborn).toBe('paused');
    expect(queue.entries()).toEqual([]);
    const again = run('a');
    await settle();
    expect(started).toEqual(['a', 'a']);
    finish.get('a')!();
    expect(await again).toBe('done');
  });

  it('says what the pause has stopped, and what it can not know', async () => {
    const { queue, finish, run } = setUp({ stopMs: 20 });
    const all = [run('a'), run('b')];
    await settle();
    queue.pause();
    expect(queue.stops()).toEqual({
      stopped: 1,
      pending: 1,
      unconfirmed: false,
    });
    expect(await Promise.all(all)).toEqual(['paused', 'paused']);
    expect(queue.stops()).toEqual({
      stopped: 1,
      pending: 0,
      unconfirmed: true,
    });
    // It ends after all.
    finish.get('a')!();
    await settle();
    expect(queue.stops()).toEqual({
      stopped: 2,
      pending: 0,
      unconfirmed: false,
    });
  });

  it('tells everybody, also if one of them fails', async () => {
    const { queue, run } = setUp();
    let told = 0;
    queue.onChange(() => {
      throw new Error('broken');
    });
    queue.onChange(() => told++);
    const quiet = vi.spyOn(console, 'error').mockReturnValue();
    void run('a');
    await settle();
    quiet.mockRestore();
    expect(told).toBeGreaterThan(0);
  });

  it('stops everything for the emergency pause, and starts nothing', async () => {
    const queue = createQueue();
    const started: string[] = [];
    const run = (agentId: string) =>
      queue
        .run({ agentId, lane: LANE }, (_onWriting, signal) => {
          started.push(agentId);
          return new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              reject(signal.reason as Error);
            });
          });
        })
        .catch((error: unknown) => (error as AiError).problem);
    const all = [run('a'), run('b')];
    await settle();
    queue.pause();
    expect(await run('c')).toBe('paused');
    expect(await Promise.all(all)).toEqual(['paused', 'paused']);
    expect(queue.stops()).toEqual({
      stopped: 2,
      pending: 0,
      unconfirmed: false,
    });
    await settle();
    expect(queue.entries()).toEqual([]);
    queue.resume();
    await settle();
    expect(started).toEqual(['a']);
    void run('c');
    await settle();
    expect(started).toEqual(['a', 'c']);
  });

  it('is free again after an error', async () => {
    const { queue, run, started } = setUp();
    const broken = queue.run({ agentId: 'a', lane: LANE }, () =>
      Promise.reject(new Error('broken')),
    );
    void run('b');
    await expect(broken).rejects.toThrow('broken');
    await settle();
    expect(started).toEqual(['b']);
  });

  it('can run several at once, in a lane that allows it', async () => {
    const { queue, started, run } = setUp();
    const wide = { id: 'wide', limit: 2 };
    void run('a');
    void run('b');
    for (const id of ['c', 'd', 'e']) void run(id, wide);
    await settle();
    // Those waiting for this computer don't hold up the others.
    expect(started).toEqual(['a', 'c', 'd']);
    expect(queue.entries().map(({ agentId }) => agentId)).toEqual([
      'a',
      'c',
      'd',
      'b',
      'e',
    ]);
  });

  it('reports every change, and who is writing', async () => {
    const queue = createQueue();
    const seen: string[] = [];
    const leave = queue.onChange((entries) =>
      seen.push(entries.map(({ state }) => state).join()),
    );
    await queue.run({ agentId: 'a', lane: LANE }, (onWriting) => {
      onWriting();
      onWriting();
      return Promise.resolve();
    });
    expect(seen).toEqual(['reading', 'writing', '']);
    leave();
    await queue.run({ agentId: 'a', lane: LANE }, () => Promise.resolve());
    expect(seen).toHaveLength(3);
  });
});

describe('lanes', () => {
  it('give all local providers together one place', () => {
    const url = 'http://127.0.0.1:11434';
    const one = laneOf('one', { type: 'ollama', url });
    expect(one.limit).toBe(1);
    expect(laneOf('two', { type: 'ollama', url })).toEqual(one);
  });

  it('follow the settings for any other provider', () => {
    expect(laneOf('test', { type: 'mock' }).limit).toBe(1);
    expect(laneOf('test', { type: 'mock', parallel: 3 })).toEqual({
      id: 'provider-test',
      limit: 3,
    });
  });
});
