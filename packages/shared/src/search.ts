/** POST, so that what the CEO looks for is in no address. Needs a session. */
export const SEARCH_PATH = '/api/search';

export const SEARCH_LENGTH = { min: 2, max: 100 } as const;

/** Everything, or only the conversations. */
export const SEARCH_SCOPES = ['all', 'conversations'] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

/** The words around what was found, if the title doesn't show it. */
interface Found {
  id: string;
  title: string;
  excerpt?: string;
}

export interface FoundConversation extends Found {
  kind: 'conversation';
  agentId: string;
  archived: boolean;
}
export interface FoundTask extends Found {
  kind: 'task';
  agentId: string;
}
export interface FoundFile extends Found {
  kind: 'file';
}
export type SearchHit = FoundConversation | FoundTask | FoundFile;

export interface SearchResult {
  hits: readonly SearchHit[];
  /** There are more than these. */
  more: boolean;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isHit = (value: unknown): value is SearchHit =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.title === 'string' &&
  (value.excerpt === undefined || typeof value.excerpt === 'string') &&
  (value.kind === 'file' ||
    (value.kind === 'task' && typeof value.agentId === 'string') ||
    (value.kind === 'conversation' &&
      typeof value.agentId === 'string' &&
      typeof value.archived === 'boolean'));

/** Validates an untrusted response body before it is used. */
export const isSearchResult = (value: unknown): value is SearchResult =>
  isObject(value) &&
  Array.isArray(value.hits) &&
  value.hits.every(isHit) &&
  typeof value.more === 'boolean';
