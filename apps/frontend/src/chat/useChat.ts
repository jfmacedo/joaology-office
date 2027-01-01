import { isAnswering } from '@office/shared';
import { use, useCallback, useEffect, useSyncExternalStore } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { useQueue } from '../live/liveStore.ts';
import type { ChatFailure } from '../services/chat.ts';
import { chatOf, chatStore } from './chatStore.ts';

/** Milliseconds between checks while something is not as it should be. */
const CHECK_INTERVAL = 5_000;

/**
 * The conversation with one employee, and what can be done with it. Without
 * an ID, for the CEO, nothing is loaded.
 */
export function useChat(agentId: string | undefined) {
  const { csrfToken, refresh } = use(SessionContext);
  const read = () => chatOf(chatStore.getState(), agentId ?? '');
  const chat = useSyncExternalStore(chatStore.subscribe, read, read);
  const { conversation, failure } = chat;
  const live = useQueue() !== undefined;
  const last = conversation?.turns.at(-1);
  const settled =
    failure === undefined &&
    conversation?.ai.status === 'ready' &&
    // Without live events, only asking shows how it goes on.
    (live || !last || !isAnswering(last));

  /** A session that has ended closes the office. */
  const report = useCallback(
    async (request: Promise<ChatFailure | undefined>) => {
      if ((await request) === 'signed_out') await refresh();
    },
    [refresh],
  );

  useEffect(() => {
    if (agentId !== undefined) void report(chatStore.load(agentId));
  }, [agentId, report]);

  useEffect(() => {
    if (agentId === undefined || settled) return;
    const timer = setInterval(() => {
      if (!document.hidden) void report(chatStore.load(agentId));
    }, CHECK_INTERVAL);
    return () => {
      clearInterval(timer);
    };
  }, [agentId, settled, report]);

  return { chat, csrfToken, report };
}
