import { randomUUID } from 'node:crypto';
import {
  INITIAL_TEAM,
  isMemory,
  isMemoryMode,
  mayUse,
  type Audience,
  type Memory,
  type MemoryChange,
  type MemoryContent,
  type MemoryEvent,
  type MemoryList,
  type MemoryMode,
  type MemoryOrigin,
  type MemorySuggestion,
  type NewMemory,
  type SuggestionRequest,
  type SuggestionResult,
} from '@office/shared';
import type { Roster } from '../agents/roster.ts';
import type { Ai } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import type { Live } from '../live/live.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { memoryPlace } from '../storage/migrations.ts';
import { readMemoryText } from './input.ts';
import { readSuggestions, suggestionMessages } from './prompt.ts';
import { chooseRelevant } from './relevance.ts';

const MOST_MEMORIES = 500;
/** Those that wait for the CEO. The oldest are dropped. */
const MOST_SUGGESTIONS = 50;
/** Three short sentences. */
const SUGGESTION_TOKENS = 200;

type Row = Record<string, unknown>;

export type MemoryRefusal =
  | 'contains_secret'
  | 'invalid_request'
  | 'not_available'
  | 'not_found'
  | 'outdated'
  | 'storage_full';

/** A memory as an employee was given it. */
export type Recalled = Pick<Memory, 'id' | 'version' | 'kind' | 'text'>;

interface MemoriesOptions {
  storage: Storage;
  ai: Pick<Ai, 'generate'>;
  roster: Pick<Roster, 'team' | 'find'>;
  live: Pick<Live, 'publish' | 'add'>;
  /** What the CEO has written there. Undefined if there is no such thing. */
  wordsOf: (
    request: Pick<SuggestionRequest, 'agentId' | 'source'>,
  ) => readonly string[] | undefined;
  /**
   * Whether the CEO may choose the automatic mode. Only a later provider can
   * change that, and the office doesn't pass anything else yet.
   */
  automaticAvailable?: () => boolean;
  now?: () => number;
  onProblem?: ((problem: string) => void) | undefined;
}

const ownerOf = (audience: Audience) =>
  audience.type === 'private' ? audience.agentId : null;

/** For comparing, without the parts that make no difference. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/[^\p{L}\d]+/gu, ' ')
    .trim();

const sameContent = (one: MemoryContent, other: MemoryContent) =>
  one.kind === other.kind &&
  one.text === other.text &&
  JSON.stringify(sorted(one.audience)) ===
    JSON.stringify(sorted(other.audience));

const sorted = (audience: Audience) =>
  audience.type === 'private'
    ? [audience.agentId]
    : audience.type === 'everyone'
      ? 'everyone'
      : [audience.agentIds.toSorted(), audience.departmentIds.toSorted()];

/**
 * What the employees remember. Only the CEO can add, change and delete it. An
 * employee can suggest something, but a suggestion is neither stored nor used
 * before the CEO has confirmed it. The words are encrypted, and who may use
 * them is checked in the database before any of them is opened.
 */
