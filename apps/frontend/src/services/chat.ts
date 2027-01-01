import {
  CHAT_PATH,
  CSRF_HEADER,
  isConversation,
  type ChatLanguage,
  type Conversation,
} from '@office/shared';

/** The backend didn't do it: there is no session, or no usable answer. */
export type ChatFailure =
  'signed_out' | 'unreachable' | 'already_answering' | 'paused';

function failureOf({ status }: Response): ChatFailure {
  // Another page was faster.
  if (status === 409) return 'already_answering';
  if (status === 423) return 'paused';
  // 403 means that the page belongs to an older session.
  return status === 401 || status === 403 ? 'signed_out' : 'unreachable';
}

export async function loadConversation(
  agentId: string,
): Promise<Conversation | ChatFailure> {
  try {
    const response = await fetch(`${CHAT_PATH}/${agentId}`, {
      cache: 'no-store',
    });
    if (!response.ok) return failureOf(response);
    const body: unknown = await response.json();
    return isConversation(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** Stops the answer, or deletes the whole conversation. */
export async function changeConversation(
  agentId: string,
  change: 'stop' | 'delete',
  csrfToken: string,
): Promise<ChatFailure | undefined> {
  const path = `${CHAT_PATH}/${agentId}`;
  try {
    const response = await fetch(change === 'stop' ? `${path}/stop` : path, {
      method: change === 'stop' ? 'POST' : 'DELETE',
      headers: { [CSRF_HEADER]: csrfToken },
    });
    return response.ok ? undefined : failureOf(response);
  } catch {
    return 'unreachable';
  }
}

export interface Question {
  agentId: string;
  text: string;
  language: ChatLanguage;
  csrfToken: string;
}

/** Sends a message. The answer follows through the live events. */
export async function askAgent({
  agentId,
  text,
  language,
  csrfToken,
}: Question): Promise<ChatFailure | undefined> {
  try {
    const response = await fetch(`${CHAT_PATH}/${agentId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify({ text, language }),
    });
    return response.ok ? undefined : failureOf(response);
  } catch {
    return 'unreachable';
  }
}
