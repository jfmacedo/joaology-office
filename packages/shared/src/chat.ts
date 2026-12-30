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
 * `reading` until the first word, then `writing`. A `cut_off` answer reached
 * the length limit. A problem can also leave a part of an answer.
 */
export type TurnState =
  'reading' | 'writing' | 'complete' | 'cut_off' | AiProblem;

const TURN_STATES = ['reading', 'writing', 'complete', 'cut_off'];

/** One message of the CEO, and what the employee answered. */
export interface ChatTurn {
  id: number;
  question: string;
  answer: string;
  state: TurnState;
}

export interface Conversation {
  turns: readonly ChatTurn[];
  /** The employee no longer reads anything before this turn. */
  readFrom: number;
  /** Who would answer now. */
  ai: AiStatus;
}

/** One line of the streamed answer to a message. The last one is `end`. */
export type ChatEvent =
  | { type: 'start'; turn: ChatTurn; readFrom: number }
  | { type: 'text'; text: string }
  | { type: 'end'; turn: ChatTurn };

export const isAnswering = ({ state }: ChatTurn) =>
  state === 'reading' || state === 'writing';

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

/** Validates one untrusted line of a stream before it is used. */
export function isChatEvent(value: unknown): value is ChatEvent {
  if (!isObject(value)) return false;
  switch (value.type) {
    case 'start':
      return isTurn(value.turn) && typeof value.readFrom === 'number';
    case 'text':
      return typeof value.text === 'string';
    case 'end':
      return isTurn(value.turn);
    default:
      return false;
  }
}
