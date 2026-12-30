import { isAiProblem, type AiProblem } from './ai.ts';
import { isChatEvent, type ChatEvent } from './chat.ts';

/**
 * What one employee's request to the AI is doing: in line, waiting for the
 * first word, or receiving text.
 */
export const QUEUE_STATES = ['waiting', 'reading', 'writing'] as const;
export type QueueState = (typeof QUEUE_STATES)[number];

export interface QueueEntry {
  agentId: string;
  state: QueueState;
}

/** In the order in which they run. Every employee is in it once at most. */
export type Queue = readonly QueueEntry[];

/** Cancels every request, waiting or running. Needs a session. */
export const QUEUE_CANCEL_PATH = '/api/queue/cancel';

export const AGENT_EVENTS = [
  'request-queued',
  'request-started',
  'request-answered',
  'request-cancelled',
  'request-failed',
] as const;
export type AgentEvent = (typeof AGENT_EVENTS)[number];

/** Something an employee really did. Never holds words of a conversation. */
export interface AgentActivity {
  /** Unique, also after a restart of the backend. */
  id: string;
  /** Milliseconds since 1970. */
  at: number;
  agentId: string;
  event: AgentEvent;
  /** Only for `request-failed`. */
  problem?: AiProblem;
}

/** One message of the WebSocket. The first one is the snapshot. */
export type LiveEvent =
  | { type: 'snapshot'; queue: Queue; activity: readonly AgentActivity[] }
  | { type: 'queue'; queue: Queue }
  | { type: 'activity'; activity: AgentActivity }
  | { type: 'chat'; agentId: string; event: ChatEvent };

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

function isQueue(value: unknown): value is Queue {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) =>
        isObject(entry) &&
        typeof entry.agentId === 'string' &&
        QUEUE_STATES.some((state) => state === entry.state),
    )
  );
}

function isActivity(value: unknown): value is AgentActivity {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.at === 'number' &&
    typeof value.agentId === 'string' &&
    AGENT_EVENTS.some((event) => event === value.event) &&
    (value.problem === undefined || isAiProblem(value.problem))
  );
}

/** Validates an untrusted message before it is used. */
export function isLiveEvent(value: unknown): value is LiveEvent {
  if (!isObject(value)) return false;
  switch (value.type) {
    case 'snapshot':
      return (
        isQueue(value.queue) &&
        Array.isArray(value.activity) &&
        value.activity.every(isActivity)
      );
    case 'queue':
      return isQueue(value.queue);
    case 'activity':
      return isActivity(value.activity);
    case 'chat':
      return typeof value.agentId === 'string' && isChatEvent(value.event);
    default:
      return false;
  }
}
