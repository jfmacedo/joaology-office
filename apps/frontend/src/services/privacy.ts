import {
  CSRF_HEADER,
  DAMAGED_ENTRIES_HEADER,
  isApiError,
  isPrivacyOverview,
  PRIVACY_EXPORT_PATH,
  PRIVACY_PATH,
  type ExportRequest,
  type PrivacyOverview,
} from '@office/shared';

export type PrivacyFailure =
  | 'signed_out'
  | 'unreachable'
  | 'not_saved'
  | 'invalid_password'
  | 'too_many_attempts';

async function failureOf(response: Response): Promise<PrivacyFailure> {
  const body: unknown = await response.json();
  const error = isApiError(body) ? body.error : undefined;
  if (error === 'invalid_password' || error === 'too_many_attempts') {
    return error;
  }
  // 403 means that the page belongs to an older session.
  return response.status === 401 || response.status === 403
    ? 'signed_out'
    : 'unreachable';
}

export async function loadPrivacy(): Promise<PrivacyOverview | PrivacyFailure> {
  try {
    const response = await fetch(PRIVACY_PATH, { cache: 'no-store' });
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isPrivacyOverview(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

export async function exportData(
  request: ExportRequest,
  csrfToken: string,
): Promise<{ content: Blob; damaged: number } | PrivacyFailure> {
  try {
    const response = await fetch(PRIVACY_EXPORT_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify(request),
    });
    // Such as an audit log that can't be saved.
    if (response.status >= 500) return 'not_saved';
    if (!response.ok) return await failureOf(response);
    const damaged = Number(response.headers.get(DAMAGED_ENTRIES_HEADER) ?? NaN);
    return Number.isSafeInteger(damaged)
      ? { content: await response.blob(), damaged }
      : 'unreachable';
  } catch {
    return 'unreachable';
  }
}
