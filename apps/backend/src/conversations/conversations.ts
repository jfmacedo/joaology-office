import {
  isAiProblem,
  type ChatEvent,
  type ChatTurn,
  type Conversation,
  type ConversationChange,
  type ConversationSummary,
  type NewConversation,
  type NewMessage,
} from '@office/shared';
import {
  instructionsFor,
  withProject,
  withReminders,
} from '../agents/instructions.ts';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import { isStopReason } from '../audit/events.ts';
import type { Roster } from '../agents/roster.ts';
import type { Ai } from '../ai/ai.ts';
import { withFiles, weightOf } from '../files/prompt.ts';
import {
  NO_FILES,
  type FileProblem,
  type Reading,
  type ReadFile,
} from '../files/reading.ts';
import { AiError, type AiMessage, type Origin } from '../ai/provider.ts';
import type { Live } from '../live/live.ts';
import type { Memories } from '../memories/memories.ts';
import { withMemories } from '../memories/prompt.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import type { Storage } from '../storage/database.ts';
import {
  createConversationStore,
  type Outcome,
  type StoredConversation,
  type StoredTurn,
} from './conversationStore.ts';

/** A plan or report of a page. Over a minute of writing on the target Mac. */
const ANSWER_TOKENS = 768;
/**
 * Characters the model gets: the project, earlier messages and the new one.
 * Leaves room to answer.
 */
const LONGEST_HISTORY = 6_000;
/** The same with files, as `weightOf` counts it. */
const LONGEST_WITH_FILES = 7_500;
/**
 * What is kept when that is too much. Much less, because the model must read
 * everything again whenever the start changes, and otherwise only the end.
 */
const KEPT_HISTORY = 2_000;
const LEAST_HISTORY = 500;
/** Messages that a page gets at once. It can ask for the ones before. */
const PAGE = 100;
const MOST_CONVERSATIONS = 500;
/** Milliseconds between saving parts of an answer. */
const SAVE_EVERY = 2_000;

export type ConversationRefusal =
  | 'already_answering'
  | 'archived'
  | 'contains_secret'
  /** An attached file is not for this employee, or can't be used. */
  | 'no_access'
  | 'file_unusable'
  | 'not_found'
  | 'outdated'
  | 'storage_full';

/** An answer that is waited for or written. */
interface Active {
  conversationId: string;
  /** As the pages see it now. The database is a little behind. */
  turn: ChatTurn;
  controller: AbortController;
  /** The CEO has deleted the conversation meanwhile. */
  deleted: boolean;
  /**
   * Memories that the model has been given, also through earlier answers.
   * Missing while it only waits for its turn.
   */
  used?: Used;
}

/** What the model knows, by its IDs. */
interface Used {
  memories: readonly string[];
  files: readonly string[];
}

/** The message can't be answered with its files. */
class Withheld extends Error {
  readonly problem: FileProblem;
  constructor(problem: FileProblem) {
    super(problem);
    this.problem = problem;
  }
}

interface ConversationsOptions {
  storage: Storage;
  ai: Pick<Ai, 'generate' | 'status'>;
  roster: Pick<Roster, 'find'>;
  live: Pick<Live, 'publish' | 'record'>;
  memories?: Pick<Memories, 'recall' | 'stillValid' | 'mayUseAll'> | undefined;
  /** Opens the files that the CEO has attached. None without it. */
  reader?: Reading;
  audit?: Recorder;
  now?: () => number;
  saveEvery?: number;
  onProblem?: ((problem: string) => void) | undefined;
}

/** Only what a page may know. The rest is for the model. */
function shown(turn: StoredTurn): ChatTurn {
  const { id, question, answer, state, createdAt } = turn;
  const { memories, files, model, simulated } = turn;
  return {
    id,
    question,
    answer,
    state,
    createdAt,
    ...(memories !== undefined && { memories }),
    ...(files && { files }),
    ...(model !== undefined && { model }),
    ...(simulated !== undefined && { simulated }),
  };
}

function summaryOf(conversation: StoredConversation): ConversationSummary {
  const { id, agentId, title, hasContext, archivedAt } = conversation;
  const { messages, createdAt, updatedAt, version } = conversation;
  return {
    id,
    agentId,
    title,
    hasContext,
    archivedAt,
    messages,
    createdAt,
    updatedAt,
    version,
  };
}

