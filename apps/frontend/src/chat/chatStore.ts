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
  /** A message is on its way to the backend. */
  asking: boolean;
  /** Why the latest request did not work. */
  failure?: ChatFailure | undefined;
}

export interface ChatState {
  chats: ReadonlyMap<string, Chat>;
}

const NEW: Chat = { draft: '', asking: false };

export const chatOf = (state: ChatState, agentId: string): Chat =>
  state.chats.get(agentId) ?? NEW;

/** How far a message is. It never goes back. */
const progressOf = (turn: ChatTurn) =>
  isAnswering(turn) ? ['waiting', 'reading', 'writing'].indexOf(turn.state) : 3;

/** Adds a message, or brings it up to date. */
function withTurn(turns: readonly ChatTurn[], turn: ChatTurn) {
  const known = turns.find(({ id }) => id === turn.id);
  if (known) {
    const ahead = progressOf(known) - progressOf(turn);
    const longer = known.answer.length > turn.answer.length;
    // Loaded meanwhile, so this news is older.
    if (ahead > 0 || (ahead === 0 && longer)) return turns;
    return turns.map((one) => (one === known ? turn : one));
  }
  const last = turns.at(-1);
  if (last && last.id > turn.id) return turns;
  // The backend replaces an attempt that had no answer.
  const retried = last?.question === turn.question && last.answer === '';
  return [...turns.slice(0, retried ? -1 : undefined), turn];
}

/**
 * Conversations as the backend reports them. It lives outside React, so an
 * answer goes on while another employee or page is shown, and only the chat
 * is drawn again. Nothing is saved in the browser.
 */
export function createChatStore() {
  let state: ChatState = { chats: new Map() };
  /** Changes at sign-out, so that late answers are recognised. */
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
    publish({ chats });
  };

  const load = async (agentId: string): Promise<ChatFailure | undefined> => {
    const before = version;
    const answer = await loadConversation(agentId);
    // Signed out meanwhile.
    if (before !== version) return undefined;
    if (typeof answer === 'string') {
      change(agentId, () => ({ failure: answer }));
      return answer;
    }
    change(agentId, ({ conversation }) => {
      // Live events can be faster than this answer.
      const newer = conversation?.turns.filter(
        ({ id }) => id >= (answer.turns.at(-1)?.id ?? Infinity),
      );
      const turns = (newer ?? []).reduce(withTurn, answer.turns);
      return { conversation: { ...answer, turns }, failure: undefined };
    });
    return undefined;
  };

  /** Takes over a live event. Conversations never opened stay unknown. */
  const apply = (agentId: string, event: ChatEvent) => {
    const { conversation } = chatOf(state, agentId);
    if (!conversation) return;
    const { turns } = conversation;
    switch (event.type) {
      case 'turn': {
        const { turn, readFrom } = event;
        change(agentId, () => ({
          conversation: {
            ...conversation,
            readFrom,
            turns: withTurn(turns, turn),
          },
        }));
        break;
      }
      case 'text': {
        const turn = turns.find(({ id }) => id === event.turnId);
        if (!turn || turn.answer.length < event.at) {
          // Something is missing.
          void load(agentId);
          return;
        }
        const end = event.at + event.text.length;
        if (!isAnswering(turn) || turn.answer.length >= end) return;
        const answer = turn.answer.slice(0, event.at) + event.text;
        change(agentId, () => ({
          conversation: {
            ...conversation,
            turns: turns.map((one) =>
              one === turn ? { ...turn, answer, state: 'writing' } : one,
            ),
          },
        }));
        break;
      }
      case 'cleared':
        change(agentId, () => ({
          conversation: { ...conversation, turns: [], readFrom: 0 },
        }));
    }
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
    apply,

    /** Loads everything again that was opened before. */
    reload: () => {
      for (const agentId of state.chats.keys()) void load(agentId);
    },

    setDraft: (agentId: string, draft: string) => {
      change(agentId, () => ({ draft }));
    },

    /** The text stays in the draft until the backend has it. */
    async ask(question: Question): Promise<ChatFailure | undefined> {
      const { agentId, text } = question;
      // A second press of the key must not ask twice.
      if (chatOf(state, agentId).asking) return undefined;
      const before = version;
      change(agentId, () => ({ asking: true, failure: undefined }));
      const failure = await askAgent(question);
      if (before !== version) return undefined;
      change(agentId, ({ draft }) => ({
        asking: false,
        draft: !failure && draft.trim() === text ? '' : draft,
        failure,
      }));
      // Shows the message even without live events, or the one that another
      // page has sent.
      if (!failure || failure === 'already_answering') return load(agentId);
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
