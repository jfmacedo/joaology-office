import {
  isAiProblem,
  type ChatEvent,
  type ChatLanguage,
  type ChatTurn,
  type Conversation,
  type Employee,
  type PreferredLanguage,
} from '@office/shared';
import {
  instructionsFor,
  withReminders,
  type OwnLanguage,
} from '../agents/instructions.ts';
import type { Ai } from '../ai/ai.ts';
import { AiError, type AiMessage } from '../ai/provider.ts';
import type { Live } from '../live/live.ts';
import type { Memories, Recalled } from '../memories/memories.ts';
import { withMemories } from '../memories/prompt.ts';

/** A plan or report of a page. Over a minute of writing on the target Mac. */
const ANSWER_TOKENS = 768;
/** Characters the model gets, with the new message. Leaves room to answer. */
const LONGEST_HISTORY = 6_000;
/**
 * What is kept when that is too much. Much less, because the model must read
 * everything again whenever the start changes, and otherwise only the end.
 */
const KEPT_HISTORY = 2_000;
const MOST_TURNS = 100;

/** What the model got for one question. */
interface Sent {
  content: string;
  usual: OwnLanguage;
  memories: readonly Recalled[];
}

interface Kept {
  turns: ChatTurn[];
  readFrom: number;
  /**
   * By turn. It must stay the same later, or the model has to read everything
   * again. Only a memory that was changed or taken away disappears.
   */
  sent: Map<number, Sent>;
  /** English or Portuguese, as the CEO last wrote to this employee. */
  usual?: OwnLanguage;
  /** Stops the request that is waiting or being answered. */
  running?: AbortController;
}

/**
 * The CEO's conversations, one for each employee. They are kept in memory
 * only, until the CEO signs out or the backend stops. Nothing is logged.
 */
