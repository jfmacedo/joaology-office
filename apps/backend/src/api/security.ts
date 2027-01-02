import {
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  isAlertReview,
  SECURITY_APPROVALS_PATH,
  SECURITY_LOG_PATH,
  SECURITY_PATH,
  SECURITY_REVIEW_PATH,
} from '@office/shared';
import { Router, type Request } from 'express';
import type {
  LogFilter,
  SecurityCenter,
} from '../securityCenter/securityCenter.ts';
import { fail } from './http.ts';

const AGENT = /^[\w-]{1,64}$/;
const WHOLE = /^\d{1,16}$/;

const below = (path: string) => path.slice(SECURITY_PATH.length);

/** Every value once and as a text, or undefined if there is anything else. */
function readQuery<Name extends string>(
  { query }: Request,
  names: readonly Name[],
): Partial<Record<Name, string>> | undefined {
  const valid = Object.entries(query).every(
    ([name, value]) =>
      names.some((one) => one === name) && typeof value === 'string',
  );
  return valid ? (query as Partial<Record<Name, string>>) : undefined;
}

function readFilter(
  request: Request,
): { filter: LogFilter; before?: number } | undefined {
  const given = readQuery(request, [
    'agentId',
    'category',
    'outcome',
    'from',
    'to',
    'before',
  ]);
  if (!given) return undefined;
  const { agentId } = given;
  const category = AUDIT_CATEGORIES.find((one) => one === given.category);
  const outcome = AUDIT_OUTCOMES.find((one) => one === given.outcome);
  const numbers = [given.from, given.to, given.before];
  if (
    (agentId !== undefined && !AGENT.test(agentId)) ||
    (given.category !== undefined && !category) ||
    (given.outcome !== undefined && !outcome) ||
    !numbers.every(
      (one) =>
        one === undefined ||
        (WHOLE.test(one) && Number.isSafeInteger(Number(one))),
    )
  ) {
    return undefined;
  }
  return {
    filter: {
      ...(agentId !== undefined && { agentId }),
      ...(category && { category }),
      ...(outcome && { outcome }),
      ...(given.from !== undefined && { from: Number(given.from) }),
      ...(given.to !== undefined && { to: Number(given.to) }),
    },
    ...(given.before !== undefined && { before: Number(given.before) }),
  };
}

/** Only for use below the session and CSRF checks. No agent can reach it. */
export function createSecurityRoutes(security: SecurityCenter): Router {
  const router = Router();

  router.get('/', async (_request, response) => {
    response.json(await security.overview());
  });

  router.get(below(SECURITY_LOG_PATH), (request, response) => {
    const given = readFilter(request);
    if (!given) fail(response, { error: 'invalid_request' });
    else response.json(security.log(given.filter, given.before));
  });

  router.get(below(SECURITY_APPROVALS_PATH), (request, response) => {
    const given = readQuery(request, ['after']);
    if (!given) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const history = security.approvals(given.after);
    if (!history) fail(response, { error: 'outdated' });
    else response.json(history);
  });

  router.post(below(SECURITY_REVIEW_PATH), (request, response) => {
    const body: unknown = request.body;
    if (!isAlertReview(body)) fail(response, { error: 'invalid_request' });
    else if (!security.review(body)) fail(response, { error: 'outdated' });
    else response.status(204).end();
  });

  return router;
}
