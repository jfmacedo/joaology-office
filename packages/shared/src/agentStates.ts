import { isAiProblem, type AiProblem } from './ai.ts';

/**
 * What an employee is doing for the CEO. Decided only by the backend.
 * `thinking` is reading the message, before the first word of the answer.
 * `available` means free for a request, not that a model was tested.
 */
export const AGENT_STATES = [
  'available',
  'queued',
  'thinking',
  'working',
  'completed',
  'paused',
  'cancelled',
  'error',
] as const;
export type AgentState = (typeof AGENT_STATES)[number];

/**
 * What a participant does in the meeting that is held now. Decided only by the
 * backend. Nobody speaks while somebody is thinking, so the others wait.
 * `minutes` writes them, and `busy` does other work meanwhile.
 */
export const MEETING_ROLES = [
  'speaking',
  'thinking',
  'listening',
  'waiting',
  'minutes',
  'busy',
] as const;
export type MeetingRole = (typeof MEETING_ROLES)[number];

export interface MeetingPresence {
  id: string;
  role: MeetingRole;
  /** From 0, in the order of the speakers. It decides the seat. */
  position: number;
}

export interface AgentStatus {
  agentId: string;
  state: AgentState;
  /** Only for `error`. */
  problem?: AiProblem;
  /** Only while the meeting is held, or shortly paused by the CEO. */
  meeting?: MeetingPresence;
}

/** Always everyone, so nothing depends on an earlier message. */
export interface AgentStates {
  /** Grows with every change. A lower or equal one is old news. */
  revision: number;
  agents: readonly AgentStatus[];
}

const isMeetingPresence = (value: unknown): value is MeetingPresence => {
  if (typeof value !== 'object' || value === null) return false;
  const { id, role, position } = value as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    MEETING_ROLES.some((one) => one === role) &&
    Number.isSafeInteger(position) &&
    Number(position) >= 0
  );
};

/** Validates an untrusted value before it is used. */
export function isAgentStates(value: unknown): value is AgentStates {
  if (typeof value !== 'object' || value === null) return false;
  const { revision, agents } = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(revision) &&
    Array.isArray(agents) &&
    agents.every((agent: unknown) => {
      if (typeof agent !== 'object' || agent === null) return false;
      const { agentId, state, problem, meeting } = agent as Record<
        string,
        unknown
      >;
      return (
        typeof agentId === 'string' &&
        AGENT_STATES.some((one) => one === state) &&
        (problem === undefined || isAiProblem(problem)) &&
        (meeting === undefined || isMeetingPresence(meeting))
      );
    })
  );
}
