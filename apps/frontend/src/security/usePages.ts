import { use, useEffect, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import type { SecurityFailure } from '../services/security.ts';

/**
 * A long list, one page at a time. New entries appear only on the first page,
 * so that nothing moves while the CEO reads an older one. `load` must stay the
 * same function while the question is the same.
 */
export function usePages<
  Cursor extends string | number,
  Page extends { next: Cursor | null },
>(
  load: (cursor?: Cursor) => Promise<Page | SecurityFailure>,
  revision: number,
) {
  const { refresh } = use(SessionContext);
  /** Where each page after the first one begins. */
  const [cursors, setCursors] = useState<readonly Cursor[]>([]);
  const [page, setPage] = useState<Page>();
  const [failure, setFailure] = useState<SecurityFailure>();
  const cursor = cursors.at(-1);
  const changed = cursor === undefined ? revision : 0;

  useEffect(() => {
    let isWanted = true;
    void load(cursor).then((answer) => {
      if (!isWanted) return;
      if (typeof answer === 'string') {
        setFailure(answer);
        // A session that has ended closes the office.
        if (answer === 'signed_out') void refresh();
      } else {
        setPage(answer);
        setFailure(undefined);
      }
    });
    return () => {
      isWanted = false;
    };
  }, [load, cursor, changed, refresh]);

  const next = page?.next ?? null;
  return {
    page,
    failure,
    isFirst: cursor === undefined,
    hasOlder: next !== null,
    older: () => {
      if (next !== null) setCursors([...cursors, next]);
    },
    newer: () => {
      setCursors(cursors.slice(0, -1));
    },
    newest: () => {
      setCursors([]);
    },
  };
}
