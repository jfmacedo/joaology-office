import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  INITIAL_TEAM,
  passwordProblem,
  type ApiError,
  type SessionState,
} from '@office/shared';
import { inTransaction } from '../storage/database.ts';
import { createAttempts } from './attempts.ts';
import { hashPassword, verifyPassword } from './password.ts';

/** After this the CEO signs in again. */
export const SESSION_LENGTH = 12 * 60 * 60_000;

/** Without letters and digits that look alike. */
const CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 12;

export interface Session {
  id: string;
  /** For the X-CSRF-Token header. Useless without the cookie. */
  csrfToken: string;
  expiresAt: number;
}

export type SignInResult =
  { ok: true; token: string; session: Session } | ({ ok: false } & ApiError);

export type PasswordChange =
  | (Extract<SignInResult, { ok: true }> & {
      /** Tells everything that belongs to the ended sessions. */
      announce: () => void;
    })
  | Extract<SignInResult, { ok: false }>;

export interface AuthOptions {
  database: DatabaseSync;
  /**
   * Shows the owner the one-time code for choosing a password. It proves that
   * the person at the browser can also see the terminal.
   */
  onSetupCode: (code: string) => void;
  now?: () => number;
}

export type Auth = ReturnType<typeof createAuth>;

const digest = (text: string) => createHash('sha256').update(text).digest();

function createSetupCode(): string {
  const letters = Array.from(
    { length: CODE_LENGTH },
    () => CODE_LETTERS[randomInt(CODE_LETTERS.length)],
  ).join('');
  return letters.replaceAll(/(.{4})(?=.)/g, '$1-');
}

/** Letter case, spaces and dashes don't matter. */
const plainCode = (code: string) => code.replaceAll(/[\s-]/g, '').toUpperCase();

export function storedPasswordHash(database: DatabaseSync): string | undefined {
  const row = database
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(INITIAL_TEAM.ceo.id);
  return row && String(row.password_hash);
}

/**
 * For a forgotten password. Every sign-in ends with it, and everything else
 * stays: nothing is encrypted with the password. Returns whether there was one.
 */
export const removePassword = (database: DatabaseSync): boolean =>
  inTransaction(database, () => {
    database.exec('DELETE FROM sessions');
    const { changes } = database
      .prepare('DELETE FROM users WHERE id = ?')
      .run(INITIAL_TEAM.ceo.id);
    return Number(changes) > 0;
  });

