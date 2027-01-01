import type {
  AgentActivity,
  AgentEvent,
  AiProblem,
  LiveEvent,
  Queue,
} from '@office/shared';
import { randomUUID } from 'node:crypto';

/** The interface shows no more than this either. */
const MOST_ACTIVITY = 200;

/**
 * Passes on what happens to every open page. Keeps the latest activity in
 * memory for pages that open later: who and when, but never what was said.
 */
export function createLive(queue: () => Queue) {
  let activity: AgentActivity[] = [];
  const listeners = new Set<(event: LiveEvent) => void>();

  const publish = (event: LiveEvent) => {
    for (const listener of listeners) listener(event);
  };

  return {
    publish,

    subscribe(listener: (event: LiveEvent) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    snapshot: (): LiveEvent => ({ type: 'snapshot', queue: queue(), activity }),

    record(agentId: string, event: AgentEvent, problem?: AiProblem) {
      const added: AgentActivity = {
        id: randomUUID(),
        at: Date.now(),
        agentId,
        event,
        ...(problem && { problem }),
      };
      activity = [...activity, added].slice(-MOST_ACTIVITY);
      publish({ type: 'activity', activity: added });
    },
  };
}

export type Live = ReturnType<typeof createLive>;