/**
 * The CEO's conversations, as many as wanted with each employee. They are
 * saved encrypted and never mixed: a model gets only the messages and the
 * project of the one that is asked in. Nothing is logged.
 */
export function createConversations({
  storage,
  ai,
  roster,
  live,
  memories,
  reader = NO_FILES,
  audit = NO_AUDIT,
  now = Date.now,
  saveEvery = SAVE_EVERY,
  onProblem = () => {},
}: ConversationsOptions) {
  const store = createConversationStore(storage, { onProblem });
  /** By employee, because each of them answers one message at a time. */
  const active = new Map<string, Active>();
  const working = new Set<Promise<void>>();
  /** The office is ending, so stopped answers are interrupted ones. */
  let closing = false;

  const send = (conversationId: string, event: ChatEvent) => {
    live.publish({ type: 'chat', conversationId, event });
  };
  const changed = () => {
    live.publish({ type: 'conversations' });
  };

  const activeIn = (conversationId: string) =>
    [...active.values()].find((one) => one.conversationId === conversationId);

  /** A question as the model gets it now. */
  const textOf = (agentId: string, { sent, given, usual }: StoredTurn) =>
    withMemories(sent, memories?.stillValid(agentId, given) ?? [], usual);

  /** The earlier messages that the model still reads, and from where. */
  function history(
    { id, agentId, context, readFrom }: StoredConversation,
    turn: StoredTurn,
    /** The message as it is sent now, with its files. */
    sent: string,
  ): { messages: AiMessage[]; readFrom: number } {
    let read = store
      .turnsFrom(id, readFrom)
      .filter((one) => one.answer && one.id !== turn.id)
      .map((one) => ({ ...one, text: textOf(agentId, one) }));
    const withWords = turn.files !== undefined;
    const own = context.length + (withWords ? weightOf(sent) : sent.length);
    const longest = withWords ? LONGEST_WITH_FILES : LONGEST_HISTORY;
    const total = () =>
      read.reduce(
        (sum, { text, answer }) => sum + text.length + answer.length,
        0,
      );
    let from = readFrom;
    if (total() + own > longest) {
      const kept = Math.max(
        Math.min(KEPT_HISTORY - context.length, longest - own),
        LEAST_HISTORY,
      );
      while (total() > kept) read = read.slice(1);
      from = read[0]?.id ?? turn.id;
    }
    return {
      readFrom: from,
      messages: read.flatMap(({ text, answer }) => [
        { role: 'user', content: text },
        { role: 'assistant', content: answer },
      ]),
    };
  }

  /** Whether this employee may still know what has gone into an answer. */
  const mayUse = (
    agentId: string,
    workId: string,
    {
      memories: ids,
      files,
    }: { memories: readonly string[] } & {
      files: readonly (string | null)[];
    },
  ) =>
    (ids.length === 0 || memories?.mayUseAll(agentId, ids) === true) &&
    reader.mayReadAll({ agentId, workId }, files);

  /**
   * The memories and files behind what the employee would read. An answer can
   * repeat them, and a later answer can repeat that one. So if only one of them was
   * deleted or taken away, all earlier answers are out. Undefined then.
   */
  function usedIn(conversation: StoredConversation): Used | undefined {
    const { id, agentId, cleanFrom } = conversation;
    const { ids, lost } = store.usedSince(id, cleanFrom);
    const files = store.filesSince(id, cleanFrom);
    const kept = files.filter((one) => one !== null);
    return !lost && mayUse(agentId, id, { memories: ids, files })
      ? { memories: ids, files: kept }
      : undefined;
  }

  /** Opens what the CEO has attached, as it may be read at this moment. */
  function readFiles(
    { id: workId, agentId, context }: StoredConversation,
    { files = [], usual }: StoredTurn,
    words: string,
  ): readonly ReadFile[] {
    const result = reader.read(
      { agentId, workId, isConversation: true },
      files.map(({ id }) => id),
      usual,
      LONGEST_WITH_FILES - LEAST_HISTORY - context.length - weightOf(words),
    );
    if (typeof result === 'string') throw new Withheld(result);
    return result;
  }

  /**
   * Everything that the model gets, as it is allowed at this moment. If the
   * earlier answers are out, the employee starts afresh with this message. The
   * CEO still sees everything.
   */
  function requestFor(id: string, turn: StoredTurn) {
    const conversation = store.find(id);
    const employee = conversation && roster.find(conversation.agentId);
    if (!employee) throw new AiError('failed');
    const before = usedIn(conversation);
    const from = before
      ? conversation
      : { ...conversation, readFrom: turn.id, cleanFrom: turn.id };
    const given = memories?.stillValid(employee.id, turn.given) ?? [];
    const words = textOf(employee.id, turn);
    const files = readFiles(conversation, turn, words);
    const sent = withFiles(words, files, turn.usual);
    const { messages, readFrom } = history(from, turn, sent);
    const all: AiMessage[] = [
      {
        role: 'system',
        content: withProject(instructionsFor(employee), conversation.context),
      },
      ...messages,
      { role: 'user', content: sent },
    ];
    return {
      given,
      files: files.map(({ id, version, shortened }) => ({
        id,
        version,
        ...(shortened && { shortened }),
      })),
      read: files,
      readFrom,
      cleanFrom: from.cleanFrom,
      used: {
        memories: [...(before?.memories ?? []), ...given.map(({ id }) => id)],
        files: [...(before?.files ?? []), ...files.map(({ id }) => id)],
      },
      messages: all,
    };
  }

  /** What can't be saved is still shown, and the owner is told. */
  function save(work: () => void): void {
    try {
      work();
    } catch {
      onProblem('A part of a conversation could not be saved');
    }
  }

  /** Asks the model. Never rejects: a problem becomes the state of the turn. */
  async function answer(
    agentId: string,
    own: Active,
    asked: StoredTurn,
    readBefore: number,
  ): Promise<void> {
    const { conversationId, turn, controller } = own;
    let readFrom = readBefore;
    /** Why a file has ended it. */
    let withheld: FileProblem | undefined;
    /** A deleted conversation says nothing more. */
    const report = (event: ChatEvent) => {
      if (!own.deleted) send(conversationId, event);
    };
    const change = (state: ChatTurn['state']) => {
      turn.state = state;
      report({ type: 'turn', turn: { ...turn }, readFrom });
    };
    /** Refuses to start rather than to use something that isn't allowed. */
    const prepare = (origin?: Origin): readonly AiMessage[] | undefined => {
      try {
        const request = requestFor(conversationId, asked);
        store.settle(conversationId, turn.id, request, origin);
        own.used = request.used;
        for (const { id: fileId, version, area } of request.read) {
          audit.record({
            type: 'file-read',
            agentId,
            conversationId,
            fileId,
            version,
            scope: area,
          });
        }
        readFrom = request.readFrom;
        delete turn.memories;
        if (request.files.length > 0) turn.files = request.files;
        const { length } = request.given;
        if (length > 0) turn.memories = length;
        change('reading');
        return request.messages;
      } catch (error) {
        if (error instanceof Withheld) withheld = error.problem;
        controller.abort(new AiError('failed'));
        return undefined;
      }
    };
    let savedAt = now();
    let outcome: Omit<Outcome, 'answer' | 'state'> = {};
    change('waiting');
    try {
      const { complete, provider, model, simulated } = await ai.generate({
        agentId,
        activity: 'conversation',
        conversationId,
        // Put together when the model is asked, and not before.
        messages: [],
        maxTokens: ANSWER_TOKENS,
        signal: controller.signal,
        holdsFiles: () => (own.used?.files.length ?? 0) > 0,
        onQueued: () => {
          live.record(agentId, 'request-queued');
        },
        onStart: (origin) => {
          live.record(agentId, 'request-started');
          turn.model = origin.model;
          turn.simulated = origin.simulated;
          return prepare(origin);
        },
        onText: (text) => {
          const at = turn.answer.length;
          turn.answer += text;
          turn.state = 'writing';
          report({ type: 'text', turnId: turn.id, at, text });
          if (own.deleted || now() - savedAt < saveEvery) return;
          savedAt = now();
          save(() => {
            store.saveAnswer(conversationId, turn.id, turn.answer, savedAt);
          });
        },
      });
      outcome = { provider, model, simulated };
      turn.state = complete ? 'complete' : 'cut_off';
      if (!turn.answer.trim()) turn.state = 'failed';
      // Permissions of this moment count, and not those of the start.
      if (own.used && !mayUse(agentId, conversationId, own.used)) {
        turn.state = 'access_revoked';
      }
    } catch (error) {
      turn.state =
        withheld ?? (error instanceof AiError ? error.problem : 'failed');
      // Also for an answer that has failed.
      if (error instanceof AiError && error.origin) {
        outcome = error.origin;
        turn.model = error.origin.model;
        turn.simulated = error.origin.simulated;
      }
      if (closing && turn.state === 'cancelled') turn.state = 'interrupted';
    }
    active.delete(agentId);
    if (!own.deleted) {
      save(() => {
        const { answer: text, state } = turn;
        store.end(
          conversationId,
          turn.id,
          { answer: text, state, ...outcome },
          now(),
        );
      });
    }
    change(turn.state);
    changed();
    const reason = withheld ?? turn.state;
    if (isStopReason(reason)) {
      audit.record({ type: 'work-stopped', agentId, conversationId, reason });
    }
    if (turn.state === 'complete' || turn.state === 'cut_off') {
      live.record(agentId, 'request-answered');
    } else if (withheld) live.record(agentId, 'request-cancelled');
    else if (isAiProblem(turn.state)) {
      if (
        turn.state === 'cancelled' ||
        turn.state === 'paused' ||
        turn.state === 'access_revoked'
      ) {
        live.record(agentId, 'request-cancelled');
      } else live.record(agentId, 'request-failed', turn.state);
    }
  }

  const stop = (id: string) => activeIn(id)?.controller.abort();
  const stopAll = () => {
    for (const { controller } of active.values()) controller.abort();
  };
  /** Before its rows are gone, so that nothing more is written about it. */
  const giveUp = (own: Active) => {
    own.deleted = true;
    own.controller.abort();
  };

  return {
    list: (): ConversationSummary[] => store.all().map(summaryOf),

    /** The latest messages, or those before a certain one. */
    async view(
      id: string,
      before?: number,
    ): Promise<Conversation | 'not_found'> {
      const known = store.find(id);
      if (!known) return 'not_found';
      const status = await ai.status(known.agentId);
      // It can have changed while the AI was asked.
      const conversation = store.find(id);
      if (!conversation) return 'not_found';
      const turns = store.turns(id, PAGE, before);
      const running = activeIn(id)?.turn;
      const { readFrom, context } = conversation;
      return {
        ...summaryOf(conversation),
        context,
        readFrom,
        earlier: turns[0] !== undefined && store.hasBefore(id, turns[0].id),
        turns: turns.map((one) =>
          one.id === running?.id ? { ...running } : shown(one),
        ),
        ai: status,
      };
    },

    create(given: NewConversation): ConversationSummary | ConversationRefusal {
      const { id, agentId, context } = given;
      const known = store.find(id);
      // Sent twice. The first one counts.
      if (known) {
        return known.agentId === agentId ? summaryOf(known) : 'outdated';
      }
      if (!roster.find(agentId)) return 'not_found';
      if (context && looksLikeSecret(context)) return 'contains_secret';
      if (store.count() >= MOST_CONVERSATIONS) return 'storage_full';
      store.add(given, now());
      changed();
      const added = store.find(id);
      return added ? summaryOf(added) : 'not_found';
    },

    /** Its name, its project, and whether it is put aside. */
    change(
      id: string,
      change: ConversationChange,
    ): ConversationSummary | ConversationRefusal {
      if (change.archived && activeIn(id)) return 'already_answering';
      if (change.context && looksLikeSecret(change.context)) {
        return 'contains_secret';
      }
      const result = store.change(id, change, now());
      if (typeof result === 'string') return result;
      changed();
      return summaryOf(result);
    },

    /** For good, with every message, also while it is being answered. */
    remove(id: string): boolean {
      const own = activeIn(id);
      if (own) giveUp(own);
      if (!store.remove(id)) return false;
      send(id, { type: 'deleted' });
      changed();
      return true;
    },
    /** After they were deleted because of their age. None was in use. */
    tellDeleted(ids: readonly string[]): void {
      for (const id of ids) send(id, { type: 'deleted' });
      changed();
    },
    removeAll(): void {
      for (const own of active.values()) giveUp(own);
      const ids = store.all().map(({ id }) => id);
      store.removeAll();
      for (const id of ids) send(id, { type: 'deleted' });
      changed();
    },

    /**
     * Takes a message, saves it and puts it in the queue. Everything that
     * happens then is published, and `done` resolves at the end. An employee
     * answers one message at a time, so none runs twice. The text is only
     * shown. It never reaches the gateway or a tool. The language is the one
     * of the interface, and only used while the CEO's own is not known. The
     * employee can prefer another one. The same message again asks nothing,
     * and one from a page that has missed something is refused.
     */
    ask(
      id: string,
      { text: question, language, after, files = [] }: NewMessage,
    ): { done: Promise<void> } | ConversationRefusal {
      const conversation = store.find(id);
      const employee = conversation && roster.find(conversation.agentId);
      if (!employee) return 'not_found';
      // Only what the page can see too, so a damaged message blocks nothing.
      const unseen = store.nextTurn(id, after);
      // It was saved, and only the confirmation was lost.
      const isSame =
        unseen?.question === question &&
        JSON.stringify((unseen.files ?? []).map((one) => one.id)) ===
          JSON.stringify(files);
      if (isSame) return { done: Promise.resolve() };
      if (conversation.archivedAt !== null) return 'archived';
      if (active.has(employee.id)) return 'already_answering';
      if (unseen) return 'outdated';
      const problem = reader.problemWith(
        { agentId: employee.id, workId: id, isConversation: true },
        files,
      );
      if (problem) return problem === 'file_revoked' ? 'no_access' : problem;
      const last = store.turns(id, 1)[0];
      // Trying again replaces the attempt that had no answer.
      const replaces =
        last?.question === question && last.answer === '' ? last.id : undefined;
      const { preferredLanguage } = employee;
      const first = preferredLanguage === 'auto' ? language : preferredLanguage;
      const { content, usual } = withReminders(
        question,
        employee,
        last?.usual ?? (first === 'pt-BR' ? 'pt' : 'en'),
      );
      // What was given before is still there to read, if it may be read.
      const before = usedIn(conversation)
        ? store
            .turnsFrom(id, conversation.readFrom)
            .filter((one) => one.answer)
            .flatMap(({ given }) => given)
        : [];
      const recalled = memories?.recall(employee.id, question, before) ?? [];
      const turn: StoredTurn = {
        // Higher than every earlier one, also after the clock was changed.
        id: Math.max(now(), store.lastTurnId() + 1),
        question,
        answer: '',
        state: 'waiting',
        createdAt: now(),
        ...(recalled.length > 0 && { memories: recalled.length }),
        ...(files.length > 0 && { files: files.map((id) => ({ id })) }),
        sent: content,
        usual,
        given: recalled,
      };
      const { readFrom } = conversation;
      store.addTurn(id, turn, {
        readFrom,
        ...(replaces !== undefined && { replaces }),
      });
      const own: Active = {
        conversationId: id,
        turn: shown(turn),
        controller: new AbortController(),
        deleted: false,
      };
      active.set(employee.id, own);
      changed();
      const done = answer(employee.id, own, turn, readFrom);
      working.add(done);
      void done.finally(() => working.delete(done));
      return { done };
    },

    /**
     * What the CEO has written there. The oldest comes first. Undefined if
     * it is not a conversation with this employee.
     */
    questionsIn(id: string, agentId: string): readonly string[] | undefined {
      return store.find(id)?.agentId === agentId
        ? store.turns(id, PAGE).map(({ question }) => question)
        : undefined;
    },

    /** For the search, with the latest first. Opened only when asked for. */
    *texts(): Generator<{
      conversation: ConversationSummary;
      context: string;
      turns: () => Generator<ChatTurn>;
    }> {
      for (const conversation of store.all()) {
        yield {
          conversation: summaryOf(conversation),
          context: conversation.context,
          *turns() {
            let before: number | undefined;
            for (;;) {
              const page = store.turns(conversation.id, PAGE, before);
              yield* page.toReversed();
              before = page[0]?.id;
              if (before === undefined) return;
            }
          },
        };
      }
    },

    stop,
    stopAll,

    /**
     * After a memory or a file was taken away. What only waits is put together when it
     * starts. An answer that is being written ends if it could know too much.
     */
    revalidate(): void {
      for (const [agentId, { used, controller, conversationId }] of active) {
        if (
          used &&
          !(roster.find(agentId) && mayUse(agentId, conversationId, used))
        ) {
          controller.abort(new AiError('access_revoked'));
        }
      }
    },

    /** Only once this is certainly the only backend. */
    start() {
      save(() => {
        if (store.recover(now()) > 0) changed();
      });
    },
    /** Ends every answer. What was written so far is kept. */
    close() {
      closing = true;
      stopAll();
    },
    /** Resolves when nothing is saved any more. */
    async settled() {
      await Promise.all(working);
    },
  };
}

export type Conversations = ReturnType<typeof createConversations>;
