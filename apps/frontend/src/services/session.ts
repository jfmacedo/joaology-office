import {
  CSRF_HEADER,
  isApiError,
  isSessionState,
  LOGIN_PATH,
  LOGOUT_PATH,
  PASSWORD_PATH,
  SESSION_PATH,
  SETUP_PATH,
  type ApiError,
  type SessionState,
} from '@office/shared';

/** The backend didn't answer, or not in a way that makes sense. */
export interface Unreachable {
  error: 'unreachable';
}

export type SessionAnswer = SessionState | ApiError | Unreachable;

async function ask(path: string, init?: RequestInit): Promise<SessionAnswer> {
  try {
    const response = await fetch(path, { cache: 'no-store', ...init });
    const body: unknown = await response.json();
    if (response.ok && isSessionState(body)) return body;
    if (!response.ok && isApiError(body)) return body;
  } catch {
    // Reported below.
  }
  return { error: 'unreachable' };
}

const post = (path: string, body: object, headers = {}) =>
  ask(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

export const loadSession = () => ask(SESSION_PATH);

export const signIn = (password: string) => post(LOGIN_PATH, { password });

export const setUp = (setupCode: string, password: string) =>
  post(SETUP_PATH, { setupCode, password });

/** The answer holds the new session, because all earlier ones have ended. */
export const changePassword = (
  password: string,
  newPassword: string,
  csrfToken: string,
) =>
  post(PASSWORD_PATH, { password, newPassword }, { [CSRF_HEADER]: csrfToken });

export const signOut = (csrfToken: string) =>
  post(LOGOUT_PATH, {}, { [CSRF_HEADER]: csrfToken });
