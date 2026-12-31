import { setImmediate } from 'node:timers/promises';
import type {
  FileList,
  SearchHit,
  SearchResult,
  SearchScope,
  Task,
} from '@office/shared';
import type { Conversations } from '../conversations/conversations.ts';
import { createMatcher, type Matcher } from './match.ts';

/** Of each kind, in the small list below the search field. */
const MOST_OF_EACH = 6;
/** On the page of the conversations. */
const MOST_CONVERSATIONS = 50;
/** Messages opened in one go, before others get their turn. */
const AT_ONCE = 100;

interface SearchOptions {
  conversations: Pick<Conversations, 'texts'>;
  tasks: { list: () => readonly Task[] };
  files: { list: () => Pick<FileList, 'files'> };
}

/**
 * Looks through what is stored. Each text is opened for the search and then
 * forgotten: no list of words is kept anywhere, because that would be an
 * unprotected copy.
 */
export function createSearch({ conversations, tasks, files }: SearchOptions) {
  function* inTasks({ matches, excerpt }: Matcher): Generator<SearchHit> {
    for (const { id, title, description, assigneeId } of tasks.list()) {
      if (!matches(title, description)) continue;
      yield {
        kind: 'task',
        id,
        title,
        agentId: assigneeId,
        ...(!matches(title) && { excerpt: excerpt(description) }),
      };
    }
  }

  function* inFiles({ matches }: Matcher): Generator<SearchHit> {
    for (const { id, path } of files.list().files) {
      if (matches(path)) yield { kind: 'file', id, title: path };
    }
  }

  async function* inConversations(
    { matches, excerpt }: Matcher,
    signal: AbortSignal,
  ): AsyncGenerator<SearchHit> {
    let opened = 0;
    for (const { conversation, context, turns } of conversations.texts()) {
      const { id, agentId, title, archivedAt } = conversation;
      const hit = {
        kind: 'conversation',
        id,
        agentId,
        title,
        archived: archivedAt !== null,
      } as const;
      if (matches(title, context)) {
        yield matches(title) ? hit : { ...hit, excerpt: excerpt(context) };
        continue;
      }
      for (const { question, answer } of turns()) {
        if (++opened % AT_ONCE === 0) {
          await setImmediate();
          signal.throwIfAborted();
        }
        if (!matches(question, answer)) continue;
        const text = matches(question)
          ? question
          : matches(answer)
            ? answer
            : `${question} ${answer}`;
        yield { ...hit, excerpt: excerpt(text) };
        break;
      }
    }
  }

  return {
    /** Rejects when the page no longer waits for it. */
    async find(
      query: string,
      scope: SearchScope,
      signal: AbortSignal,
    ): Promise<SearchResult> {
      const matcher = createMatcher(query);
      if (!matcher) return { hits: [], more: false };
      const hits: SearchHit[] = [];
      let more = false;
      const most = scope === 'all' ? MOST_OF_EACH : MOST_CONVERSATIONS;
      const kinds = [
        ...(scope === 'all' ? [inTasks(matcher), inFiles(matcher)] : []),
        inConversations(matcher, signal),
      ];
      for (const found of kinds) {
        let count = 0;
        for await (const hit of found) {
          if (++count > most) {
            more = true;
            break;
          }
          hits.push(hit);
        }
      }
      return { hits, more };
    },
  };
}

export type Search = ReturnType<typeof createSearch>;