export function createMemories({
  storage: { database, cipher },
  ai,
  roster,
  live,
  wordsOf,
  automaticAvailable = () => false,
  now = Date.now,
  onProblem = () => {},
}: MemoriesOptions) {
  const COLUMNS = `memories.*,
    (SELECT json_group_array(agent_id) FROM memory_grants
     WHERE memory_id = memories.id AND agent_id IS NOT NULL) AS agent_ids,
    (SELECT json_group_array(department_id) FROM memory_grants
     WHERE memory_id = memories.id AND department_id IS NOT NULL)
      AS department_ids`;
  const selectAll = database.prepare(
    `SELECT ${COLUMNS} FROM memories ORDER BY updated_at DESC, rowid DESC`,
  );
  const selectOne = database.prepare(
    `SELECT ${COLUMNS} FROM memories WHERE id = ?`,
  );
  const selectFor = database.prepare(
    `SELECT ${COLUMNS} FROM memories
     WHERE owner_agent_id = :agent
       OR (owner_agent_id IS NULL AND (everyone = 1 OR EXISTS
         (SELECT 1 FROM memory_grants WHERE memory_id = memories.id
          AND (agent_id = :agent OR department_id = :department))))
     ORDER BY updated_at DESC, rowid DESC`,
  );
  const selectCount = database.prepare(
    'SELECT count(*) AS count FROM memories',
  );
  const insert = database.prepare(
    `INSERT INTO memories (id, created_by, owner_agent_id, everyone, kind,
       content, origin, suggested_by, source, task_id, model, simulated,
       edited, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?,
       -- It can have been deleted since the suggestion.
       (SELECT id FROM tasks WHERE id = ?), ?, ?, ?, 1, ?, ?)`,
  );
  const update = database.prepare(
    `UPDATE memories SET owner_agent_id = ?, everyone = ?, kind = ?,
       content = ?, edited = ?, version = version + 1, updated_at = ?
     WHERE id = ?`,
  );
  const erase = database.prepare('DELETE FROM memories WHERE id = ?');
  const revoke = database.prepare(
    'DELETE FROM memory_grants WHERE memory_id = ?',
  );
  const grant = database.prepare(
    `INSERT INTO memory_grants (memory_id, agent_id, department_id)
     VALUES (?, ?, ?)`,
  );
  const selectMode = database.prepare('SELECT mode FROM memory_settings');
  const saveMode = database.prepare(
    `INSERT INTO memory_settings (id, mode, updated_at) VALUES (1, ?, ?)
     ON CONFLICT (id) DO UPDATE SET mode = excluded.mode,
       updated_at = excluded.updated_at`,
  );

  let suggestions: readonly MemorySuggestion[] = [];
  /** By employee, so that each request can be stopped. */
  const running = new Map<string, AbortController>();
  /** Changes at sign-out, so that late answers are not kept. */
  let period = 0;

  function read(row: Row): Memory {
    const id = String(row.id);
    const list = (value: unknown) => JSON.parse(String(value)) as unknown;
    const memory: unknown = {
      id,
      kind: row.kind,
      text: cipher.open(memoryPlace(id), row.content),
      audience:
        row.owner_agent_id !== null
          ? { type: 'private', agentId: row.owner_agent_id }
          : row.everyone === 1
            ? { type: 'everyone' }
            : {
                type: 'selected',
                agentIds: list(row.agent_ids),
                departmentIds: list(row.department_ids),
              },
      ...(row.origin !== 'ceo' && {
        suggested: {
          agentId: row.suggested_by,
          source:
            row.source === 'task'
              ? { type: 'task', taskId: row.task_id }
              : { type: 'conversation' },
          model: row.model,
          simulated: row.simulated === 1,
          edited: row.edited === 1,
          automatic: row.origin === 'automatic',
        },
      }),
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    if (!isMemory(memory)) throw new Error('Stored memory is invalid');
    return memory;
  }

  let reported = false;
  /** One damaged entry must not hide all the others. */
  function readRows(rows: readonly Row[]): Memory[] {
    const memories = rows.flatMap((row) => {
      try {
        return [read(row)];
      } catch {
        return [];
      }
    });
    if (memories.length < rows.length && !reported) {
      reported = true;
      onProblem("Some memories can't be read, and are not shown or used");
    }
    return memories;
  }

  const find = (id: string) => {
    const row = selectOne.get(id);
    return row && read(row);
  };

  /** Everything that this employee may use, as it is now. */
  function usableBy(agentId: string): Memory[] {
    const employee = roster.find(agentId);
    if (!employee) return [];
    const rows = selectFor.all({
      agent: agentId,
      department: employee.departmentId,
    });
    return readRows(rows).filter(({ audience }) => mayUse(audience, employee));
  }

  /** Without what it needs, an employee can still answer. */
  function safely<Result>(work: () => Result, otherwise: Result): Result {
    try {
      return work();
    } catch {
      onProblem('The memories could not be read, so none was used');
      return otherwise;
    }
  }

  /** Whatever was stored, the automatic mode counts only when it exists. */
  function mode(): MemoryMode {
    const stored = selectMode.get()?.mode;
    return isMemoryMode(stored) && automaticAvailable() ? stored : 'manual';
  }

  function exists(audience: Audience): boolean {
    const { employees, departments } = roster.team();
    const isEmployee = (id: string) => employees.some((one) => one.id === id);
    switch (audience.type) {
      case 'private':
        return isEmployee(audience.agentId);
      case 'selected':
        return (
          audience.agentIds.every(isEmployee) &&
          audience.departmentIds.every((id) =>
            departments.some((one) => one.id === id),
          )
        );
      case 'everyone':
        return true;
    }
  }

  function refuse({
    text,
    audience,
  }: MemoryContent): MemoryRefusal | undefined {
    if (looksLikeSecret(text)) return 'contains_secret';
    return exists(audience) ? undefined : 'invalid_request';
  }

  const report = (audience: Audience, event: MemoryEvent) => {
    live.publish({ type: 'memories' });
    live.add({ ownerId: ownerOf(audience), event });
  };

  function setGrants(id: string, audience: Audience): void {
    revoke.run(id);
    if (audience.type !== 'selected') return;
    for (const agentId of audience.agentIds) grant.run(id, agentId, null);
    for (const one of audience.departmentIds) grant.run(id, null, one);
  }

  function store(
    id: string,
    { kind, text, audience }: MemoryContent,
    origin?: MemoryOrigin & { edited: boolean; automatic: boolean },
  ): Memory | MemoryRefusal {
    if (Number(selectCount.get()?.count) >= MOST_MEMORIES) {
      return 'storage_full';
    }
    inTransaction(database, () => {
      const at = now();
      const source = origin?.source;
      insert.run(
        id,
        INITIAL_TEAM.ceo.id,
        ownerOf(audience),
        Number(audience.type === 'everyone'),
        kind,
        cipher.seal(memoryPlace(id), text),
        origin ? (origin.automatic ? 'automatic' : 'suggestion') : 'ceo',
        origin?.agentId ?? null,
        source?.type ?? null,
        source?.type === 'task' ? source.taskId : null,
        origin?.model ?? null,
        origin ? Number(origin.simulated) : null,
        Number(origin?.edited ?? false),
        at,
        at,
      );
      setGrants(id, audience);
    });
    report(audience, 'memory-saved');
    return find(id) ?? 'not_found';
  }

  /** Checks an answer, and keeps what is new for the CEO to decide. */
  function take(
    answer: string,
    words: readonly string[],
    origin: MemoryOrigin,
  ): SuggestionResult {
    const { agentId } = origin;
    const known = new Set(
      [
        ...usableBy(agentId),
        ...suggestions.filter((one) => one.agentId === agentId),
      ].map(({ text }) => plain(text)),
    );
    let withheld = false;
    let count = 0;
    for (const { kind, text: given } of readSuggestions(answer, words)) {
      const text = readMemoryText(given);
      if (!text || known.has(plain(text))) continue;
      if (looksLikeSecret(text)) {
        withheld = true;
        continue;
      }
      known.add(plain(text));
      if (mode() === 'automatic') {
        const saved = store(
          randomUUID(),
          { kind, text, audience: { type: 'private', agentId } },
          { ...origin, edited: false, automatic: true },
        );
        if (typeof saved !== 'string') count++;
        continue;
      }
      const suggestion = {
        ...origin,
        id: randomUUID(),
        kind,
        text,
        createdAt: now(),
      };
      suggestions = [...suggestions, suggestion].slice(-MOST_SUGGESTIONS);
      count++;
    }
    if (count > 0 && mode() === 'manual') {
      report({ type: 'private', agentId }, 'memory-suggested');
    }
    return { count, withheld };
  }

  return {
    list: (): MemoryList => ({
      memories: readRows(selectAll.all()),
      suggestions: suggestions.toReversed(),
      mode: mode(),
      automaticAvailable: automaticAvailable(),
    }),

    /** Something that the CEO has written, or a suggestion with a decision. */
    add({ id, suggestionId, ...content }: NewMemory): Memory | MemoryRefusal {
      const known = find(id);
      // Sent twice. The first one counts.
      if (known) return sameContent(known, content) ? known : 'outdated';
      const problem = refuse(content);
      if (problem) return problem;
      if (suggestionId === undefined) return store(id, content);
      const suggestion = suggestions.find((one) => one.id === suggestionId);
      if (!suggestion) return 'outdated';
      const { agentId, source, model, simulated, text } = suggestion;
      const saved = store(id, content, {
        agentId,
        source,
        model,
        simulated,
        edited: content.text !== text,
        automatic: false,
      });
      if (typeof saved !== 'string') {
        suggestions = suggestions.filter((one) => one !== suggestion);
        live.publish({ type: 'memories' });
      }
      return saved;
    },

    change(
      id: string,
      { version, ...content }: MemoryChange,
    ): Memory | MemoryRefusal {
      const changed = inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (before.version !== version) return 'outdated';
        const problem = refuse(content);
        if (problem) return problem;
        const { kind, text, audience } = content;
        const isEdited =
          before.suggested !== undefined &&
          (before.suggested.edited || before.text !== text);
        update.run(
          ownerOf(audience),
          Number(audience.type === 'everyone'),
          kind,
          cipher.seal(memoryPlace(id), text),
          Number(isEdited),
          now(),
          id,
        );
        setGrants(id, audience);
        return find(id) ?? 'not_found';
      });
      if (typeof changed !== 'string') {
        report(changed.audience, 'memory-changed');
      }
      return changed;
    },

    /** For good. There is no bin. */
    remove(id: string): boolean {
      const row = selectOne.get(id);
      if (!row) return false;
      erase.run(id);
      const owner = row.owner_agent_id;
      live.publish({ type: 'memories' });
      live.add({
        ownerId: typeof owner === 'string' ? owner : null,
        event: 'memory-deleted',
      });
      return true;
    },

    chooseMode(chosen: MemoryMode): MemoryRefusal | undefined {
      if (chosen === 'automatic' && !automaticAvailable()) {
        return 'not_available';
      }
      saveMode.run(chosen, now());
      live.publish({ type: 'memories' });
      return undefined;
    },

    /**
     * What the employee is given with a message: the few that fit it, and
     * only those that this employee may use now. Never rejects a message.
     */
    recall: (
      agentId: string,
      message: string,
      given: readonly Pick<Recalled, 'id' | 'version'>[] = [],
    ): readonly Recalled[] =>
      safely(() => {
        const isGiven = ({ id, version }: Memory) =>
          given.some((one) => one.id === id && one.version === version);
        const usable = usableBy(agentId).filter((one) => !isGiven(one));
        return chooseRelevant(usable, message).map(
          ({ id, version, kind, text }) => ({ id, version, kind, text }),
        );
      }, []),

    /**
     * For work that others will read. Only what every one of them may use, so
     * that nothing private comes out in a text. The private memories of the
     * others are not even opened.
     */
    recallShared: (
      agentIds: readonly string[],
      message: string,
    ): readonly Recalled[] =>
      safely(() => {
        const readers = [...new Set(agentIds)].map((id) => roster.find(id));
        const [first] = readers;
        if (!first) return [];
        const alone = readers.length === 1;
        const rows = selectFor
          .all({ agent: first.id, department: first.departmentId })
          .filter((row) => alone || row.owner_agent_id === null);
        const usable = readRows(rows).filter(({ audience }) =>
          readers.every((one) => one && mayUse(audience, one)),
        );
        return chooseRelevant(usable, message).map(
          ({ id, version, kind, text }) => ({ id, version, kind, text }),
        );
      }, []),

    /**
     * Whether this employee may use all of these now, in any version. One that
     * was deleted counts as no, because nobody can say who might know it.
     */
    mayUseAll: (agentId: string, ids: readonly string[]): boolean =>
      safely(() => {
        const employee = roster.find(agentId);
        return ids.every((id) => {
          const memory = find(id);
          return memory && employee && mayUse(memory.audience, employee);
        });
      }, false),

    /**
     * What was given before, without what was changed, deleted or taken away
     * since then.
     */
    stillValid: (
      agentId: string,
      given: readonly Pick<Recalled, 'id' | 'version'>[],
    ): readonly Recalled[] => {
      if (given.length === 0) return [];
      return safely(() => {
        const usable = usableBy(agentId);
        return given.flatMap(({ id, version }) => {
          const one = usable.find((memory) => memory.id === id);
          return one?.version === version
            ? [{ id, version, kind: one.kind, text: one.text }]
            : [];
        });
      }, []);
    },

    /**
     * Asks an employee what is worth remembering. Only when the CEO wants it,
     * because it takes the AI some time. It waits in the same queue as
     * everything else.
     */
    async suggest({
      agentId,
      source,
      language,
    }: SuggestionRequest): Promise<SuggestionResult | 'not_found'> {
      const employee = roster.find(agentId);
      const words = wordsOf({ agentId, source });
      if (!employee || !words?.some((one) => one.trim())) return 'not_found';
      const nothing = { count: 0, withheld: false };
      if (running.has(agentId)) return { ...nothing, problem: 'busy' };
      // A secret must not be sent to a model once more.
      const safe = words.filter((one) => !looksLikeSecret(one));
      const withheld = safe.length < words.length;
      if (safe.length === 0) return { ...nothing, withheld };
      const own = period;
      const controller = new AbortController();
      running.set(agentId, controller);
      try {
        const { text, model, simulated } = await ai.generate({
          agentId,
          activity: 'memory',
          messages: suggestionMessages(
            employee,
            safe,
            language === 'pt-BR' ? 'pt' : 'en',
          ),
          maxTokens: SUGGESTION_TOKENS,
          signal: controller.signal,
          onStart: () => {
            // The source or the employee can be gone by now.
            if (!roster.find(agentId) || !wordsOf({ agentId, source })) {
              controller.abort();
            }
            return undefined;
          },
        });
        if (own !== period) return { ...nothing, problem: 'cancelled' };
        const result = take(text, safe, {
          agentId,
          source: source.type === 'task' ? source : { type: 'conversation' },
          model,
          simulated,
        });
        return { ...result, withheld: withheld || result.withheld };
      } catch (error) {
        const problem = error instanceof AiError ? error.problem : 'failed';
        return { ...nothing, problem };
      } finally {
        running.delete(agentId);
      }
    },

    stop(agentId: string) {
      running.get(agentId)?.abort();
    },
    stopAll() {
      for (const controller of running.values()) controller.abort();
    },

    refuseSuggestion(id: string): boolean {
      const suggestion = suggestions.find((one) => one.id === id);
      if (!suggestion) return false;
      suggestions = suggestions.filter((one) => one !== suggestion);
      const { agentId } = suggestion;
      report({ type: 'private', agentId }, 'memory-refused');
      return true;
    },

    /** For signing out, like the conversations they come from. */
    forgetSuggestions() {
      period++;
      for (const controller of running.values()) controller.abort();
      suggestions = [];
      live.publish({ type: 'memories' });
    },
  };
}

export type Memories = ReturnType<typeof createMemories>;
