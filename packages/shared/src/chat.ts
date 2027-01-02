import {
  isAiProblem,
  isAiStatus,
  type AiProblem,
  type AiStatus,
} from './ai.ts';

/**
 * Conversations with one employee each, by the employee's ID:
 * GET and DELETE on the address itself, POST on /messages and /stop.
 */
export const CHAT_PATH = '/api/conversations';

/** Characters in one message to an employee. */
export const LONGEST_QUESTION = 4_000;

/** The interface languages that employees can be asked to answer in. */
export const CHAT_LANGUAGES = ['en-GB', 'pt-BR'] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

/**
 * `waiting` in the queue, then `reading` until the first word, then `writing`. A `cut_off` answer reached
 * the length limit. A problem can also leave a part of an answer.
 */
export type TurnState =
  'waiting' | 'reading' | 'writing' | 'complete' | 'cut_off' | AiProblem;

const TURN_STATES = ['waiting', 'reading', 'writing', 'complete', 'cut_off'];

/** One message of the CEO, and what the employee answered. */
export interface ChatTurn {
  id: number;
  question: string;
  answer: string;
  state: TurnState;
  /** How many memories the employee was given with it. */
  memories?: number;
}

export interface Conversation {
  turns: readonly ChatTurn[];
  /** The employee no longer reads anything before this turn. */
  readFrom: number;
  /** Who would answer now. */
  ai: AiStatus;
}

/** A change in the conversation with one employee, sent as it happens. */
export type ChatEvent =
  /** A new message, or one whose state has changed. */
  | { type: 'turn'; turn: ChatTurn; readFrom: number }
  /** More of the answer. `at` is the length of the answer before it. */
  | { type: 'text'; turnId: number; at: number; text: string }
  /** The conversation was deleted. */
  | { type: 'cleared' };

/** Not finished yet, so the employee takes no other message. */
export const isAnswering = ({ state }: ChatTurn) =>
  state === 'waiting' || state === 'reading' || state === 'writing';

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

function isTurn(value: unknown): value is ChatTurn {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.question === 'string' &&
    typeof value.answer === 'string' &&
    (value.memories === undefined || typeof value.memories === 'number') &&
    (TURN_STATES.some((state) => state === value.state) ||
      isAiProblem(value.state))
  );
}

/** Validates an untrusted response body before it is used. */
export function isConversation(value: unknown): value is Conversation {
  return (
    isObject(value) &&
    Array.isArray(value.turns) &&
    value.turns.every(isTurn) &&
    typeof value.readFrom === 'number' &&
    isAiStatus(value.ai)
  );
}

/** Validates one untrusted event before it is used. */
export function isChatEvent(value: unknown): value is ChatEvent {
  if (!isObject(value)) return false;
  switch (value.type) {
    case 'turn':
      return isTurn(value.turn) && typeof value.readFrom === 'number';
    case 'text':
      return (
        typeof value.turnId === 'number' &&
        typeof value.at === 'number' &&
        typeof value.text === 'string'
      );
    case 'cleared':
      return true;
    default:
      return false;
  }
}
