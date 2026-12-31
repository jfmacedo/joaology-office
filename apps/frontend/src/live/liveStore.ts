import type {
  AgentStates,
  AgentStatus,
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
  /** The one state of every employee, for every part of the interface. */
  states?: AgentStates | undefined;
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
    /** Repeated and older news changes nothing. */
    setStates: (states: AgentStates) => {
      if (state.states && states.revision <= state.states.revision) return;
      update({ ...state, states });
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
export const useAgentStates = () => useLiveValue('states')?.agents;

/** Undefined for the CEO, and for everyone while nothing is known. */
export const useAgentStatus = (agentId: string): AgentStatus | undefined =>
  useAgentStates()?.find((one) => one.agentId === agentId);

export interface Work {
  state: QueueState;
  /** From 1, and only while waiting. */
  position?: number;
  /** If it is a task. */
  taskId?: string | undefined;
  /** If it is a message in a conversation. */
  conversationId?: string | undefined;
  /** Speaks in it, writes its minutes, or thinks of proposing it. */
  meetingId?: string | undefined;
  /** Looks for something to remember. */
  memory?: boolean;
}

/** What one employee is doing, or undefined for nothing. */
export function workOf(
  queue: Queue | undefined,
  agentId: string,
): Work | undefined {
  const entry = queue?.find((one) => one.agentId === agentId);
  if (!entry || !queue) return undefined;
  const { state, taskId, conversationId, meetingId, memory } = entry;
  const about = {
    ...(taskId && { taskId }),
    ...(conversationId && { conversationId }),
    ...(meetingId && { meetingId }),
    ...(memory && { memory }),
  };
  if (state !== 'waiting') return { state, ...about };
  const waiting = queue.filter(({ state }) => state === 'waiting');
  return {
    state,
    position: waiting.indexOf(entry) + 1,
    ...about,
  };
}
