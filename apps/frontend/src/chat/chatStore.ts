import {
  isAnswering,
  type ChatEvent,
  type ChatTurn,
  type Conversation,
} from '@office/shared';
import {
  askAgent,
  changeConversation,
  loadConversation,
  type ChatFailure,
  type Question,
} from '../services/chat.ts';

/** What the interface knows about the conversation with one employee. */
export interface Chat {
  /** Missing until the backend has answered. */
  conversation?: Conversation;
  /** Kept while another employee is shown. */
  draft: string;
  /** This page has sent a message and waits for the end of the answer. */
  asking: boolean;
  /** Why the latest request did not work. */
  failure?: ChatFailure | undefined;
}

export interface ChatState {
  chats: ReadonlyMap<string, Chat>;
  /** Whose answer this page is receiving. Only one can answer at a time. */
  askingId?: string | undefined;
}

const NEW: Chat = { draft: '', asking: false };

export const chatOf = (state: ChatState, agentId: string): Chat =>
  state.chats.get(agentId) ?? NEW;

/**
 * Conversations as the backend reports them. It lives outside React, so an
 * answer goes on while another employee or page is shown, and only the chat
 * is drawn again. Nothing is saved in the browser.
 */
export function createChatStore() {
  let state: ChatState = { chats: new Map() };
  /** Changes with the conversations, so that late answers are recognised. */
  let version = 0;
  const listeners = new Set<() => void>();

  const publish = (next: ChatState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const change = (agentId: string, update: (chat: Chat) => Partial<Chat>) => {
    const chat = chatOf(state, agentId);
    const chats = new Map(state.chats);
    chats.set(agentId, { ...chat, ...update(chat) });
    const askingId = [...chats].find(([, { asking }]) => asking)?.[0];
    publish({ chats, askingId });
  };

  const changeLast = (
    agentId: string,
    update: (turn: ChatTurn) => ChatTurn,
  ) => {
    change(agentId, ({ conversation }) => {
      const last = conversation?.turns.at(-1);
      if (!conversation || !last) return {};
      const turns = [...conversation.turns.slice(0, -1), update(last)];
      return { conversation: { ...conversation, turns } };
    });
  };

  const apply = (agentId: string, event: ChatEvent) => {
    switch (event.type) {
      case 'start':
        change(agentId, ({ conversation, draft }) => {
          if (!conversation) return {};
          const { question } = event.turn;
          const last = conversation.turns.at(-1);
          // The backend replaces an attempt that had no answer.
          const retried = last?.question === question && last.answer === '';
          const before = conversation.turns.slice(0, retried ? -1 : undefined);
          return {
            draft: draft.trim() === question ? '' : draft,
            conversation: {
              ...conversation,
              readFrom: event.readFrom,
              turns: [...before, event.turn],
            },
          };
        });
        break;
      case 'text':
        changeLast(agentId, (turn) => ({
          ...turn,
          answer: turn.answer + event.text,
          state: 'writing',
        }));
        break;
      case 'end':
        changeLast(agentId, () => event.turn);
    }
  };

  const load = async (agentId: string): Promise<ChatFailure | undefined> => {
    if (chatOf(state, agentId).asking) return undefined;
    const before = version;
    const answer = await loadConversation(agentId);
    // Something changed meanwhile, so this is already old.
    if (before !== version) return undefined;
    if (typeof answer === 'string') {
      change(agentId, () => ({ failure: answer }));
      return answer;
    }
    change(agentId, () => ({ conversation: answer, failure: undefined }));
    return undefined;
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,
    load,

    setDraft: (agentId: string, draft: string) => {
      change(agentId, () => ({ draft }));
    },

    /** The text stays in the draft until the backend has it. */
    async ask(question: Question): Promise<ChatFailure | undefined> {
      const { agentId } = question;
      if (state.askingId !== undefined) return undefined;
      const own = ++version;
      change(agentId, () => ({ asking: true, failure: undefined }));
      const failure = await askAgent(question, (event) => {
        if (own === version) apply(agentId, event);
      });
      // Signed out meanwhile.
      if (own !== version) return undefined;
      version++;
      if (failure) {
        changeLast(agentId, (turn) =>
          isAnswering(turn) ? { ...turn, state: 'failed' } : turn,
        );
      }
      change(agentId, () => ({ asking: false, failure }));
      return failure;
    },

    /** The answer then ends by itself, with what was written so far. */
    async stop(
      agentId: string,
      csrfToken: string,
    ): Promise<ChatFailure | undefined> {
      const failure = await changeConversation(agentId, 'stop', csrfToken);
      if (failure) change(agentId, () => ({ failure }));
      return failure;
    },

    /** Deletes the conversation in the backend too. */
    async remove(
      agentId: string,
      csrfToken: string,
    ): Promise<ChatFailure | undefined> {
      const failure = await changeConversation(agentId, 'delete', csrfToken);
      if (failure) {
        change(agentId, () => ({ failure }));
        return failure;
      }
      return load(agentId);
    },

    /** For signing out. */
    reset: () => {
      version++;
      publish({ chats: new Map() });
    },
  };
}

export const chatStore = createChatStore();
