import { createHash, timingSafeEqual } from 'node:crypto';
import {
  AGENTS_PATH,
  AI_SETTINGS_PATH,
  AI_STATUS_PATH,
  BACKUPS_PATH,
  CHAT_PATH,
  CSRF_HEADER,
  FIGURES_PATH,
  FILES_PATH,
  HEALTH_PATH,
  INTERFACE_SETTINGS_PATH,
  LOGIN_PATH,
  LOGOUT_PATH,
  MEETINGS_PATH,
  MEMORIES_PATH,
  PASSWORD_PATH,
  PAUSE_EVERYWHERE_PATH,
  PRIVACY_PATH,
  QUEUE_CANCEL_PATH,
  SEARCH_PATH,
  SECURITY_PATH,
  SESSION_PATH,
  SETUP_PATH,
  TASKS_PATH,
  type ApiError,
  type HealthResponse,
  type SessionState,
} from '@office/shared';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from 'express';
import type { Roster } from '../agents/roster.ts';
import type { Ai } from '../ai/ai.ts';
import type { ModelSettingsControl } from '../ai/modelSettings.ts';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import type { Auth, Session, SignInResult } from '../auth/auth.ts';
import type { Backups } from '../backups/backups.ts';
import type { Conversations } from '../conversations/conversations.ts';
import type { FigureCounter } from '../figures/figures.ts';
import type { Files } from '../files/files.ts';
import type { Meetings } from '../meetings/meetings.ts';
import type { Memories } from '../memories/memories.ts';
import type { Deletion } from '../privacy/deletion.ts';
import type { Privacy } from '../privacy/privacy.ts';
import type { Retention } from '../privacy/retention.ts';
import type { UpgradeCopies } from '../privacy/upgradeCopies.ts';
import type { Search } from '../search/search.ts';
import type { SecurityCenter } from '../securityCenter/securityCenter.ts';
import type { Storage } from '../storage/database.ts';
import type { Tasks } from '../tasks/tasks.ts';
import {
  hasLocalHost,
  hasTrustedOrigin,
  SESSION_COOKIE,
  sessionToken,
} from '../security/requests.ts';
import { createAgentRoutes } from './agents.ts';
import { createAiSettingsRoutes } from './aiSettings.ts';
import { createBackupRoutes } from './backups.ts';
import { createChatRoutes } from './conversations.ts';
import { createFigureRoutes } from './figures.ts';
import { createFileRoutes } from './files.ts';
import { fail, readTexts } from './http.ts';
import { createInterfaceSettingsRoutes } from './interfaceSettings.ts';
import { createMeetingRoutes } from './meetings.ts';
import { createMemoryRoutes } from './memories.ts';
import { createPrivacyRoutes } from './privacy.ts';
import { createSearchRoutes } from './search.ts';
import { createSecurityRoutes } from './security.ts';
import { createSupervisionRoutes, type Supervision } from './supervision.ts';
import { createTaskRoutes } from './tasks.ts';

const COOKIE = { httpOnly: true, sameSite: 'strict', path: '/api' } as const;
const READING = ['GET', 'HEAD'];
const GUESSES: readonly string[] = [
  'invalid_password',
  'invalid_setup_code',
  'too_many_attempts',
] satisfies ApiError['error'][];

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

export interface AppOptions extends Supervision {
  auth: Auth;
  audit?: Recorder;
  ai: Pick<Ai, 'status'>;
  models: ModelSettingsControl;
  conversations: Conversations;
  roster: Roster;
  tasks: Tasks;
  files: Files;
  memories: Memories;
  meetings: Meetings;
  search: Search;
  security: SecurityCenter;
  privacy: Privacy;
  deletion: Deletion;
  /** Missing where there is no folder for them. */
  backups?: Backups | undefined;
  /** Missing without backups too. */
  cleanup?: { retention: Retention; copies: UpgradeCopies } | undefined;
  storage: Storage;
  figures: Pick<FigureCounter, 'since'>;
  /** Pages that may use the API. */
  trustedOrigins: readonly string[];
}

