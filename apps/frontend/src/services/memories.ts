import {
  CSRF_HEADER,
  isApiError,
  isMemory,
  isMemoryList,
  isSuggestionResult,
  MEMORIES_PATH,
  type ApiErrorCode,
  type MemoryChange,
  type MemoryMode,
  type NewMemory,
  type SuggestionRequest,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type MemoryFailure =
  | 'signed_out'
  | 'unreachable'
  | 'outdated'
  | 'secret'
  | 'storage_full'
  | 'not_available';

const FAILURES: Partial<Record<ApiErrorCode, MemoryFailure>> = {
  contains_secret: 'secret',
  not_available: 'not_available',
  not_found: 'outdated',
  outdated: 'outdated',
  storage_full: 'storage_full',
};

async function failureOf(response: Response): Promise<MemoryFailure> {
  // 403 means that the page belongs to an older session.
  if (response.status === 401 || response.status === 403) return 'signed_out';
  const body: unknown = await response.json();
  return (isApiError(body) && FAILURES[body.error]) || 'unreachable';
}

/** The checked answer, or why there is none. */
async function ask<Answer>(
  path: string,
  isAnswer: (value: unknown) => value is Answer,
  init: RequestInit = {},
): Promise<Answer | MemoryFailure> {
  try {
    const response = await fetch(MEMORIES_PATH + path, {
      cache: 'no-store',
      ...init,
    });
    if (!response.ok) return await failureOf(response);
    const body: unknown =
      response.status === 204 ? true : await response.json();
    return isAnswer(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** Some changes are only confirmed. */
const isDone = (value: unknown): value is true => value === true;

const sending = (
  method: 'POST' | 'PATCH' | 'PUT',
  body: unknown,
  csrfToken: string,
): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
  body: JSON.stringify(body),
});

const deleting = (csrfToken: string): RequestInit => ({
  method: 'DELETE',
  headers: { [CSRF_HEADER]: csrfToken },
});

export const loadMemories = () => ask('', isMemoryList);

export const addMemory = (memory: NewMemory, csrfToken: string) =>
  ask('', isMemory, sending('POST', memory, csrfToken));

export const changeMemory = (
  id: string,
  change: MemoryChange,
  csrfToken: string,
) => ask(`/${id}`, isMemory, sending('PATCH', change, csrfToken));

export const deleteMemory = (id: string, csrfToken: string) =>
  ask(`/${id}`, isDone, deleting(csrfToken));

export const refuseSuggestion = (id: string, csrfToken: string) =>
  ask(`/suggestions/${id}`, isDone, deleting(csrfToken));

export const chooseMemoryMode = (mode: MemoryMode, csrfToken: string) =>
  ask('/mode', isDone, sending('PUT', { mode }, csrfToken));

/** Answered when the employee has finished, which can take a minute. */
export const suggestMemories = (
  request: SuggestionRequest,
  csrfToken: string,
) => ask('/suggest', isSuggestionResult, sending('POST', request, csrfToken));

export const stopSuggesting = (agentId: string, csrfToken: string) =>
  ask('/suggest/stop', isDone, sending('POST', { agentId }, csrfToken));
