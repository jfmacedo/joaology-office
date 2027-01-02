import type { SessionState } from '@office/shared';
import { createContext, useCallback, useEffect, useState } from 'react';
import {
  changePassword,
  loadSession,
  setUp,
  signIn,
  signOut,
  type SessionAnswer,
} from '../services/session.ts';

const RETRY_INTERVAL = 3_000;
/** Timers can't wait longer than this. */
const LONGEST_TIMER = 2 ** 31 - 1;

export type SessionView =
  SessionState | { status: 'checking' } | { status: 'unreachable' };

export type SignInError = Extract<SessionAnswer, { error: string }>;

/** The session of the CEO, as the backend reports it. */
export function useSession() {
  const [session, setSession] = useState<SessionView>({ status: 'checking' });

  const refresh = useCallback(
    () =>
      loadSession().then((answer) => {
        setSession((before) => {
          if ('status' in answer) return answer;
          // Losing the backend doesn't close an office that is already open.
          // The backend checks the session again for every request.
          return before.status === 'signed_in'
            ? before
            : { status: 'unreachable' };
        });
      }),
    [],
  );

  useEffect(() => {
    const check = () => void refresh();
    check();
    // It may have ended meanwhile, or in another tab.
    window.addEventListener('focus', check);
    return () => {
      window.removeEventListener('focus', check);
    };
  }, [refresh]);

  useEffect(() => {
    if (session.status === 'unreachable') {
      const timer = setInterval(() => void refresh(), RETRY_INTERVAL);
      return () => {
        clearInterval(timer);
      };
    }
    if (session.status !== 'signed_in') return;
    const end = () => {
      if (Date.now() >= session.expiresAt) setSession({ status: 'signed_out' });
      else void refresh();
    };
    const left = Math.max(session.expiresAt - Date.now(), 0);
    const timer = setTimeout(end, Math.min(left, LONGEST_TIMER));
    return () => {
      clearTimeout(timer);
    };
  }, [session, refresh]);

  /** Takes over a new state, or returns what went wrong. */
  const apply = async (
    request: Promise<SessionAnswer>,
  ): Promise<SignInError | undefined> => {
    const answer = await request;
    if ('error' in answer) {
      // The page was out of date, for example after a reset.
      if (
        answer.error === 'setup_required' ||
        answer.error === 'already_set_up' ||
        // Another tab has a newer session.
        answer.error === 'csrf_failed' ||
        answer.error === 'not_authenticated'
      ) {
        await refresh();
      }
      return answer;
    }
    setSession(answer);
    return undefined;
  };

  return {
    session,
    refresh,
    signIn: (password: string) => apply(signIn(password)),
    setUp: (code: string, password: string) => apply(setUp(code, password)),
    changePassword: (present: string, password: string) =>
      session.status === 'signed_in'
        ? apply(changePassword(present, password, session.csrfToken))
        : Promise.resolve<SignInError>({ error: 'not_authenticated' }),
    signOut: () =>
      session.status === 'signed_in'
        ? apply(signOut(session.csrfToken))
        : Promise.resolve(undefined),
  };
}

interface OpenSession {
  /** Must be sent with every change. */
  csrfToken: string;
  /** Asks again whether the session is still valid. */
  refresh: () => Promise<void>;
  /** Signs out everywhere else. Returns why it was refused. */
  changePassword: (
    present: string,
    password: string,
  ) => Promise<SignInError | undefined>;
  /** Returns an error if the backend didn't answer. */
  signOut: () => Promise<SignInError | undefined>;
}

/** The session of the signed-in CEO, for everything inside the office. */
export const SessionContext = createContext<OpenSession>({
  csrfToken: '',
  refresh: () => Promise.resolve(),
  changePassword: () => Promise.resolve({ error: 'not_authenticated' }),
  signOut: () => Promise.resolve(undefined),
});
