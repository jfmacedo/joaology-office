import type {
  ApprovalRequest,
  Control,
  Queue,
  QueueState,
} from '@office/shared';
import { useSyncExternalStore } from 'react';

/** What the backend reports. Something is missing while it is not known. */
interface LiveState {
  control?: Control | undefined;
  queue?: Queue | undefined;
  /** Requests that wait for the CEO. */
  approvals?: readonly ApprovalRequest[] | undefined;
}

export function createLiveStore() {
  let state: LiveState = {};
  const listeners = new Set<() => void>();
  const update = (next: LiveState) => {
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,
    set: (change: LiveState) => {
      update({ ...state, ...change });
    },
    /** The connection is lost, so nothing is known any more. */
    reset: () => {
      update({});
    },
  };
}

export const liveStore = createLiveStore();

function useLiveValue<Key extends keyof LiveState>(key: Key): LiveState[Key] {
  const read = () => liveStore.getState()[key];
  return useSyncExternalStore(liveStore.subscribe, read, read);
}

export const useQueue = () => useLiveValue('queue');
export const useControl = () => useLiveValue('control');
export const useApprovals = () => useLiveValue('approvals');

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
