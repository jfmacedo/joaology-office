import {
  isAnswering,
  type ChatEvent,
  type ChatLanguage,
  type ChatTurn,
  type Conversation,
  type Employee,
} from '@office/shared';
import {
  instructionsFor,
  withReminders,
  type OwnLanguage,
} from '../agents/instructions.ts';
import type { Ai } from '../ai/ai.ts';
import { AiError, type AiMessage } from '../ai/provider.ts';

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

interface Kept {
  turns: ChatTurn[];
  readFrom: number;
  /**
   * What the model got for each question, by turn. It must stay the same
   * later, or the model has to read everything again.
   */
  sent: Map<number, string>;
  /** English or Portuguese, as the CEO last wrote to this employee. */
  usual?: OwnLanguage;
  /** Stops the answer that is being written. */
  running?: AbortController;
}

/**
 * The CEO's conversations, one for each employee. They are kept in memory
 * only, until the CEO signs out or the backend stops. Nothing is logged.
 */
export function createConversations(ai: Pick<Ai, 'generate' | 'status'>) {
  const conversations = new Map<string, Kept>();
  let nextId = 1;

  function open(agentId: string): Kept {
    const found = conversations.get(agentId);
    if (found) return found;
    const added: Kept = { turns: [], readFrom: 0, sent: new Map() };
    conversations.set(agentId, added);
    return added;
  }

  /** Earlier messages for the model. Moves `readFrom` when they get long. */
  function history(conversation: Kept, turn: ChatTurn): AiMessage[] {
    let read = conversation.turns.filter(
      (one) => one.id >= conversation.readFrom && one.answer && one !== turn,
    );
    const sent = ({ id, question }: ChatTurn) =>
      conversation.sent.get(id) ?? question;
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

  const stop = (agentId: string) => {
    conversations.get(agentId)?.running?.abort();
  };
  const clear = (agentId: string) => {
    stop(agentId);
    conversations.delete(agentId);
  };

  return {
    async view({ id }: Employee): Promise<Conversation> {
      const status = await ai.status(id);
      const { turns = [], readFrom = 0 } = conversations.get(id) ?? {};
      return { turns, readFrom, ai: status };
    },

    /**
     * Asks the model and reports everything that happens. Never rejects: a
     * problem becomes the state of the turn. The text is only shown. It
     * never reaches the gateway or a tool. The language is the one of the
     * interface, and only used while the CEO's own is not known.
     */
    async ask(
      employee: Employee,
      question: string,
      language: ChatLanguage,
      onEvent: (event: ChatEvent) => void,
    ): Promise<void> {
      const conversation = open(employee.id);
      const { turns } = conversation;
      const last = turns.at(-1);
      // Trying again replaces the attempt that had no answer.
      if (
        last?.question === question &&
        last.answer === '' &&
        !isAnswering(last)
      ) {
        turns.pop();
        conversation.sent.delete(last.id);
      }
      const turn: ChatTurn = {
        id: nextId++,
        question,
        answer: '',
        state: 'reading',
      };
      turns.push(turn);
      const forgotten = turns.length > MOST_TURNS ? turns.shift() : undefined;
      if (forgotten) conversation.sent.delete(forgotten.id);
      const { content, usual } = withReminders(
        question,
        employee,
        conversation.usual ?? (language === 'pt-BR' ? 'pt' : 'en'),
      );
      conversation.usual = usual;
      conversation.sent.set(turn.id, content);
      const messages: AiMessage[] = [
        { role: 'system', content: instructionsFor(employee) },
        ...history(conversation, turn),
        { role: 'user', content },
      ];
      onEvent({
        type: 'start',
        turn: { ...turn },
        readFrom: conversation.readFrom,
      });

      const controller = new AbortController();
      // Another answer that is already running keeps its own.
      conversation.running ??= controller;
      try {
        const { complete } = await ai.generate({
          agentId: employee.id,
          messages,
          maxTokens: ANSWER_TOKENS,
          signal: controller.signal,
          onText: (text) => {
            turn.answer += text;
            turn.state = 'writing';
            onEvent({ type: 'text', text });
          },
        });
        turn.state = complete ? 'complete' : 'cut_off';
        if (!turn.answer.trim()) turn.state = 'failed';
      } catch (error) {
        turn.state = error instanceof AiError ? error.problem : 'failed';
      }
      if (conversation.running === controller) delete conversation.running;
      onEvent({ type: 'end', turn: { ...turn } });
    },

    stop,
    /** Forgets everything said with this employee. */
    clear,
    clearAll() {
      for (const agentId of [...conversations.keys()]) clear(agentId);
    },
  };
}

export type Conversations = ReturnType<typeof createConversations>;
