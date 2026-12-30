import { use, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import type { ControlFailure } from '../services/supervision.ts';

/** Sends one of the CEO's decisions, and remembers why it did not work. */
export function useSupervision() {
  const { csrfToken, refresh } = use(SessionContext);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ControlFailure>();
  return {
    busy,
    failure,
    forget: () => {
      setFailure(undefined);
    },
    /** Returns whether it worked. */
    send: async (
      request: (csrfToken: string) => Promise<ControlFailure | undefined>,
    ): Promise<boolean> => {
      setBusy(true);
      setFailure(undefined);
      const failed = await request(csrfToken);
      setBusy(false);
      setFailure(failed);
      // A session that has ended closes the office.
      if (failed === 'signed_out') await refresh();
      return failed === undefined;
    },
  };
}
