import {
  COPIES_PATH,
  COPIES_PREVIEW_PATH,
  CSRF_HEADER,
  DELETION_PATH,
  DELETION_PREVIEW_PATH,
  isApiError,
  isCopiesPreview,
  isDeletionPreview,
  isRetentionPreview,
  isRetentionState,
  RETENTION_PATH,
  RETENTION_PREVIEW_PATH,
  type CopiesPreview,
  type CopiesRequest,
  type DeletionPreview,
  type DeletionRequest,
  type DeletionTarget,
  type RetentionPreview,
  type RetentionRequest,
  type RetentionRules,
  type RetentionState,
} from '@office/shared';

/** `outdated`: something has changed since the preview. */
export type DeletionFailure =
  | 'signed_out'
  | 'unreachable'
  | 'not_saved'
  | 'invalid_password'
  | 'too_many_attempts'
  | 'outdated'
  | 'running'
  | 'busy'
  | 'paused'
  | 'gone';

const FAILURES: Partial<Record<string, DeletionFailure>> = {
  invalid_password: 'invalid_password',
  too_many_attempts: 'too_many_attempts',
  outdated: 'outdated',
  work_running: 'running',
  backup_busy: 'busy',
  office_paused: 'paused',
  not_found: 'gone',
  not_available: 'gone',
};

const send = (path: string, body: object, csrfToken: string) =>
  fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
    body: JSON.stringify(body),
  });

async function failureOf(response: Response): Promise<DeletionFailure> {
  // Such as an audit log that can't be saved.
  if (response.status >= 500) return 'not_saved';
  const body: unknown = await response.json();
  const known = isApiError(body) ? FAILURES[body.error] : undefined;
  if (known) return known;
  // 403 means that the page belongs to an older session.
  return response.status === 401 || response.status === 403
    ? 'signed_out'
    : 'unreachable';
}

/** The answer if it is what it should be, or why there is none. */
async function ask<Answer>(
  isRight: (body: unknown) => body is Answer,
  sent: () => Promise<Response>,
): Promise<Answer | DeletionFailure> {
  try {
    const response = await sent();
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isRight(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

async function order(
  sent: () => Promise<Response>,
): Promise<DeletionFailure | undefined> {
  try {
    const response = await sent();
    return response.ok ? undefined : await failureOf(response);
  } catch {
    return 'unreachable';
  }
}

/** What would be deleted. Changes nothing. */
export const previewDeletion = (
  target: DeletionTarget,
  csrfToken: string,
): Promise<DeletionPreview | DeletionFailure> =>
  ask(isDeletionPreview, () => send(DELETION_PREVIEW_PATH, target, csrfToken));

/** For good, and only exactly what the preview has shown. */
export const deleteForGood = (request: DeletionRequest, csrfToken: string) =>
  order(() => send(DELETION_PATH, request, csrfToken));

export const loadRetention = (): Promise<RetentionState | DeletionFailure> =>
  ask(isRetentionState, () => fetch(RETENTION_PATH, { cache: 'no-store' }));

/** What these rules would delete now. Changes nothing. */
export const previewRetention = (
  rules: RetentionRules,
  csrfToken: string,
): Promise<RetentionPreview | DeletionFailure> =>
  ask(isRetentionPreview, () => send(RETENTION_PREVIEW_PATH, rules, csrfToken));

/** From now on, and at once for what the preview has shown. */
export const turnOnRetention = (request: RetentionRequest, csrfToken: string) =>
  order(() => send(RETENTION_PATH, request, csrfToken));

export const turnOffRetention = (csrfToken: string) =>
  order(() =>
    fetch(RETENTION_PATH, {
      method: 'DELETE',
      headers: { [CSRF_HEADER]: csrfToken },
    }),
  );

export const previewCopies = (
  csrfToken: string,
): Promise<CopiesPreview | DeletionFailure> =>
  ask(isCopiesPreview, () => send(COPIES_PREVIEW_PATH, {}, csrfToken));

export const deleteCopies = (request: CopiesRequest, csrfToken: string) =>
  order(() => send(COPIES_PATH, request, csrfToken));
