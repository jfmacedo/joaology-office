import {
  INITIAL_TEAM,
  isConversationSummary,
  isTurn,
  type ChatTurn,
  type ConversationChange,
  type ConversationSummary,
  type NewConversation,
  type UsedFile,
} from '@office/shared';
import type { Origin } from '../ai/provider.ts';
import type { OwnLanguage } from '../agents/instructions.ts';
import type { Recalled } from '../memories/memories.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import {
  conversationPlace,
  partPlace,
  type MessageRole,
} from '../storage/migrations.ts';

type Row = Record<string, unknown>;

/** A memory that was given with a message. Its words are not kept here. */
export type GivenMemory = Pick<Recalled, 'id' | 'version'>;

/**
 * A turn with the words of its messages, and what only the model gets. It can
 * hold several messages. The words of each side are then put together.
 */
export interface StoredTurn extends ChatTurn {
  /** The message with the reminders of that day. */
  sent: string;
  usual: OwnLanguage;
  given: readonly GivenMemory[];
}

/** A file that was read for a message. */
export type GivenFile = UsedFile & { id: string; version: number };

export interface StoredConversation extends ConversationSummary {
  context: string;
  readFrom: number;
  /**
   * Nothing from before this turn has reached the employee since then, not
   * even through a later answer.
   */
  cleanFrom: number;
}

/** What is known when an answer ends, however it ends. */
export interface Outcome {
  answer: string;
  state: ChatTurn['state'];
  provider?: string;
  model?: string;
  simulated?: boolean;
}

/** Everything around the words is readable, so that it can be sorted. */
const RUNNING = 'running';
const TITLE_LENGTH = 60;
/** Between several messages of one side. */
const BETWEEN = '\n\n';

