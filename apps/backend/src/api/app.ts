import { createHash, timingSafeEqual } from 'node:crypto';
import {
  AI_STATUS_PATH,
  CSRF_HEADER,
  HEALTH_PATH,
  LOGIN_PATH,
  LOGOUT_PATH,
  SESSION_PATH,
  SETUP_PATH,
  type ApiError,
  type ApiErrorCode,
  type HealthResponse,
  type SessionState,
} from '@office/shared';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from 'express';
import type { Ai } from '../ai/ai.ts';
import type { Auth, Session, SignInResult } from '../auth/auth.ts';
import {
  hasLocalHost,
  hasTrustedOrigin,
  SESSION_COOKIE,
  sessionToken,
} from '../security/requests.ts';

const STATUS: Record<ApiErrorCode, number> = {
  already_set_up: 409,
  csrf_failed: 403,
  forbidden_origin: 403,
  internal_error: 500,
  invalid_password: 401,
  invalid_request: 400,
  invalid_setup_code: 401,
  not_authenticated: 401,
  not_found: 404,
  setup_required: 409,
  too_many_attempts: 429,
  weak_password: 400,
};

const COOKIE = { httpOnly: true, sameSite: 'strict', path: '/api' } as const;
const READING = ['GET', 'HEAD'];
/** Long enough for any password, and too short to slow the server down. */
const LONGEST_TEXT = 1_000;

function fail(response: Response, { error, retryAfter }: ApiError) {
  if (retryAfter !== undefined) response.set('Retry-After', `${retryAfter}`);
  const body: ApiError = {
    error,
    ...(retryAfter !== undefined && { retryAfter }),
  };
  response.status(STATUS[error]).json(body);
}

/** The named texts of a JSON body, or undefined if it holds anything else. */
function readTexts<Name extends string>(
  { body }: Request,
  names: readonly Name[],
): Record<Name, string> | undefined {
  const given = body as unknown;
  if (typeof given !== 'object' || given === null) return undefined;
  const entries = Object.entries(given);
  const valid =
    entries.length === names.length &&
    entries.every(
      ([name, value]) =>
        names.some((expected) => expected === name) &&
        typeof value === 'string' &&
        value.length <= LONGEST_TEXT,
    );
  return valid ? (given as Record<Name, string>) : undefined;
}

const digest = (text: string) => createHash('sha256').update(text).digest();

function hasCsrfToken(request: Request, { csrfToken }: Session): boolean {
  const given = request.get(CSRF_HEADER);
  return (
    given !== undefined && timingSafeEqual(digest(given), digest(csrfToken))
  );
}

/** Never logs the request: it can contain a password. */
const handleError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number(error.status)
      : 500;
  if (status >= 400 && status < 500) {
    fail(response, { error: 'invalid_request' });
    return;
  }
  console.error(
    `API error: ${error instanceof Error ? error.name : 'unknown'}`,
  );
  fail(response, { error: 'internal_error' });
};

export interface AppOptions {
  auth: Auth;
  ai: Pick<Ai, 'status'>;
  /** Pages that may use the API. */
  trustedOrigins: readonly string[];
}

/** Creates the API without starting it. */
export function createApp({ auth, ai, trustedOrigins }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use((request, response, next) => {
    response.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    const changes = !READING.includes(request.method);
    if (
      !hasLocalHost(request.headers) ||
      !hasTrustedOrigin(request.headers, trustedOrigins, changes)
    ) {
      fail(response, { error: 'forbidden_origin' });
      return;
    }
    next();
  });

  app.get(HEALTH_PATH, (_request, response) => {
    const body: HealthResponse = { status: 'ok' };
    response.json(body);
  });

  app.get(SESSION_PATH, (request, response) => {
    const body: SessionState = auth.state(sessionToken(request.headers));
    response.json(body);
  });

  app.use(express.json({ limit: '10kb' }));

  const answerSignIn = (
    request: Request,
    response: Response,
    result: SignInResult,
  ) => {
    if (!result.ok) {
      fail(response, result);
      return;
    }
    // This browser gets a new session, so its old one must not stay open.
    const before = auth.findSession(sessionToken(request.headers));
    if (before) auth.signOut(before);
    const { csrfToken, expiresAt } = result.session;
    response.cookie(SESSION_COOKIE, result.token, {
      ...COOKIE,
      expires: new Date(expiresAt),
    });
    const body: SessionState = { status: 'signed_in', csrfToken, expiresAt };
    response.json(body);
  };

  app.post(SETUP_PATH, async (request, response) => {
    const texts = readTexts(request, ['setupCode', 'password']);
    if (!texts) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const result = await auth.setUp(texts.setupCode, texts.password);
    answerSignIn(request, response, result);
  });

  app.post(LOGIN_PATH, async (request, response) => {
    const texts = readTexts(request, ['password']);
    if (!texts) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    answerSignIn(request, response, await auth.signIn(texts.password));
  });

  // Everything below needs a session, and so does every unknown address.
  app.use((request, response, next) => {
    const session = auth.findSession(sessionToken(request.headers));
    if (!session) {
      fail(response, { error: 'not_authenticated' });
      return;
    }
    if (!READING.includes(request.method) && !hasCsrfToken(request, session)) {
      fail(response, { error: 'csrf_failed' });
      return;
    }
    response.locals.session = session;
    next();
  });

  app.post(LOGOUT_PATH, (_request, response) => {
    auth.signOut(response.locals.session as Session);
    response.clearCookie(SESSION_COOKIE, COOKIE);
    const body: SessionState = { status: 'signed_out' };
    response.json(body);
  });

  app.get(AI_STATUS_PATH, async (_request, response) => {
    response.json(await ai.status());
  });

  app.use((_request, response) => {
    fail(response, { error: 'not_found' });
  });

  app.use(handleError);

  return app;
}