export function createAuth({
  database,
  onSetupCode,
  now = Date.now,
}: AuthOptions) {
  const loginAttempts = createAttempts(now);
  const setupAttempts = createAttempts(now);
  const endListeners = new Set<() => void>();
  /** All sessions have ended, and that is not saved yet. None counts. */
  let isEnding = false;
  let setupCode: string | undefined;

  const passwordHash = () => storedPasswordHash(database);

  /** Also makes the setup code, once, when there is no password. */
  const needsSetup = (): boolean => {
    if (passwordHash() !== undefined) {
      setupCode = undefined;
      return false;
    }
    if (setupCode === undefined) {
      setupCode = createSetupCode();
      onSetupCode(setupCode);
    }
    return true;
  };

  const sessionOf = (token: string, id: string, expiresAt: number) => ({
    id,
    csrfToken: createHmac('sha256', token).update('csrf').digest('base64url'),
    expiresAt,
  });

  /**
   * Saves that every session has ended, if that is still to be done. Returns
   * how many, or undefined if it can't be saved.
   */
  const finishSignOut = (): number | undefined => {
    if (!isEnding) return 0;
    try {
      const { changes } = database
        .prepare(
          `UPDATE sessions SET revoked_at = ?
           WHERE revoked_at IS NULL AND expires_at > ?`,
        )
        .run(now(), now());
      isEnding = false;
      return Number(changes);
    } catch {
      return undefined;
    }
  };

  /** Only a hash of the token is stored, so the database opens no session. */
  const startSession = (): Extract<SignInResult, { ok: true }> => {
    // Otherwise the new one would end together with the old ones.
    if (finishSignOut() === undefined) {
      throw new Error('The end of the sessions could not be saved');
    }
    const token = randomBytes(32).toString('base64url');
    const id = randomUUID();
    const expiresAt = now() + SESSION_LENGTH;
    database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    database
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        INITIAL_TEAM.ceo.id,
        digest(token).toString('hex'),
        now(),
        expiresAt,
      );
    return { ok: true, token, session: sessionOf(token, id, expiresAt) };
  };

  const findSession = (token: string | undefined): Session | undefined => {
    if (!token || isEnding) return undefined;
    const row = database
      .prepare(
        `SELECT id, expires_at FROM sessions
         WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?`,
      )
      .get(digest(token).toString('hex'), now());
    return row && sessionOf(token, String(row.id), Number(row.expires_at));
  };

  /** Undefined if it is the password. Wrong attempts slow down the next. */
  const confirm = async (password: string): Promise<ApiError | undefined> => {
    const stored = passwordHash();
    if (stored === undefined) return { error: 'setup_required' };
    const retryAfter = loginAttempts.start();
    if (retryAfter > 0) return { error: 'too_many_attempts', retryAfter };
    if (!(await verifyPassword(password, stored))) {
      return { error: 'invalid_password' };
    }
    // It may have been reset while this one was checked.
    if (passwordHash() !== stored) return { error: 'invalid_password' };
    loginAttempts.succeeded();
    return undefined;
  };

  return {
    needsSetup,
    findSession,
    /** Whether this session can still be used. */
    isOpen: (sessionId: string): boolean =>
      !isEnding &&
      database
        .prepare(
          'SELECT 1 FROM sessions WHERE id = ? AND revoked_at IS NULL AND expires_at > ?',
        )
        .get(sessionId, now()) !== undefined,
    /** For a step that needs more than an open session. */
    confirm,

    state(token: string | undefined): SessionState {
      const session = findSession(token);
      if (session) {
        const { csrfToken, expiresAt } = session;
        return { status: 'signed_in', csrfToken, expiresAt };
      }
      return { status: needsSetup() ? 'setup_required' : 'signed_out' };
    },

    async setUp(code: string, password: string): Promise<SignInResult> {
      if (!needsSetup() || setupCode === undefined) {
        return { ok: false, error: 'already_set_up' };
      }
      const retryAfter = setupAttempts.start();
      if (retryAfter > 0) {
        return { ok: false, error: 'too_many_attempts', retryAfter };
      }
      const correct = timingSafeEqual(
        digest(plainCode(code)),
        digest(plainCode(setupCode)),
      );
      if (!correct) return { ok: false, error: 'invalid_setup_code' };
      // The code was right, so this was no guess.
      setupAttempts.succeeded();
      if (passwordProblem(password)) {
        return { ok: false, error: 'weak_password' };
      }
      const hash = await hashPassword(password);
      return inTransaction(database, () => {
        const { id, displayName } = INITIAL_TEAM.ceo;
        const { changes } = database
          .prepare(
            `INSERT INTO users (id, display_name, password_hash, created_at)
             VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`,
          )
          .run(id, displayName, hash, now());
        // Another setup was faster.
        if (Number(changes) === 0) {
          return { ok: false, error: 'already_set_up' } as const;
        }
        setupCode = undefined;
        // Wrong attempts were about the password from before.
        loginAttempts.succeeded();
        return startSession();
      });
    },

    /**
     * Replaces the password, ends every session and starts a new one for the
     * browser that asked. The present password is needed too, with the same
     * limit of attempts as the sign-in.
     */
    async changePassword(
      { id }: Session,
      present: string,
      password: string,
    ): Promise<PasswordChange> {
      // First, so that a mistake here doesn't count as an attempt.
      if (passwordProblem(password)) {
        return { ok: false, error: 'weak_password' };
      }
      const refused = await confirm(present);
      if (refused) return { ok: false, ...refused };
      if (present.normalize('NFKC') === password.normalize('NFKC')) {
        return { ok: false, error: 'password_unchanged' };
      }
      const before = passwordHash();
      const hash = await hashPassword(password);
      return inTransaction(database, () => {
        const open = database
          .prepare(
            'SELECT id FROM sessions WHERE revoked_at IS NULL AND expires_at > ?',
          )
          .all(now())
          .map((row) => String(row.id));
        // Signed out, or reset, while this was checked.
        if (before === undefined || !open.includes(id)) {
          return { ok: false, error: 'not_authenticated' } as const;
        }
        const { changes } = database
          .prepare(
            'UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?',
          )
          .run(hash, INITIAL_TEAM.ceo.id, before);
        if (Number(changes) === 0) {
          return { ok: false, error: 'outdated' } as const;
        }
        database
          .prepare(
            'UPDATE sessions SET revoked_at = ? WHERE revoked_at IS NULL',
          )
          .run(now());
        return {
          ...startSession(),
          announce: () => {
            for (const listener of endListeners) listener();
          },
        };
      });
    },

    async signIn(password: string): Promise<SignInResult> {
      const refused = await confirm(password);
      return refused ? { ok: false, ...refused } : startSession();
    },

    signOut({ id }: Session) {
      database
        .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
        .run(now(), id);
      for (const listener of endListeners) listener();
    },

    /**
     * Ends every session at once, also if that can't be saved yet. Returns how
     * many, or undefined until it is saved.
     */
    signOutEverywhere(): number | undefined {
      isEnding = true;
      const ended = finishSignOut();
      for (const listener of endListeners) {
        try {
          listener();
        } catch {
          console.error('Something could not follow the end of the sessions');
        }
      }
      return ended;
    },
    finishSignOut,

    /** Tells when the CEO signs out of a session. */
    onSignOut(listener: () => void) {
      endListeners.add(listener);
    },
  };
}
