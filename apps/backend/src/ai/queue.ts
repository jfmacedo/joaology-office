import type { Queue, QueueState } from '@office/shared';
import { AiError } from './provider.ts';

/** More than one for each employee, and few enough to never pile up. */
const MOST_WAITING = 10;
/** Milliseconds for work to end after it was stopped. */
const STOP_MS = 3_000;

/** Requests in the same lane share its places. */
export interface Lane {
  id: string;
  limit: number;
}

export interface Ticket {
  agentId: string;
  /** Only shown, so that a page can tell tasks from messages. */
  taskId?: string | undefined;
  conversationId?: string | undefined;
  meetingId?: string | undefined;
  memory?: boolean | undefined;
  lane: Lane;
  signal?: AbortSignal | undefined;
  /** Called if there is no free place. */
  onQueued?: (() => void) | undefined;
  /** Called at once if there is a free place. */
  onStart?: (() => void) | undefined;
}

interface Item {
  agentId: string;
  taskId?: string | undefined;
  conversationId?: string | undefined;
  meetingId?: string | undefined;
  memory?: boolean | undefined;
  lane: Lane;
  state: QueueState;
  start: () => void;
  /** Ends it whether it waits or runs, and says why. */
  stopping: AbortController;
  /** The pause that stopped it, until it has left. */
  pausedBy?: Stops | undefined;
  /** It didn't end in time, so nobody waits for it any more. */
  givenUp?: Stops | undefined;
}

/** What became of the requests that one pause has stopped. */
interface Stops {
  stopped: number;
  pending: number;
  unconfirmed: number;
}

/**
 * The central line for all requests to a model, first come, first served. An
 * employee can have one unfinished request, so nothing runs twice.
 */
export function createQueue({
  mostWaiting = MOST_WAITING,
  stopMs = STOP_MS,
} = {}) {
  let items: readonly Item[] = [];
  let paused = false;
  let stops: Stops = { stopped: 0, pending: 0, unconfirmed: 0 };
  const listeners = new Set<(queue: Queue) => void>();

  const isWaiting = ({ state }: Item) => state === 'waiting';

  const entries = (): Queue =>
    [...items.filter((one) => !isWaiting(one)), ...items.filter(isWaiting)].map(
      ({ agentId, taskId, conversationId, meetingId, memory, state }) => ({
        agentId,
        state,
        ...(taskId !== undefined && { taskId }),
        ...(conversationId !== undefined && { conversationId }),
        ...(meetingId !== undefined && { meetingId }),
        ...(memory && { memory }),
      }),
    );

  const publish = () => {
    const queue = entries();
    for (const listener of listeners) {
      // One that fails must not keep the others from stopping.
      try {
        listener(queue);
      } catch {
        console.error('A change of the queue could not be passed on');
      }
    }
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
    if (item.pausedBy) {
      item.pausedBy.pending--;
      item.pausedBy[item.givenUp ? 'unconfirmed' : 'stopped']++;
    }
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
     * Stops everything at once and refuses anything new. A running request
     * keeps its place until its work has really ended, or for `stopMs`.
     */
    pause: () => {
      paused = true;
      stops = { stopped: 0, pending: items.length, unconfirmed: 0 };
      for (const item of items) {
        item.pausedBy = stops;
        item.stopping.abort(new AiError('paused'));
      }
    },
    /** How far the latest pause has come. */
    stops: () => ({ ...stops, unconfirmed: stops.unconfirmed > 0 }),
    /** Takes requests again. Nothing that was stopped comes back. */
    resume: () => {
      paused = false;
    },

    /**
     * Does the work when it is its turn. Its place becomes free however the
     * work ends. Rejects with an AiError if it never starts. The work must
     * end when its signal says so. If it doesn't, it is given up.
     */
    async run<T>(
      {
        agentId,
        taskId,
        conversationId,
        meetingId,
        memory,
        lane,
        signal,
        onQueued,
        onStart,
      }: Ticket,
      work: (onWriting: () => void, signal: AbortSignal) => Promise<T>,
    ): Promise<T> {
      if (paused) throw new AiError('paused');
      if (signal?.aborted) throw new AiError('cancelled');
      if (items.some((one) => one.agentId === agentId)) {
        throw new AiError('busy');
      }
      if (items.filter(isWaiting).length >= mostWaiting) {
        throw new AiError('queue_full');
      }
      const stopping = new AbortController();
      const cancel = () => {
        const why: unknown = signal?.reason;
        stopping.abort(why instanceof AiError ? why : new AiError('cancelled'));
      };
      let late: ReturnType<typeof setTimeout> | undefined;
      signal?.addEventListener('abort', cancel, { once: true });
      const item: Item = {
        agentId,
        taskId,
        conversationId,
        meetingId,
        memory,
        lane,
        state: 'waiting',
        start: () => {},
        stopping,
      };
      try {
        await new Promise<void>((resolve, reject) => {
          const giveUp = () => {
            // At once, so that it can't be started any more.
            leave(item);
            reject(stopping.signal.reason as AiError);
          };
          item.start = () => {
            stopping.signal.removeEventListener('abort', giveUp);
            onStart?.();
            resolve();
          };
          stopping.signal.addEventListener('abort', giveUp, { once: true });
          items = [...items, item];
          advance();
          if (isWaiting(item)) {
            publish();
            onQueued?.();
          }
        });
        const stuck = new Promise<never>((_resolve, reject) => {
          const giveUp = () => {
            late = setTimeout(() => {
              item.givenUp = item.pausedBy;
              reject(stopping.signal.reason as AiError);
            }, stopMs);
          };
          if (stopping.signal.aborted) giveUp();
          else stopping.signal.addEventListener('abort', giveUp);
        });
        const result = work(() => {
          if (item.state === 'writing' || !items.includes(item)) return;
          item.state = 'writing';
          publish();
        }, stopping.signal);
        // It ended after all, so now that is known.
        const settled = () => {
          if (!item.givenUp) return;
          item.givenUp.unconfirmed--;
          item.givenUp.stopped++;
          publish();
        };
        result.then(settled, settled);
        return await Promise.race([result, stuck]);
      } finally {
        clearTimeout(late);
        signal?.removeEventListener('abort', cancel);
        leave(item);
      }
    },
  };
}
