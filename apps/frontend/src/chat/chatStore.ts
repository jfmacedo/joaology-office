import {
  isAnswering,
  type ChatEvent,
  type ChatLanguage,
  type ChatTurn,
  type Conversation,
  type ConversationSummary,
  type NewMessage,
} from '@office/shared';
import { useSyncExternalStore } from 'react';
import { hrefOf } from '../app/navigation.ts';
import {
  createConversation,
  deleteConversation,
  editConversation,
  loadAiStatus,
  loadConversation,
  loadConversations,
  sendMessage,
  stopAnswer,
  type ChatFailure,
} from '../services/chat.ts';

type Sent = Pick<NewMessage, 'text' | 'after' | 'files'>;

/** What the interface knows about one conversation. */
export interface Chat {
  /** Missing until the backend has answered. */
  conversation?: Conversation;
  /** Kept while another conversation is shown. */
  draft: string;
  /** They stay attached for the next messages, until the CEO removes them. */
  files: readonly string[];
  /** A message is on its way to the backend. */
  asking: boolean;
  /** A message whose arrival is not confirmed, and the one it follows. */
  sent?: Sent | undefined;
  /** Why the latest request did not work. */
  failure?: ChatFailure | undefined;
}

export interface ChatState {
  /** By ID. A new one that is not saved yet has the ID of `newWith`. */
  chats: ReadonlyMap<string, Chat>;
  /** All saved ones, with the latest first. Missing until loaded. */
  list?: readonly ConversationSummary[];
  /** Which conversation is shown for each employee. */
  selected: ReadonlyMap<string, string>;
  /** Whose conversation the page of the conversations shows. */
  shownAgent?: string | undefined;
}

export interface Details {
  title: string;
  context: string;
}

const NEW: Chat = { draft: '', files: [], asking: false };

const newWith = (agentId: string) => `new:${agentId}`;
/** Whether it exists only on this page, until something is written. */
export const isNew = (id: string) => id.startsWith('new:');

export const chatOf = (state: ChatState, id: string): Chat =>
  state.chats.get(id) ?? NEW;

/** The conversation that is shown for an employee. */
export const selectedOf = (state: ChatState, agentId: string): string =>
  state.selected.get(agentId) ?? newWith(agentId);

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
 * Whether a message has arrived. Unknown while nothing follows the one that
 * the page had seen. The backend decides in the same way.
 */
function hasArrived(
  conversation: Conversation | undefined,
  { text, after, files = [] }: Sent,
): boolean | undefined {
  const next = conversation?.turns.find(({ id }) => id > after);
  const given = next?.files?.map(({ id }) => id) ?? [];
  return (
    next &&
    next.question === text &&
    JSON.stringify(given) === JSON.stringify(files)
  );
}

const withoutText = (draft: string, text: string) =>
  draft.trim() === text ? '' : draft;

/** Takes over a conversation, and with it what became of the message. */
function withConversation(
  { sent, draft, failure }: Chat,
  conversation: Conversation,
): Partial<Chat> {
  const arrived = sent && hasArrived(conversation, sent);
  if (!sent || arrived === undefined) return { conversation };
  return {
    conversation,
    sent: undefined,
    draft: arrived ? withoutText(draft, sent.text) : draft,
    failure: arrived ? undefined : failure,
  };
}

/** What was loaded, with what the page already knows beyond it. */
function merged(known: Conversation | undefined, loaded: Conversation) {
  const first = loaded.turns[0]?.id;
  const last = loaded.turns.at(-1)?.id ?? Infinity;
  if (!known) return loaded;
  // Live events can be faster than the answer.
  const newer = known.turns.filter(({ id }) => id >= last);
  const turns = newer.reduce(withTurn, loaded.turns);
  // Older pages stay, if nothing is missing between them.
  const older =
    first !== undefined && known.turns.some(({ id }) => id === first)
      ? known.turns.filter(({ id }) => id < first)
      : [];
  return older.length > 0
    ? { ...loaded, turns: [...older, ...turns], earlier: known.earlier }
    : { ...loaded, turns };
}

