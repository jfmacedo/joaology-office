import type { Queue, QueueState } from '@office/shared';
import { AiError } from './provider.ts';

/** More than one for each employee, and few enough to never pile up. */
const MOST_WAITING = 10;

/** Requests in the same lane share its places. */
export interface Lane {
  id: string;
  limit: number;
}

export interface Ticket {
  agentId: string;
  lane: Lane;
  signal?: AbortSignal | undefined;
  /** Called if there is no free place. */
  onQueued?: (() => void) | undefined;
  /** Called at once if there is a free place. */
  onStart?: (() => void) | undefined;
}

interface Item {
  agentId: string;
  lane: Lane;
  state: QueueState;
  start: () => void;
}

/**
 * The central line for all requests to a model, first come, first served. An
 * employee can have one unfinished request, so nothing runs twice.
 */
export function createQueue({ mostWaiting = MOST_WAITING } = {}) {
  let items: readonly Item[] = [];
  const listeners = new Set<(queue: Queue) => void>();

  const isWaiting = ({ state }: Item) => state === 'waiting';

  const entries = (): Queue =>
    [...items.filter((one) => !isWaiting(one)), ...items.filter(isWaiting)].map(
      ({ agentId, state }) => ({ agentId, state }),
    );

  const publish = () => {
    const queue = entries();
    for (const listener of listeners) listener(queue);
  };

  /** Fills the free places. */
  const advance = () => {
    let changed = false;
    for (const item of items.filter(isWaiting)) {
      const running = items.filter(
        (one) => one.lane.id === item.lane.id && !isWaiting(one),
      ).length;
      if (running >= item.lane.limit) continue;
      item.state = 'reading';
      item.start();
      changed = true;
    }
    if (changed) publish();
  };

  const leave = (item: Item) => {
    if (!items.includes(item)) return;
    items = items.filter((one) => one !== item);
    publish();
    // Afterwards, so that the end of this request is reported first.
    setImmediate(advance);
  };

  return {
    entries,

    onChange: (listener: (queue: Queue) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /**
     * Does the work when it is its turn. Its place becomes free however the
     * work ends. Rejects with an AiError if it never starts.
     */
    async run<T>(
      { agentId, lane, signal, onQueued, onStart }: Ticket,
      work: (onWriting: () => void) => Promise<T>,
    ): Promise<T> {
      if (signal?.aborted) throw new AiError('cancelled');
      if (items.some((one) => one.agentId === agentId)) {
        throw new AiError('busy');
      }
      if (items.filter(isWaiting).length >= mostWaiting) {
        throw new AiError('queue_full');
      }
      const item: Item = { agentId, lane, state: 'waiting', start: () => {} };
      try {
        await new Promise<void>((resolve, reject) => {
          const cancel = () => {
            // At once, so that it can't be started any more.
            leave(item);
            reject(new AiError('cancelled'));
          };
          item.start = () => {
            signal?.removeEventListener('abort', cancel);
            onStart?.();
            resolve();
          };
          signal?.addEventListener('abort', cancel, { once: true });
          items = [...items, item];
          advance();
          if (isWaiting(item)) {
            publish();
            onQueued?.();
          }
        });
        return await work(() => {
          if (item.state === 'writing') return;
          item.state = 'writing';
          publish();
        });
      } finally {
        leave(item);
      }
    },
  };
}
