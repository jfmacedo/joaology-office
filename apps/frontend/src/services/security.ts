import {
  CSRF_HEADER,
  isApiError,
  isApprovalHistory,
  isSecurityLog,
  isSecurityOverview,
  SECURITY_APPROVALS_PATH,
  SECURITY_LOG_PATH,
  SECURITY_PATH,
  SECURITY_REVIEW_PATH,
  type AlertReview,
  type ApprovalHistory,
  type AuditCategory,
  type AuditOutcome,
  type SecurityLog,
  type SecurityOverview,
} from '@office/shared';

export type SecurityFailure =
  'signed_out' | 'unreachable' | 'outdated' | 'not_saved';

export interface LogQuery {
  agentId?: string;
  category?: AuditCategory;
  outcome?: AuditOutcome;
  /** Milliseconds since 1970, from this one on. */
  from?: number;
  /** And before this one. */
  to?: number;
}

async function failureOf(response: Response): Promise<SecurityFailure> {
  // 403 means that the page belongs to an older session.
  if (response.status === 401 || response.status === 403) return 'signed_out';
  const body: unknown = await response.json();
  return isApiError(body) && body.error === 'outdated'
    ? 'outdated'
    : 'unreachable';
}

/** What doesn't look right counts as no answer. */
async function load<Body>(
  path: string,
  isRight: (body: unknown) => body is Body,
): Promise<Body | SecurityFailure> {
  try {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isRight(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

export const loadSecurity = (): Promise<SecurityOverview | SecurityFailure> =>
  load(SECURITY_PATH, isSecurityOverview);

export function loadLog(
  query: LogQuery,
  before?: number,
): Promise<SecurityLog | SecurityFailure> {
  const given = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...query, before })) {
    if (value !== undefined) given.set(name, String(value));
  }
  const text = given.toString();
  return load(SECURITY_LOG_PATH + (text && `?${text}`), isSecurityLog);
}

export const loadApprovalHistory = (
  after?: string,
): Promise<ApprovalHistory | SecurityFailure> =>
  load(
    SECURITY_APPROVALS_PATH +
      (after === undefined ? '' : `?after=${encodeURIComponent(after)}`),
    isApprovalHistory,
  );

/** Undefined if it was saved. */
export async function reviewAlerts(
  review: AlertReview,
  csrfToken: string,
): Promise<SecurityFailure | undefined> {
  try {
    const response = await fetch(SECURITY_REVIEW_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify(review),
    });
    if (response.ok) return undefined;
    return response.status >= 500 ? 'not_saved' : await failureOf(response);
  } catch {
    return 'unreachable';
  }
}