export function createConversations(
  ai: Pick<Ai, 'generate' | 'status'>,
  live: Pick<Live, 'publish' | 'record'>,
  memories?: Pick<Memories, 'recall' | 'stillValid'>,
) {
  const conversations = new Map<string, Kept>();
  // Higher than before a restart, so that pages don't mix up messages.
  let nextId = Date.now();

  function open(agentId: string): Kept {
    const found = conversations.get(agentId);
    if (found) return found;
    const added: Kept = { turns: [], readFrom: 0, sent: new Map() };
    conversations.set(agentId, added);
    return added;
  }

  /** A question as the model gets it now. */
  function textOf(
    agentId: string,
    { sent }: Kept,
    { id, question }: ChatTurn,
  ): string {
    const known = sent.get(id);
    if (!known) return question;
    const valid = memories?.stillValid(agentId, known.memories) ?? [];
    return withMemories(known.content, valid, known.usual);
  }

  /** Earlier messages for the model. Moves `readFrom` when they get long. */
  function history(
    agentId: string,
    conversation: Kept,
    turn: ChatTurn,
  ): AiMessage[] {
    let read = conversation.turns.filter(
      (one) => one.id >= conversation.readFrom && one.answer && one !== turn,
    );
    const texts = new Map(
      [...read, turn].map((one) => [
        one.id,
        textOf(agentId, conversation, one),
      ]),
    );
    const sent = ({ id, question }: ChatTurn) => texts.get(id) ?? question;
    const total = (turns: readonly ChatTurn[]) =>
      turns.reduce((sum, one) => sum + sent(one).length + one.answer.length, 0);
    if (total(read) + sent(turn).length > LONGEST_HISTORY) {
      while (total(read) > KEPT_HISTORY) read = read.slice(1);
      conversation.readFrom = read[0]?.id ?? turn.id;
    }
    return read.flatMap((one) => [
      { role: 'user', content: sent(one) },
      { role: 'assistant', content: one.answer },
    ]);
  }

  const send = (agentId: string, event: ChatEvent) => {
    live.publish({ type: 'chat', agentId, event });
  };

  const stop = (agentId: string) => {
    conversations.get(agentId)?.running?.abort();
  };
  const clear = (agentId: string) => {
    stop(agentId);
    if (conversations.delete(agentId)) send(agentId, { type: 'cleared' });
  };

  /** Asks the model. Never rejects: a problem becomes the state of the turn. */
  async function answer(
    { id: agentId }: Employee,
    conversation: Kept,
    turn: ChatTurn,
    messages: readonly AiMessage[],
    signal: AbortSignal,
  ): Promise<void> {
    /** A deleted conversation says nothing more. */
    const report = (event: ChatEvent) => {
      if (conversations.get(agentId) === conversation) send(agentId, event);
    };
    const change = (state: ChatTurn['state']) => {
      turn.state = state;
      const { readFrom } = conversation;
      report({ type: 'turn', turn: { ...turn }, readFrom });
    };
    change('waiting');
    try {
      const { complete } = await ai.generate({
        agentId,
        messages,
        maxTokens: ANSWER_TOKENS,
        signal,
        onQueued: () => {
          live.record(agentId, 'request-queued');
        },
        onStart: () => {
          live.record(agentId, 'request-started');
          change('reading');
        },
        onText: (text) => {
          const at = turn.answer.length;
          turn.answer += text;
          turn.state = 'writing';
          report({ type: 'text', turnId: turn.id, at, text });
        },
      });
      turn.state = complete ? 'complete' : 'cut_off';
      if (!turn.answer.trim()) turn.state = 'failed';
    } catch (error) {
      turn.state = error instanceof AiError ? error.problem : 'failed';
    }
    delete conversation.running;
    change(turn.state);
    if (turn.state === 'complete' || turn.state === 'cut_off') {
      live.record(agentId, 'request-answered');
    } else if (turn.state === 'cancelled' || turn.state === 'paused') {
      live.record(agentId, 'request-cancelled');
    } else if (isAiProblem(turn.state)) {
      live.record(agentId, 'request-failed', turn.state);
    }
  }

  return {
    async view({ id }: Employee): Promise<Conversation> {
      const status = await ai.status(id);
      const { turns = [], readFrom = 0 } = conversations.get(id) ?? {};
      return { turns, readFrom, ai: status };
    },

    /**
     * Takes a message and puts it in the queue. Everything that happens then
     * is published, and `done` resolves at the end. Returns undefined if the
     * employee still has an unfinished request, so none runs twice. The text
     * is only shown. It never reaches the gateway or a tool. The language is
     * the one of the interface, and only used while the CEO's own is not
     * known. The employee can prefer another one.
     */
    ask(
      employee: Employee & { preferredLanguage?: PreferredLanguage },
      question: string,
      language: ChatLanguage,
    ): { done: Promise<void> } | undefined {
      const conversation = open(employee.id);
      if (conversation.running) return undefined;
      const { turns } = conversation;
      const last = turns.at(-1);
      // Trying again replaces the attempt that had no answer.
      if (last?.question === question && last.answer === '') {
        turns.pop();
        conversation.sent.delete(last.id);
      }
      const turn: ChatTurn = {
        id: nextId++,
        question,
        answer: '',
        state: 'waiting',
      };
      turns.push(turn);
      const forgotten = turns.length > MOST_TURNS ? turns.shift() : undefined;
      if (forgotten) conversation.sent.delete(forgotten.id);
      const { preferredLanguage = 'auto' } = employee;
      const first = preferredLanguage === 'auto' ? language : preferredLanguage;
      const { content, usual } = withReminders(
        question,
        employee,
        conversation.usual ?? (first === 'pt-BR' ? 'pt' : 'en'),
      );
      conversation.usual = usual;
      // What was given before is still there to read.
      const given = turns
        .filter((one) => one.id >= conversation.readFrom && one.answer)
        .flatMap(({ id }) => conversation.sent.get(id)?.memories ?? []);
      const recalled = memories?.recall(employee.id, question, given) ?? [];
      conversation.sent.set(turn.id, { content, usual, memories: recalled });
      if (recalled.length > 0) turn.memories = recalled.length;
      const messages: AiMessage[] = [
        { role: 'system', content: instructionsFor(employee) },
        ...history(employee.id, conversation, turn),
        { role: 'user', content: textOf(employee.id, conversation, turn) },
      ];
      const controller = new AbortController();
      conversation.running = controller;
      const { signal } = controller;
      return { done: answer(employee, conversation, turn, messages, signal) };
    },

    /** What the CEO has written to this employee. The oldest comes first. */
    questionsTo: (agentId: string): readonly string[] =>
      conversations.get(agentId)?.turns.map(({ question }) => question) ?? [],

    stop,
    stopAll: () => {
      for (const agentId of conversations.keys()) stop(agentId);
    },
    /** Forgets everything said with this employee. */
    clear,
    clearAll() {
      for (const agentId of [...conversations.keys()]) clear(agentId);
    },
  };
}

export type Conversations = ReturnType<typeof createConversations>;
