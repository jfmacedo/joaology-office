import { use, useEffect, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import type { EmployeeFailure } from '../services/employees.ts';

/**
 * Loads something when a form opens. What is edited is based on exactly this,
 * so a later change from elsewhere is noticed when it is saved.
 */
export function useLoaded<Loaded extends object>(
  load: () => Promise<Loaded | EmployeeFailure>,
) {
  const { refresh } = use(SessionContext);
  const [loaded, setLoaded] = useState<Loaded>();
  const [failure, setFailure] = useState<EmployeeFailure>();
  const [round, setRound] = useState(0);
  useEffect(() => {
    let left = false;
    void load().then((answer) => {
      if (left) return;
      if (typeof answer === 'string') {
        setFailure(answer);
        if (answer === 'signed_out') void refresh();
        return;
      }
      setFailure(undefined);
      setLoaded(answer);
    });
    return () => {
      left = true;
    };
    // Only when asked for. Otherwise it would replace what is being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);
  return {
    loaded,
    failure,
    again: () => {
      setRound((before) => before + 1);
    },
  };
}

/**
 * Sends one change at a time, and keeps why it was refused. It belongs above the
 * fields, which are new after every change.
 */
export function useSaving() {
  const { csrfToken, refresh } = use(SessionContext);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<EmployeeFailure>();
  const [saved, setSaved] = useState(false);
  return {
    busy,
    failure,
    saved,
    /** After another edit, so that nothing old is shown. */
    touch: () => {
      setSaved(false);
      setFailure(undefined);
    },
    save: async (
      send: (csrfToken: string) => Promise<object | EmployeeFailure>,
      onSaved: () => void,
    ): Promise<void> => {
      if (busy) return;
      setBusy(true);
      setSaved(false);
      setFailure(undefined);
      const answer = await send(csrfToken);
      setBusy(false);
      if (typeof answer === 'string') {
        setFailure(answer);
        if (answer === 'signed_out') await refresh();
        return;
      }
      setSaved(true);
      onSaved();
    },
  };
}

export type Saving = ReturnType<typeof useSaving>;
