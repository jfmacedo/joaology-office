import {
  SEARCH_LENGTH,
  type SearchResult,
  type SearchScope,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { search } from '../services/search.ts';

/** Milliseconds without typing before the backend is asked. */
const PAUSE = 250;

interface Found {
  /** What this is the answer to. */
  text: string;
  result: SearchResult | 'unreachable';
}

export const canSearch = (text: string) =>
  text.trim().length >= SEARCH_LENGTH.min;

/** What the backend finds for these words. Undefined while it looks. */
export function useSearch(
  text: string,
  scope: SearchScope,
  /** Asks again when it changes. */
  revision?: unknown,
): SearchResult | 'unreachable' | undefined {
  const { csrfToken, refresh } = use(SessionContext);
  const [found, setFound] = useState<Found>();
  const wanted = text.trim();
  useEffect(() => {
    if (!canSearch(wanted)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void search(wanted, scope, csrfToken, controller.signal).then(
        async (result) => {
          if (result === 'aborted' || controller.signal.aborted) return;
          if (result === 'signed_out') await refresh();
          else setFound({ text: wanted, result });
        },
      );
    }, PAUSE);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, scope, revision, csrfToken, refresh]);
  return found?.text === wanted ? found.result : undefined;
}
