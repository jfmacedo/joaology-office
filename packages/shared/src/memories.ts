import { isAiProblem, type AiProblem } from './ai.ts';
import type { ChatLanguage } from './chat.ts';

/**
 * `GET` lists the memories and `POST` adds one. Below it, by the memory's ID:
 * `PATCH` and `DELETE`. `PUT` on /mode chooses the mode. `POST` on /suggest
 * asks an employee for suggestions, and on /suggest/stop ends that. `DELETE`
 * on /suggestions/ and an ID refuses one.
 */
export const MEMORIES_PATH = '/api/memories';

export const MEMORY_KINDS = [
  'preference',
  'project',
  'instruction',
  'fact',
] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

/** Characters. Short, because a local model reads it again and again. */
export const LONGEST_MEMORY = 600;

/**
 * `manual`: whatever an AI suggests is saved only after the CEO has confirmed
 * it. `automatic` is prepared for later providers and can't be chosen yet.
 */
export const MEMORY_MODES = ['manual', 'automatic'] as const;
export type MemoryMode = (typeof MEMORY_MODES)[number];

/** Who may use a memory. The CEO sees all of them. */
export type Audience =
  /** The private memory of one employee. */
  | { type: 'private'; agentId: string }
  /** Shared knowledge. Departments count with whoever is in them now. */
  | {
      type: 'selected';
      agentIds: readonly string[];
      departmentIds: readonly string[];
    }
  | { type: 'everyone' };

export interface MemoryContent {
  kind: MemoryKind;
  text: string;
  audience: Audience;
}

/** Where a suggestion comes from. Only the words of the CEO are used. */
export type MemorySource =
  | { type: 'conversation' }
  /** Null if the task was deleted. */
  | { type: 'task'; taskId: string | null };

/** Who has suggested it, and from what. */
export interface MemoryOrigin {
  agentId: string;
  source: MemorySource;
  model: string;
  /** Invented by the mock for tests. Must always be labelled. */
  simulated: boolean;
}

/** Waits for the CEO. It is not stored, and no employee can use it. */
export interface MemorySuggestion extends MemoryOrigin {
  id: string;
  kind: MemoryKind;
  text: string;
  createdAt: number;
}

export interface Memory extends MemoryContent {
  id: string;
  /** Missing for a memory that the CEO has written. */
  suggested?: MemoryOrigin & {
    /** The CEO has changed the words. */
    edited: boolean;
    /** Saved without a question, in the automatic mode. */
    automatic: boolean;
  };
  version: number;
  createdAt: number;
  updatedAt: number;
}

/** `id` comes from the page, so that sending it twice adds one memory. */
export interface NewMemory extends MemoryContent {
  id: string;
  /** The suggestion that the CEO confirms with it. */
  suggestionId?: string;
}

/** `version` is the one that the CEO has seen. */
export type MemoryChange = { version: number } & MemoryContent;

export interface MemoryList {
  memories: readonly Memory[];
  suggestions: readonly MemorySuggestion[];
  mode: MemoryMode;
  /** Whether the automatic mode can be chosen. */
  automaticAvailable: boolean;
}

/** Where an employee looks. Which conversation it was is not kept. */
export type SuggestionSource =
  | { type: 'conversation'; conversationId: string }
  | { type: 'task'; taskId: string };

export interface SuggestionRequest {
  agentId: string;
  source: SuggestionSource;
  /** For the texts, if the CEO's own words don't show another one. */
  language: ChatLanguage;
}

export interface SuggestionResult {
  /** New suggestions. */
  count: number;
  /** Something was left out because it looked like a password or a key. */
  withheld: boolean;
  problem?: AiProblem;
}

/** Whether an employee may use it. */
export function mayUse(
  audience: Audience,
  { id, departmentId }: { id: string; departmentId: string },
): boolean {
  switch (audience.type) {
    case 'private':
      return audience.agentId === id;
    case 'selected':
      return (
        audience.agentIds.includes(id) ||
        audience.departmentIds.includes(departmentId)
      );
    case 'everyone':
      return true;
  }
}

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

export const isMemoryKind = (value: unknown): value is MemoryKind =>
  MEMORY_KINDS.some((one) => one === value);

export const isMemoryMode = (value: unknown): value is MemoryMode =>
  MEMORY_MODES.some((one) => one === value);

export function isAudience(value: unknown): value is Audience {
  if (!isObject(value)) return false;
  switch (value.type) {
    case 'private':
      return typeof value.agentId === 'string';
    case 'selected':
      return (
        isTextList(value.agentIds) &&
        isTextList(value.departmentIds) &&
        value.agentIds.length + value.departmentIds.length > 0
      );
    case 'everyone':
      return true;
    default:
      return false;
  }
}

export const isMemorySource = (value: unknown): value is MemorySource =>
  isObject(value) &&
  (value.type === 'conversation' ||
    (value.type === 'task' &&
      (value.taskId === null || typeof value.taskId === 'string')));

const isOrigin = (value: Unknown) =>
  typeof value.agentId === 'string' &&
  isMemorySource(value.source) &&
  typeof value.model === 'string' &&
  typeof value.simulated === 'boolean';

/** Validates untrusted data before it is used. */
export function isMemory(value: unknown): value is Memory {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    isMemoryKind(value.kind) &&
    typeof value.text === 'string' &&
    isAudience(value.audience) &&
    (value.suggested === undefined ||
      (isObject(value.suggested) &&
        isOrigin(value.suggested) &&
        typeof value.suggested.edited === 'boolean' &&
        typeof value.suggested.automatic === 'boolean')) &&
    typeof value.version === 'number' &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number'
  );
}

const isSuggestion = (value: unknown): value is MemorySuggestion =>
  isObject(value) &&
  typeof value.id === 'string' &&
  isMemoryKind(value.kind) &&
  typeof value.text === 'string' &&
  isOrigin(value) &&
  typeof value.createdAt === 'number';

export function isMemoryList(value: unknown): value is MemoryList {
  return (
    isObject(value) &&
    Array.isArray(value.memories) &&
    value.memories.every(isMemory) &&
    Array.isArray(value.suggestions) &&
    value.suggestions.every(isSuggestion) &&
    isMemoryMode(value.mode) &&
    typeof value.automaticAvailable === 'boolean'
  );
}

export function isSuggestionResult(value: unknown): value is SuggestionResult {
  return (
    isObject(value) &&
    typeof value.count === 'number' &&
    typeof value.withheld === 'boolean' &&
    (value.problem === undefined || isAiProblem(value.problem))
  );
}
