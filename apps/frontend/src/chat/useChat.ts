import { isAnswering } from '@office/shared';
import { use, useCallback, useEffect } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { useQueue } from '../live/liveStore.ts';
import type { ChatFailure } from '../services/chat.ts';
import { chatOf, chatStore, selectedOf, useChatState } from './chatStore.ts';

/** Milliseconds between checks while something is not as it should be. */
const CHECK_INTERVAL = 5_000;

/**
 * The open conversation with one employee, and what can be done with it.
 * Without an ID, for the CEO, nothing is loaded.
 */
export function useChat(agentId: string | undefined) {
  const { csrfToken, refresh } = use(SessionContext);
  const state = useChatState();
  /** Only once the list says which one it is. */
  const chatId =
    agentId !== undefined && state.list
      ? selectedOf(state, agentId)
      : undefined;
  const chat = chatOf(state, chatId ?? '');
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
      const failed = await request;
      if (failed === 'signed_out') await refresh();
      return failed;
    },
    [refresh],
  );

  const wanted = agentId !== undefined;
  const missing = wanted && !state.list;
  useEffect(() => {
    if (missing) void report(chatStore.loadList());
  }, [missing, report]);

  useEffect(() => {
    if (chatId !== undefined) void report(chatStore.load(chatId));
  }, [chatId, report]);

  useEffect(() => {
    if (!wanted || (chatId !== undefined && settled)) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void report(
        chatId === undefined ? chatStore.loadList() : chatStore.load(chatId),
      );
    }, CHECK_INTERVAL);
    return () => {
      clearInterval(timer);
    };
  }, [wanted, chatId, settled, report]);

  return { chatId, chat, csrfToken, report };
}
