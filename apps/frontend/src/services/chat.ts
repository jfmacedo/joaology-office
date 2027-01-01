import {
  AI_STATUS_PATH,
  CHAT_PATH,
  CSRF_HEADER,
  isAiStatus,
  isApiError,
  isConversation,
  isConversationList,
  isConversationSummary,
  type AiStatus,
  type ApiErrorCode,
  type Conversation,
  type ConversationChange,
  type ConversationSummary,
  type NewConversation,
  type NewMessage,
} from '@office/shared';

/** The backend didn't do it: there is no session, or no usable answer. */
export type ChatFailure =
  | 'signed_out'
  | 'unreachable'
  | 'already_answering'
  | 'paused'
  | 'archived'
  /** It changed or was deleted meanwhile, for example in another window. */
  | 'outdated'
  | 'secret'
  | 'storage_full'
  /** An attached file is not for this employee, or can't be used. */
  | 'file_refused'
  | 'file_unusable';

const FAILURES: Partial<Record<ApiErrorCode, ChatFailure>> = {
  already_answering: 'already_answering',
  archived: 'archived',
  contains_secret: 'secret',
  file_unusable: 'file_unusable',
  no_access: 'file_refused',
  not_found: 'outdated',
  office_paused: 'paused',
  outdated: 'outdated',
  storage_full: 'storage_full',
};

async function failureOf(response: Response): Promise<ChatFailure> {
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
): Promise<Answer | ChatFailure> {
  try {
    const response = await fetch(path, { cache: 'no-store', ...init });
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isAnswer(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** For what is only confirmed. */
async function change(
  path: string,
  init: RequestInit,
): Promise<ChatFailure | undefined> {
  try {
    const response = await fetch(path, init);
    return response.ok ? undefined : await failureOf(response);
  } catch {
    return 'unreachable';
  }
}

const sending = (
  method: 'POST' | 'PATCH',
  body: unknown,
  csrfToken: string,
): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
  body: JSON.stringify(body),
});

export const loadConversations = () => ask(CHAT_PATH, isConversationList);

/** The latest messages, or those before a certain one. */
export const loadConversation = (
  id: string,
  before?: number,
): Promise<Conversation | ChatFailure> =>
  ask(
    `${CHAT_PATH}/${id}${before === undefined ? '' : `?before=${before}`}`,
    isConversation,
  );

/** Who would answer, before there is a conversation. */
export const loadAiStatus = (
  agentId: string,
): Promise<AiStatus | ChatFailure> =>
  ask(`${AI_STATUS_PATH}/${agentId}`, isAiStatus);

export const createConversation = (
  conversation: NewConversation,
  csrfToken: string,
): Promise<ConversationSummary | ChatFailure> =>
  ask(
    CHAT_PATH,
    isConversationSummary,
    sending('POST', conversation, csrfToken),
  );

export const editConversation = (
  id: string,
  changed: ConversationChange,
  csrfToken: string,
): Promise<ConversationSummary | ChatFailure> =>
  ask(
    `${CHAT_PATH}/${id}`,
    isConversationSummary,
    sending('PATCH', changed, csrfToken),
  );

/** One, or without an ID all of them. */
export const deleteConversation = (id: string | undefined, csrfToken: string) =>
  change(id === undefined ? CHAT_PATH : `${CHAT_PATH}/${id}`, {
    method: 'DELETE',
    headers: { [CSRF_HEADER]: csrfToken },
  });

export const stopAnswer = (id: string, csrfToken: string) =>
  change(`${CHAT_PATH}/${id}/stop`, {
    method: 'POST',
    headers: { [CSRF_HEADER]: csrfToken },
  });

/** Sends a message. The answer follows through the live events. */
export const sendMessage = (
  id: string,
  message: NewMessage,
  csrfToken: string,
) => change(`${CHAT_PATH}/${id}/messages`, sending('POST', message, csrfToken));