/** Each employee keeps the conversation that is open, if it still exists. */
function settle(
  { selected, chats }: ChatState,
  list: readonly ConversationSummary[],
): ReadonlyMap<string, string> {
  const next = new Map<string, string>();
  for (const [agentId, id] of selected) {
    if (isNew(id) || list.some((one) => one.id === id)) next.set(agentId, id);
  }
  for (const { id, agentId, archivedAt } of list) {
    if (next.has(agentId) || archivedAt !== null) continue;
    // What is being written must not move to another conversation.
    const unsent = chats.get(newWith(agentId));
    next.set(
      agentId,
      unsent && (unsent.draft || unsent.asking) ? newWith(agentId) : id,
    );
  }
  return next;
}

/**
 * Conversations as the backend reports them. It lives outside React, so an
 * answer goes on while another employee or page is shown, and only the chat
 * is drawn again. Nothing is saved in the browser.
 */
export function createChatStore() {
  let state: ChatState = { chats: new Map(), selected: new Map() };
  /** Changes at sign-out, so that late answers are recognised. */
  let version = 0;
  /** So that an older list never replaces a newer one. */
  let lists = 0;
  const listeners = new Set<() => void>();
  /** Chosen once, so that sending again doesn't add a second one. */
  const newIds = new Map<string, string>();

  const publish = (next: ChatState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const change = (id: string, update: (chat: Chat) => Partial<Chat>) => {
    const chat = chatOf(state, id);
    const chats = new Map(state.chats);
    chats.set(id, { ...chat, ...update(chat) });
    publish({ ...state, chats });
  };

  const select = (agentId: string, id = newWith(agentId)) => {
    const selected = new Map(state.selected);
    selected.set(agentId, id);
    publish({ ...state, selected });
  };

  const forget = (id: string) => {
    const chats = new Map(state.chats);
    chats.delete(id);
    const list = state.list?.filter((one) => one.id !== id);
    publish({
      ...state,
      chats,
      ...(list && { list, selected: settle(state, list) }),
    });
  };

  /** Keeps an opened conversation in step with the list. */
  const loadList = async (): Promise<ChatFailure | undefined> => {
    const before = version;
    const own = ++lists;
    const list = await loadConversations();
    if (before !== version || own !== lists) return undefined;
    if (typeof list === 'string') return list;
    const chats = new Map(state.chats);
    const outdated: string[] = [];
    for (const [id, chat] of chats) {
      if (isNew(id)) continue;
      const summary = list.find((one) => one.id === id);
      if (!summary) chats.delete(id);
      else if (chat.conversation) {
        // The project is not in the list.
        if (chat.conversation.version !== summary.version) outdated.push(id);
        chats.set(id, {
          ...chat,
          conversation: { ...chat.conversation, ...summary },
        });
      }
    }
    publish({ ...state, chats, list, selected: settle(state, list) });
    for (const id of outdated) void load(id);
    return undefined;
  };

  const load = async (id: string): Promise<ChatFailure | undefined> => {
    const before = version;
    if (isNew(id)) {
      const agentId = id.slice('new:'.length);
      const ai = await loadAiStatus(agentId);
      if (before !== version) return undefined;
      if (typeof ai === 'string') {
        change(id, () => ({ failure: ai }));
        return ai;
      }
      change(id, () => ({ failure: undefined, conversation: empty(id, ai) }));
      return undefined;
    }
    const answer = await loadConversation(id);
    // Signed out meanwhile.
    if (before !== version) return undefined;
    if (typeof answer === 'string') {
      if (answer === 'outdated') {
        // It is gone.
        forget(id);
        return loadList();
      }
      change(id, () => ({ failure: answer }));
      return answer;
    }
    change(id, (chat) => ({
      ...withConversation(chat, merged(chat.conversation, answer)),
      failure: undefined,
    }));
    return undefined;
  };

  /** Saves a new conversation, or tells why it can't be saved. */
  const save = async (
    id: string,
    details: Partial<Details>,
    csrfToken: string,
  ): Promise<{ id: string } | ChatFailure> => {
    if (!isNew(id)) return { id };
    const agentId = id.slice('new:'.length);
    const savedId = newIds.get(agentId) ?? crypto.randomUUID();
    newIds.set(agentId, savedId);
    const before = version;
    const saved = await createConversation(
      { id: savedId, agentId, ...details },
      csrfToken,
    );
    if (before !== version) return 'signed_out';
    if (typeof saved === 'string') return saved;
    newIds.delete(agentId);
    // It goes on in the saved one, with what is already typed.
    const { conversation, draft, files, asking } = chatOf(state, id);
    const chats = new Map(state.chats);
    chats.delete(id);
    chats.set(savedId, {
      draft,
      files,
      asking,
      ...(conversation && {
        conversation: {
          ...conversation,
          ...saved,
          context: details.context ?? '',
        },
      }),
    });
    const selected = new Map(state.selected);
    if (selectedOf(state, agentId) === id) selected.set(agentId, savedId);
    const list = [
      saved,
      ...(state.list ?? []).filter((one) => one.id !== savedId),
    ];
    publish({ ...state, chats, selected, list });
    return { id: savedId };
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
    loadList,
    select,

    /** Takes over a live event. Conversations never opened stay unknown. */
    apply: (id: string, event: ChatEvent) => {
      if (event.type === 'deleted') {
        forget(id);
        return;
      }
      const { conversation } = chatOf(state, id);
      if (!conversation) return;
      const { turns } = conversation;
      if (event.type === 'turn') {
        const { turn, readFrom } = event;
        change(id, (chat) =>
          withConversation(chat, {
            ...conversation,
            readFrom,
            turns: withTurn(turns, turn),
          }),
        );
        return;
      }
      const turn = turns.find((one) => one.id === event.turnId);
      if (!turn || turn.answer.length < event.at) {
        // Something is missing.
        void load(id);
        return;
      }
      const end = event.at + event.text.length;
      if (!isAnswering(turn) || turn.answer.length >= end) return;
      const answer = turn.answer.slice(0, event.at) + event.text;
      change(id, () => ({
        conversation: {
          ...conversation,
          turns: turns.map((one) =>
            one === turn ? { ...turn, answer, state: 'writing' } : one,
          ),
        },
      }));
    },

    /** Loads everything again that was opened before. */
    reload: () => {
      void loadList();
      for (const id of state.chats.keys()) void load(id);
    },

    /** Adds the messages before the first one that is shown. */
    async loadEarlier(id: string): Promise<ChatFailure | undefined> {
      const first = chatOf(state, id).conversation?.turns[0]?.id;
      if (first === undefined) return undefined;
      const before = version;
      const page = await loadConversation(id, first);
      if (before !== version) return undefined;
      if (typeof page === 'string') return page;
      const { conversation } = chatOf(state, id);
      // Pressed twice, or loaded again meanwhile.
      if (!conversation || conversation.turns[0]?.id !== first)
        return undefined;
      change(id, () => ({
        conversation: {
          ...conversation,
          earlier: page.earlier,
          turns: [...page.turns, ...conversation.turns],
        },
      }));
      return undefined;
    },

    setDraft: (id: string, draft: string) => {
      change(id, () => ({ draft }));
    },
    attach: (id: string, files: readonly string[]) => {
      change(id, () => ({ files }));
    },

    /**
     * The text stays in the draft until the backend has it. The first message
     * saves a new conversation. If the confirmation is lost, sending the same
     * text again asks for the same message, so it is never asked twice.
     */
    async ask(
      from: string,
      text: string,
      language: ChatLanguage,
      csrfToken: string,
      /** What was attached, or for an earlier message the same as then. */
      files = chatOf(state, from).files,
    ): Promise<ChatFailure | undefined> {
      // A second press of the key must not ask twice.
      if (chatOf(state, from).asking) return undefined;
      const before = version;
      change(from, () => ({ asking: true, failure: undefined }));
      const saved = await save(from, {}, csrfToken);
      if (before !== version) return undefined;
      const id = typeof saved === 'string' ? from : saved.id;
      const { conversation } = chatOf(state, id);
      const sent = {
        text,
        after: conversation?.turns.at(-1)?.id ?? 0,
        ...(files.length > 0 && { files }),
      };
      let failure: ChatFailure | undefined;
      if (typeof saved === 'string') failure = saved;
      else {
        change(id, () => ({ sent }));
        failure = await sendMessage(id, { language, ...sent }, csrfToken);
        if (before !== version) return undefined;
        // A live event can arrive although the confirmation is lost.
        if (hasArrived(chatOf(state, id).conversation, sent)) {
          failure = undefined;
        }
      }
      change(id, (chat) => ({
        asking: false,
        draft: failure ? chat.draft : withoutText(chat.draft, text),
        failure,
        // Otherwise it may have arrived, or can still do so.
        ...((!failure || failure === 'outdated') && { sent: undefined }),
      }));
      // Shows the message even without live events, or the one that another
      // page has sent.
      if (!failure || failure === 'already_answering') return load(id);
      if (failure === 'outdated') {
        const problem = await load(id);
        if (before !== version || problem) return problem;
        // Unless the whole conversation is gone.
        if (chatOf(state, id).conversation) change(id, () => ({ failure }));
      }
      return failure;
    },

    /** The answer then ends by itself, with what was written so far. */
    async stop(
      id: string,
      csrfToken: string,
    ): Promise<ChatFailure | undefined> {
      const before = version;
      const failure = await stopAnswer(id, csrfToken);
      if (failure && before === version) change(id, () => ({ failure }));
      return failure;
    },

    /** Its title and its project, also for one that is not saved yet. */
    async edit(
      id: string,
      details: Details,
      csrfToken: string,
    ): Promise<ChatFailure | undefined> {
      const { conversation } = chatOf(state, id);
      const result = isNew(id)
        ? await save(id, details, csrfToken)
        : conversation
          ? await editConversation(
              id,
              { version: conversation.version, ...details },
              csrfToken,
            )
          : 'unreachable';
      if (typeof result === 'string') return result;
      await loadList();
      return load(result.id);
    },

    /** Puts it aside, or takes it back. */
    async archive(
      { id, version: seen }: Pick<ConversationSummary, 'id' | 'version'>,
      archived: boolean,
      csrfToken: string,
    ): Promise<ChatFailure | undefined> {
      const result = await editConversation(
        id,
        { version: seen, archived },
        csrfToken,
      );
      await loadList();
      return typeof result === 'string' ? result : undefined;
    },

    /** Deletes one in the backend too, or without an ID all of them. */
    async remove(
      id: string | undefined,
      csrfToken: string,
    ): Promise<ChatFailure | undefined> {
      const failure = await deleteConversation(id, csrfToken);
      // Already deleted in another window.
      if (failure && failure !== 'outdated') return failure;
      if (id !== undefined) forget(id);
      return loadList();
    },

    /** For the page of the conversations. */
    show: (agentId: string | undefined, id?: string) => {
      if (agentId !== undefined && id !== undefined) select(agentId, id);
      publish({ ...state, shownAgent: agentId });
    },

    /** For signing out. */
    reset: () => {
      version++;
      newIds.clear();
      publish({ chats: new Map(), selected: new Map() });
    },
  };
}

/** How a new conversation looks before anything is written. */
const empty = (id: string, ai: Conversation['ai']): Conversation => ({
  id,
  agentId: id.slice('new:'.length),
  title: '',
  hasContext: false,
  context: '',
  archivedAt: null,
  messages: 0,
  createdAt: 0,
  updatedAt: 0,
  version: 0,
  turns: [],
  earlier: false,
  readFrom: 0,
  ai,
});

export const chatStore = createChatStore();

export function useChatState(): ChatState {
  return useSyncExternalStore(
    chatStore.subscribe,
    chatStore.getState,
    chatStore.getState,
  );
}

/** Opens a conversation on its own page, from anywhere. */
export function openConversation(agentId: string, id: string) {
  chatStore.show(agentId, id);
  window.location.hash = hrefOf('conversations');
}
