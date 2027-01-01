import {
  isAiProblem,
  isAiStatus,
  type AiProblem,
  type AiStatus,
} from './ai.ts';
import { isUsedFile, type UsedFile } from './files.ts';

/**
 * GET lists the saved conversations, POST adds one and DELETE removes all. On
 * the address of one: GET, PATCH and DELETE, and POST on /messages and /stop.
 */
export const CHAT_PATH = '/api/conversations';

/** Characters in one message to an employee. */
export const LONGEST_QUESTION = 4_000;
export const LONGEST_CONVERSATION_TITLE = 80;
/** What the CEO writes about the project of one conversation. */
export const LONGEST_CONTEXT = 1_500;

/** The interface languages that employees can be asked to answer in. */
export const CHAT_LANGUAGES = ['en-GB', 'pt-BR'] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

/**
 * `waiting` in the queue, then `reading` until the first word, then `writing`. A `cut_off` answer reached
 * the length limit. `interrupted` means that the office stopped meanwhile. A
 * problem can also leave a part of an answer.
 */
export type TurnState =
  | 'waiting'
  | 'reading'
  | 'writing'
  | 'complete'
  | 'cut_off'
  | 'interrupted'
  /** The employee may not read an attached file any more. */
  | 'file_revoked'
  /** An attached file is damaged, or nothing in it can be used. */
  | 'file_unusable'
  | AiProblem;

const TURN_STATES = [
  'waiting',
  'reading',
  'writing',
  'complete',
  'cut_off',
  'interrupted',
  'file_revoked',
  'file_unusable',
];

/** One message of the CEO, and what the employee answered. */
export interface ChatTurn {
  id: number;
  question: string;
  answer: string;
  state: TurnState;
  /** Milliseconds since 1970. */
  createdAt: number;
  /** How many memories the employee was given with it. */
  memories?: number;
  /** What the CEO has attached, and what of it was read. */
  files?: readonly UsedFile[];
  /** Which model was chosen. Missing while the message waits. */
  model?: string;
  /** Invented by the mock for tests. Must always be labelled. */
  simulated?: boolean;
}

/** What the list shows of a saved conversation. */
export interface ConversationSummary {
  id: string;
  agentId: string;
  /** Empty until the first message, unless the CEO has chosen one. */
  title: string;
  hasContext: boolean;
  /** When the CEO put it aside, or null. */
  archivedAt: number | null;
  messages: number;
  createdAt: number;
  /** The latest message. */
  updatedAt: number;
  /** Counts the changes that the CEO made to it, not its messages. */
  version: number;
}

export interface Conversation extends ConversationSummary {
  /** Only for this conversation. No other one gets it. */
  context: string;
  /** The latest ones. */
  turns: readonly ChatTurn[];
  /** There are more before these. */
  earlier: boolean;
  /** The employee no longer reads anything before this turn. */
  readFrom: number;
  /** Who would answer now. */
  ai: AiStatus;
}

/** `id` comes from the page, so that sending it twice adds one. */
export interface NewConversation {
  id: string;
  agentId: string;
  title?: string;
  context?: string;
}

/** `version` is the one that the CEO has seen. */
export interface ConversationChange {
  version: number;
  title?: string;
  context?: string;
  archived?: boolean;
}

/**
 * A message to an employee. `after` is the ID of the last one that the page
 * has seen, or 0. The same text after the same one is the same message, sent
 * again because its confirmation was lost. After a newer one it is a new
 * message, so the CEO can repeat words on purpose.
 */
export interface NewMessage {
  text: string;
  language: ChatLanguage;
  after: number;
  /** Files that the employee reads for this one message. */
  files?: readonly string[];
}

/** A change in one conversation, sent as it happens. */
export type ChatEvent =
  /** A new message, or one whose state has changed. */
  | { type: 'turn'; turn: ChatTurn; readFrom: number }
  /** More of the answer. `at` is the length of the answer before it. */
  | { type: 'text'; turnId: number; at: number; text: string }
  /** The conversation is gone. */
  | { type: 'deleted' };

/** Not finished yet, so the employee takes no other message. */
export const isAnswering = ({ state }: ChatTurn) =>
  state === 'waiting' || state === 'reading' || state === 'writing';

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

export const isTurnState = (value: unknown): value is TurnState =>
  TURN_STATES.some((state) => state === value) || isAiProblem(value);

export function isTurn(value: unknown): value is ChatTurn {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.question === 'string' &&
    typeof value.answer === 'string' &&
    typeof value.createdAt === 'number' &&
    (value.memories === undefined || typeof value.memories === 'number') &&
    (value.files === undefined ||
      (Array.isArray(value.files) && value.files.every(isUsedFile))) &&
    (value.model === undefined || typeof value.model === 'string') &&
    (value.simulated === undefined || typeof value.simulated === 'boolean') &&
    isTurnState(value.state)
  );
}

/** Validates untrusted data before it is used. */
export function isConversationSummary(
  value: unknown,
): value is ConversationSummary {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.agentId === 'string' &&
    typeof value.title === 'string' &&
    typeof value.hasContext === 'boolean' &&
    (value.archivedAt === null || typeof value.archivedAt === 'number') &&
    typeof value.messages === 'number' &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number' &&
    typeof value.version === 'number'
  );
}

export const isConversationList = (
  value: unknown,
): value is ConversationSummary[] =>
  Array.isArray(value) && value.every(isConversationSummary);

export function isConversation(value: unknown): value is Conversation {
  return (
    isConversationSummary(value) &&
    'context' in value &&
    typeof value.context === 'string' &&
    'turns' in value &&
    Array.isArray(value.turns) &&
    value.turns.every(isTurn) &&
    'earlier' in value &&
    typeof value.earlier === 'boolean' &&
    'readFrom' in value &&
    typeof value.readFrom === 'number' &&
    'ai' in value &&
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
    case 'deleted':
      return true;
    default:
      return false;
  }
}