/** The beginning of the first message, cut between two words. */
export function titleFrom(question: string): string {
  const line = question.replaceAll(/[\s\p{Cc}]+/gu, ' ').trim();
  if (line.length <= TITLE_LENGTH) return line;
  const start = line.slice(0, TITLE_LENGTH);
  const end = start.lastIndexOf(' ');
  // Half of a character that needs two places must not stay.
  return `${start.slice(0, end > 20 ? end : undefined).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

/**
 * The conversations in the database. A turn is the record of one piece of
 * work, and its messages are rows of their own. Titles, contexts and all
 * messages are encrypted, each for its own place. Who, when and how many stays
 * readable.
 */
export function createConversationStore(
  { database, cipher }: Storage,
  { onProblem }: { onProblem: (problem: string) => void },
) {
  const COLUMNS = `conversations.*, (SELECT count(*) FROM conversation_turns
    WHERE conversation_id = conversations.id) AS messages`;
  const selectAll = database.prepare(
    `SELECT ${COLUMNS} FROM conversations ORDER BY updated_at DESC, rowid DESC`,
  );
  const selectOne = database.prepare(
    `SELECT ${COLUMNS} FROM conversations WHERE id = ?`,
  );
  const selectCount = database.prepare(
    'SELECT count(*) AS count FROM conversations',
  );
  const insert = database.prepare(
    `INSERT INTO conversations (id, created_by, agent_id, title, context,
       read_from, archived_at, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, NULL, 1, ?, ?)`,
  );
  const update = database.prepare(
    `UPDATE conversations SET title = ?, context = ?, archived_at = ?,
       version = version + 1 WHERE id = ?`,
  );
  const erase = database.prepare('DELETE FROM conversations WHERE id = ?');
  const eraseAll = database.prepare('DELETE FROM conversations');
  const setTitle = database.prepare(
    'UPDATE conversations SET title = ? WHERE id = ? AND title IS NULL',
  );
  const touch = database.prepare(
    'UPDATE conversations SET read_from = ?, updated_at = ? WHERE id = ?',
  );

  const setReading = database.prepare(
    'UPDATE conversations SET read_from = ?, clean_from = ? WHERE id = ?',
  );

  /** Turns with memories, whose answer the employee could have read later. */
  const ANSWERED = `conversation_turns AS turns
    WHERE conversation_id = ? AND turns.id >= ? AND memories > 0
      AND EXISTS (SELECT 1 FROM messages
        WHERE turn_id = turns.id AND role = 'assistant')`;
  const selectUsed = database.prepare(
    `SELECT DISTINCT memory_id FROM turn_memories
     WHERE turn_id IN (SELECT turns.id FROM ${ANSWERED})`,
  );
  // A deleted memory is gone from there, but it was counted.
  const selectLost = database.prepare(
    `SELECT 1 FROM ${ANSWERED} AND memories >
       (SELECT count(*) FROM turn_memories WHERE turn_id = turns.id)
     LIMIT 1`,
  );
  /** Files that were read for the answers since a turn. */
  const selectFilesSince = database.prepare(
    `SELECT DISTINCT file_id FROM message_parts
       JOIN messages ON messages.id = message_id
     WHERE messages.conversation_id = ? AND turn_id >= ?
       AND file_version IS NOT NULL
       AND EXISTS (SELECT 1 FROM messages AS replies
         WHERE replies.turn_id = messages.turn_id AND role = 'assistant')`,
  );
  const insertFile = database.prepare(
    `INSERT INTO message_parts (message_id, position, kind, file_id)
     SELECT id, ?, 'document', ? FROM messages
     WHERE turn_id = ? AND role = 'user'`,
  );
  const markRead = database.prepare(
    `UPDATE message_parts SET file_version = ?, shortened = ?
     WHERE file_id = ? AND message_id IN
       (SELECT id FROM messages WHERE turn_id = ? AND role = 'user')`,
  );
  const takeBack = database.prepare(
    `DELETE FROM turn_memories WHERE turn_id = ?
       AND memory_id NOT IN (SELECT value FROM json_each(?))`,
  );
  const setCount = database.prepare(
    'UPDATE conversation_turns SET memories = ? WHERE id = ?',
  );
  const selectTurns = database.prepare(
    `SELECT * FROM (SELECT * FROM conversation_turns
       WHERE conversation_id = ? AND id < ? ORDER BY id DESC LIMIT ?)
     ORDER BY id`,
  );
  const selectBefore = database.prepare(
    `SELECT 1 FROM conversation_turns WHERE conversation_id = ? AND id < ?
     LIMIT 1`,
  );
  const selectRead = database.prepare(
    `SELECT * FROM conversation_turns WHERE conversation_id = ? AND id >= ?
     ORDER BY id`,
  );
  const selectGiven = database.prepare(
    'SELECT memory_id, version FROM turn_memories WHERE turn_id = ?',
  );
  const selectLastId = database.prepare(
    'SELECT max(id) AS id FROM conversation_turns',
  );
  const insertTurn = database.prepare(
    `INSERT INTO conversation_turns (id, conversation_id, agent_id, usual,
       state, memories, created_at)
     SELECT ?, id, agent_id, ?, '${RUNNING}', ?, ? FROM conversations
     WHERE id = ?`,
  );
  const selectParts = database.prepare(
    `SELECT id, role, message_parts.position, kind, content, for_model,
       file_id, file_version, shortened
     FROM messages JOIN message_parts ON message_id = id
     WHERE turn_id = ? ORDER BY messages.position, message_parts.position`,
  );
  const selectReply = database.prepare(
    `SELECT id FROM messages WHERE turn_id = ? AND role = 'assistant'
     ORDER BY position DESC LIMIT 1`,
  );
  const insertMessage = database.prepare(
    `INSERT INTO messages (id, conversation_id, turn_id, position, role,
       agent_id, created_at)
     SELECT (SELECT coalesce(max(id), 0) + 1 FROM messages), conversation_id,
       id, (SELECT count(*) FROM messages WHERE turn_id = turns.id), ?1,
       CASE WHEN ?1 <> 'user' THEN agent_id END, ?2
     FROM conversation_turns AS turns WHERE id = ?3
     RETURNING id`,
  );
  const insertText = database.prepare(
    `INSERT INTO message_parts (message_id, position, kind, content, for_model)
     VALUES (?, 0, 'text', ?, ?)`,
  );
  const insertGiven = database.prepare(
    'INSERT INTO turn_memories (turn_id, memory_id, version) VALUES (?, ?, ?)',
  );
  const saveText = database.prepare(
    `UPDATE message_parts SET content = ? WHERE message_id = ? AND position = 0`,
  );
  const endTurn = database.prepare(
    `UPDATE conversation_turns SET state = ?,
       provider = coalesce(?, provider), model = coalesce(?, model),
       simulated = coalesce(?, simulated), ended_at = ? WHERE id = ?`,
  );
  const chooseOrigin = database.prepare(
    `UPDATE conversation_turns SET provider = ?, model = ?, simulated = ?
     WHERE id = ?`,
  );
  const eraseTurn = database.prepare(
    'DELETE FROM conversation_turns WHERE id = ?',
  );
  // Nobody knows when it really ended, so it is the time of the restart.
  const interrupt = database.prepare(
    `UPDATE conversation_turns SET state = 'interrupted', ended_at = ?
     WHERE state = '${RUNNING}'`,
  );

  const sealed = (id: string, column: 'title' | 'context', text: string) =>
    text ? cipher.seal(conversationPlace(id, column), text) : null;

  const opened = (id: string, column: 'title' | 'context', value: unknown) =>
    value === null ? '' : cipher.open(conversationPlace(id, column), value);

  function read(row: Row): StoredConversation {
    const id = String(row.id);
    const context = opened(id, 'context', row.context);
    const conversation: unknown = {
      id,
      agentId: row.agent_id,
      title: opened(id, 'title', row.title),
      context,
      hasContext: context !== '',
      archivedAt: row.archived_at,
      messages: row.messages,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      version: row.version,
      readFrom: row.read_from,
      cleanFrom: row.clean_from,
    };
    if (!isConversationSummary(conversation)) {
      throw new Error('Stored conversation is invalid');
    }
    return conversation as StoredConversation;
  }

  function readTurn(row: Row): StoredTurn {
    const id = Number(row.id);
    const conversationId = String(row.conversation_id);
    const question: string[] = [];
    const sent: string[] = [];
    const answer: string[] = [];
    const files: UsedFile[] = [];
    for (const part of selectParts.all(id)) {
      if (part.kind === 'document') {
        files.push({
          id: part.file_id === null ? null : String(part.file_id),
          ...(part.file_version !== null && {
            version: Number(part.file_version),
          }),
          ...(part.shortened === 1 && { shortened: true }),
        });
      }
      // Nothing writes the other kinds yet.
      if (part.kind !== 'text') continue;
      const role = part.role as MessageRole;
      const message = { conversationId, turnId: id, id: Number(part.id), role };
      const open = (column: 'content' | 'for_model') =>
        cipher.open(
          partPlace(message, Number(part.position), 'text', column),
          part[column],
        );
      if (role === 'assistant') answer.push(open('content'));
      if (role !== 'user') continue;
      const words = open('content');
      question.push(words);
      sent.push(part.for_model === null ? words : open('for_model'));
    }
    if (question.length === 0) throw new Error('A stored message is missing');
    const turn: unknown = {
      id,
      question: question.join(BETWEEN),
      answer: answer.join(BETWEEN),
      // While it runs, the exact state is only known in memory.
      state: row.state === RUNNING ? 'waiting' : row.state,
      createdAt: row.created_at,
      ...(Number(row.memories) > 0 && { memories: row.memories }),
      ...(files.length > 0 && { files }),
      ...(row.model !== null && { model: row.model }),
      ...(row.simulated !== null && { simulated: row.simulated === 1 }),
    };
    if (!isTurn(turn)) throw new Error('Stored message is invalid');
    return {
      ...turn,
      sent: sent.join(BETWEEN),
      usual: row.usual === 'pt' ? 'pt' : 'en',
      given: selectGiven.all(id).map(({ memory_id, version }) => ({
        id: String(memory_id),
        version: Number(version),
      })),
    };
  }

  function addMessage(
    conversationId: string,
    turnId: number,
    role: MessageRole,
    words: { content: string; forModel?: string },
    now: number,
  ): void {
    const id = Number(insertMessage.get(role, now, turnId)?.id);
    const seal = (column: 'content' | 'for_model', text: string) =>
      cipher.seal(
        partPlace({ conversationId, turnId, id, role }, 0, 'text', column),
        text,
      );
    insertText.run(
      id,
      seal('content', words.content),
      words.forModel === undefined ? null : seal('for_model', words.forModel),
    );
  }

  /** The answer gets its row with its first words. */
  function writeAnswer(
    conversationId: string,
    turnId: number,
    content: string,
    now: number,
  ): void {
    if (!content) return;
    const known = selectReply.get(turnId);
    if (!known) {
      addMessage(conversationId, turnId, 'assistant', { content }, now);
      return;
    }
    const id = Number(known.id);
    const message = { conversationId, turnId, id, role: 'assistant' } as const;
    saveText.run(
      cipher.seal(partPlace(message, 0, 'text', 'content'), content),
      id,
    );
  }

  let reported = false;
  /** One damaged entry must not hide all the others. */
  function readRows<One>(rows: readonly Row[], open: (row: Row) => One): One[] {
    const all = rows.flatMap((row) => {
      try {
        return [open(row)];
      } catch {
        return [];
      }
    });
    if (all.length < rows.length && !reported) {
      reported = true;
      onProblem(
        "Some conversations or messages can't be read and are left out",
      );
    }
    return all;
  }

  const find = (id: string): StoredConversation | undefined => {
    const row = selectOne.get(id);
    return row && read(row);
  };

  return {
    find,
    count: () => Number(selectCount.get()?.count),
    /** The latest message comes first. */
    all: (): StoredConversation[] => readRows(selectAll.all(), read),

    /** The latest messages before this one, with the oldest first. */
    turns: (id: string, most: number, before = Number.MAX_SAFE_INTEGER) =>
      readRows(selectTurns.all(id, before, most), readTurn),
    hasBefore: (id: string, turnId: number) =>
      selectBefore.get(id, turnId) !== undefined,
    /** Those that the employee still reads. */
    turnsFrom: (id: string, readFrom: number) =>
      readRows(selectRead.all(id, readFrom), readTurn),
    /** The first message after this one that can be read. */
    nextTurn(id: string, after: number): StoredTurn | undefined {
      for (const row of selectRead.iterate(id, after + 1)) {
        const [turn] = readRows([row], readTurn);
        if (turn) return turn;
      }
      return undefined;
    },
    /**
     * Memories behind the answers since this turn. `lost` means that there
     * were more, which are deleted now.
     */
    usedSince: (id: string, turnId: number) => ({
      ids: selectUsed.all(id, turnId).map(({ memory_id }) => String(memory_id)),
      lost: selectLost.get(id, turnId) !== undefined,
    }),

    /** Null stands for one that is deleted now. */
    filesSince: (id: string, turnId: number) =>
      selectFilesSince
        .all(id, turnId)
        .map(({ file_id }) => (file_id === null ? null : String(file_id))),

    /** What the model is really given, decided when it is asked. */
    settle: (
      conversationId: string,
      turnId: number,
      {
        given,
        files,
        readFrom,
        cleanFrom,
      }: {
        given: readonly GivenMemory[];
        files: readonly GivenFile[];
      } & Pick<StoredConversation, 'readFrom' | 'cleanFrom'>,
      origin?: Origin,
    ): void =>
      inTransaction(database, () => {
        setReading.run(readFrom, cleanFrom, conversationId);
        takeBack.run(turnId, JSON.stringify(given.map(({ id }) => id)));
        setCount.run(given.length, turnId);
        for (const { id, version, shortened } of files) {
          markRead.run(version, Number(shortened === true), id, turnId);
        }
        if (!origin) return;
        const { provider, model, simulated } = origin;
        chooseOrigin.run(provider, model, Number(simulated), turnId);
      }),
    lastTurnId: () => Number(selectLastId.get()?.id ?? 0),

    add(
      { id, agentId, title = '', context = '' }: NewConversation,
      now: number,
    ): void {
      insert.run(
        id,
        INITIAL_TEAM.ceo.id,
        agentId,
        sealed(id, 'title', title),
        sealed(id, 'context', context),
        now,
        now,
      );
    },

    /** All or nothing, and only if the CEO has seen the latest version. */
    change: (
      id: string,
      { version, title, context, archived }: ConversationChange,
      now: number,
    ): StoredConversation | 'not_found' | 'outdated' =>
      inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (before.version !== version) return 'outdated';
        update.run(
          sealed(id, 'title', title ?? before.title),
          sealed(id, 'context', context ?? before.context),
          archived === undefined
            ? before.archivedAt
            : archived
              ? (before.archivedAt ?? now)
              : null,
          id,
        );
        return find(id) ?? 'not_found';
      }),

    /** With every message. There is no bin. */
    remove: (id: string) => Number(erase.run(id).changes) > 0,
    removeAll: () => Number(eraseAll.run().changes),

    /** Saves the question before anything is asked. */
    addTurn(
      conversationId: string,
      turn: StoredTurn,
      { readFrom, replaces }: { readFrom: number; replaces?: number },
    ): void {
      inTransaction(database, () => {
        const { id, question, sent, usual, given, files, createdAt } = turn;
        if (replaces !== undefined) eraseTurn.run(replaces);
        insertTurn.run(id, usual, given.length, createdAt, conversationId);
        const words = { content: question, forModel: sent };
        addMessage(conversationId, id, 'user', words, createdAt);
        // The words are at 0.
        for (const [index, file] of (files ?? []).entries()) {
          insertFile.run(index + 1, file.id, id);
        }
        for (const memory of given) {
          insertGiven.run(id, memory.id, memory.version);
        }
        setTitle.run(
          sealed(conversationId, 'title', titleFrom(question)),
          conversationId,
        );
        touch.run(readFrom, createdAt, conversationId);
      });
    },

    /** What is written so far, in case the office stops. */
    saveAnswer: (
      conversationId: string,
      id: number,
      answer: string,
      now: number,
    ): void =>
      inTransaction(database, () => {
        writeAnswer(conversationId, id, answer, now);
      }),

    end: (
      conversationId: string,
      id: number,
      { answer, state, provider, model, simulated }: Outcome,
      now: number,
    ): void =>
      inTransaction(database, () => {
        writeAnswer(conversationId, id, answer, now);
        endTurn.run(
          state,
          provider ?? null,
          model ?? null,
          simulated === undefined ? null : Number(simulated),
          now,
          id,
        );
      }),

    /** Marks what the last run of the office has left unfinished. */
    recover: (now: number) => Number(interrupt.run(now).changes),
  };
}
