import {
  CHAT_PATH,
  CSRF_HEADER,
  isChatEvent,
  isConversation,
  type ChatEvent,
  type ChatLanguage,
  type Conversation,
} from '@office/shared';

/** The backend didn't do it: there is no session, or no usable answer. */
export type ChatFailure = 'signed_out' | 'unreachable';

const failureOf = ({ status }: Response): ChatFailure =>
  // 403 means that the page belongs to an older session.
  status === 401 || status === 403 ? 'signed_out' : 'unreachable';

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

/**
 * Sends a message and passes on the answer while it is written. Returns a
 * failure if the answer never started or was broken off.
 */
export async function askAgent(
  { agentId, text, language, csrfToken }: Question,
  onEvent: (event: ChatEvent) => void,
): Promise<ChatFailure | undefined> {
  try {
    const response = await fetch(`${CHAT_PATH}/${agentId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify({ text, language }),
    });
    if (!response.ok) return failureOf(response);
    if (!response.body) return 'unreachable';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return 'unreachable';
      const text = rest + decoder.decode(value, { stream: true });
      const lines = text.split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) {
        const event: unknown = JSON.parse(line);
        if (!isChatEvent(event)) {
          await reader.cancel();
          return 'unreachable';
        }
        onEvent(event);
        if (event.type === 'end') return undefined;
      }
    }
  } catch {
    return 'unreachable';
  }
}
