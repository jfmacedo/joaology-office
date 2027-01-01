import type { Queue, QueueState } from '@office/shared';
import { useSyncExternalStore } from 'react';

/** The queue as the backend reports it, or undefined while it is not known. */
export function createLiveStore() {
  let queue: Queue | undefined;
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getQueue: () => queue,
    setQueue: (next: Queue | undefined) => {
      queue = next;
      for (const listener of listeners) listener();
    },
  };
}

export const liveStore = createLiveStore();

export function useQueue(): Queue | undefined {
  return useSyncExternalStore(
    liveStore.subscribe,
    liveStore.getQueue,
    liveStore.getQueue,
  );
}

export interface Work {
  state: QueueState;
  /** From 1, and only while waiting. */
  position?: number;
}

/** What one employee is doing, or undefined for nothing. */
export function workOf(
  queue: Queue | undefined,
  agentId: string,
): Work | undefined {
  const entry = queue?.find((one) => one.agentId === agentId);
  if (!entry || !queue) return undefined;
  if (entry.state !== 'waiting') return { state: entry.state };
  const waiting = queue.filter(({ state }) => state === 'waiting');
  return { state: 'waiting', position: waiting.indexOf(entry) + 1 };
}
