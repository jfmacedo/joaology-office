import {
  CSRF_HEADER,
  DELETION_PATH,
  DELETION_PREVIEW_PATH,
  isApiError,
  isDeletionPreview,
  type DeletionPreview,
  type DeletionRequest,
  type DeletionTarget,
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
  | 'gone';

const FAILURES: Partial<Record<string, DeletionFailure>> = {
  invalid_password: 'invalid_password',
  too_many_attempts: 'too_many_attempts',
  outdated: 'outdated',
  work_running: 'running',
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

/** What would be deleted. Changes nothing. */
export async function previewDeletion(
  target: DeletionTarget,
  csrfToken: string,
): Promise<DeletionPreview | DeletionFailure> {
  try {
    const response = await send(DELETION_PREVIEW_PATH, target, csrfToken);
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isDeletionPreview(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** For good, and only exactly what the preview has shown. */
export async function deleteForGood(
  request: DeletionRequest,
  csrfToken: string,
): Promise<DeletionFailure | undefined> {
  try {
    const response = await send(DELETION_PATH, request, csrfToken);
    return response.ok ? undefined : await failureOf(response);
  } catch {
    return 'unreachable';
  }
}