/** Creates the API without starting it. */
export function createApp({
  auth,
  audit = NO_AUDIT,
  ai,
  models,
  conversations,
  roster,
  tasks,
  files,
  memories,
  meetings,
  search,
  security,
  privacy,
  deletion,
  backups,
  cleanup,
  storage,
  figures,
  control,
  approvals,
  trustedOrigins,
}: AppOptions): Express {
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
      audit.record({ type: 'request-refused', reason: 'forbidden_origin' });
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

  app.use(express.json({ limit: '20kb' }));

  /**
   * Only guesses, and never what was typed. Always after the answer, so that
   * nobody waits for the audit log to sign in or out.
   */
  const recordWrong = (
    type: 'sign-in-refused' | 'password-refused',
    { error: reason }: ApiError,
  ) => {
    if (GUESSES.includes(reason)) audit.record({ type, reason });
  };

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
    if (result.ok) audit.record({ type: 'password-set' });
    else recordWrong('sign-in-refused', result);
  });

  app.post(LOGIN_PATH, async (request, response) => {
    const texts = readTexts(request, ['password']);
    if (!texts) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const result = await auth.signIn(texts.password);
    answerSignIn(request, response, result);
    if (result.ok) audit.record({ type: 'signed-in' });
    else recordWrong('sign-in-refused', result);
  });

  // Everything below needs a session, and so does every unknown address.
  app.use((request, response, next) => {
    const session = auth.findSession(sessionToken(request.headers));
    if (!session) {
      audit.record({ type: 'request-refused', reason: 'not_authenticated' });
      fail(response, { error: 'not_authenticated' });
      return;
    }
    if (!READING.includes(request.method) && !hasCsrfToken(request, session)) {
      audit.record({ type: 'request-refused', reason: 'csrf_failed' });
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
    audit.record({ type: 'signed-out' });
  });

  // Without the password, because it only makes everything safer.
  app.post(PAUSE_EVERYWHERE_PATH, (_request, response) => {
    control.pause({ signOut: true });
    response.clearCookie(SESSION_COOKIE, COOKIE);
    const body: SessionState = { status: 'signed_out' };
    response.json(body);
  });

  app.post(PASSWORD_PATH, async (request, response) => {
    const texts = readTexts(request, ['password', 'newPassword']);
    if (!texts) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const result = await auth.changePassword(
      response.locals.session as Session,
      texts.password,
      texts.newPassword,
    );
    // After the answer, so that this page has its new session before its old
    // connection closes. Until then the old one gets nothing more.
    if (result.ok) response.once('close', result.announce);
    answerSignIn(request, response, result);
    if (result.ok) audit.record({ type: 'password-changed' });
    else recordWrong('password-refused', result);
  });

  app.get(AI_STATUS_PATH, async (_request, response) => {
    response.json(await ai.status());
  });
  // For an employee with whom there is no conversation yet.
  app.get(`${AI_STATUS_PATH}/:agentId`, async (request, response) => {
    const agent = roster.find(request.params.agentId);
    if (!agent) fail(response, { error: 'not_found' });
    else response.json(await ai.status(agent.id));
  });

  app.post(QUEUE_CANCEL_PATH, (_request, response) => {
    conversations.stopAll();
    memories.stopAll();
    meetings.stopAll();
    tasks.cancelAll();
    response.status(204).end();
  });

  const confirmation = {
    async confirm(password: string) {
      const refused = await auth.confirm(password);
      if (refused) recordWrong('password-refused', refused);
      return refused;
    },
    isOpen: auth.isOpen,
  };

  app.use(createSupervisionRoutes({ control, approvals }));
  app.use(AGENTS_PATH, createAgentRoutes(roster));
  app.use(AI_SETTINGS_PATH, createAiSettingsRoutes(models));
  app.use(TASKS_PATH, createTaskRoutes(tasks, models.canUse));
  app.use(MEETINGS_PATH, createMeetingRoutes(meetings));
  app.use(FILES_PATH, createFileRoutes(files));
  app.use(MEMORIES_PATH, createMemoryRoutes(memories));
  if (backups) app.use(BACKUPS_PATH, createBackupRoutes(backups, confirmation));
  app.use(INTERFACE_SETTINGS_PATH, createInterfaceSettingsRoutes(storage));
  app.use(FIGURES_PATH, createFigureRoutes(figures));
  app.use(
    CHAT_PATH,
    createChatRoutes(conversations, () => control.state().paused),
  );
  app.use(SEARCH_PATH, createSearchRoutes(search));
  app.use(SECURITY_PATH, createSecurityRoutes(security));
  app.use(
    PRIVACY_PATH,
    createPrivacyRoutes(privacy, deletion, confirmation, cleanup),
  );

  app.use((_request, response) => {
    fail(response, { error: 'not_found' });
  });

  app.use(handleError);

  return app;
}
