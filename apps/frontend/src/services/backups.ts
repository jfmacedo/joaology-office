import {
  BACKUPS_PATH,
  CSRF_HEADER,
  isApiError,
  isBackupOverview,
  type ApiErrorCode,
  type BackupChoices,
  type BackupOverview,
} from '@office/shared';

export type BackupFailure =
  | 'signed_out'
  | 'unreachable'
  | 'busy'
  | 'damaged'
  | 'other_key'
  | 'too_new'
  | 'missing'
  | 'storage_full'
  | 'invalid_password'
  | 'too_many_attempts'
  | 'folder_missing'
  | 'folder_protected'
  | 'folder_refused'
  | 'folder_synced';

const FAILURES: Partial<Record<ApiErrorCode, BackupFailure>> = {
  backup_busy: 'busy',
  backup_damaged: 'damaged',
  backup_other_key: 'other_key',
  backup_too_new: 'too_new',
  not_found: 'missing',
  storage_full: 'storage_full',
  invalid_password: 'invalid_password',
  too_many_attempts: 'too_many_attempts',
  folder_missing: 'folder_missing',
  folder_protected: 'folder_protected',
  folder_refused: 'folder_refused',
  folder_synced: 'folder_synced',
};

async function failureOf(response: Response): Promise<BackupFailure> {
  const body: unknown = await response.json();
  const failure = isApiError(body) ? FAILURES[body.error] : undefined;
  if (failure) return failure;
  // 403 means that the page belongs to an older session.
  return response.status === 401 || response.status === 403
    ? 'signed_out'
    : 'unreachable';
}

export async function loadBackups(): Promise<BackupOverview | BackupFailure> {
  try {
    const response = await fetch(BACKUPS_PATH, { cache: 'no-store' });
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isBackupOverview(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/** Undefined if it worked. */
async function send(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  csrfToken: string,
  body: object = {},
): Promise<BackupFailure | undefined> {
  try {
    const response = await fetch(BACKUPS_PATH + path, {
      method,
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify(body),
    });
    return response.ok ? undefined : await failureOf(response);
  } catch {
    return 'unreachable';
  }
}

export const createBackup = (csrfToken: string) => send('POST', '', csrfToken);

export const saveBackupSettings = (choices: BackupChoices, csrfToken: string) =>
  send('PUT', '/settings', csrfToken, choices);

export const verifyBackup = (id: string, csrfToken: string) =>
  send('POST', `/${id}/verify`, csrfToken);

/** Changes nothing in the office. */
export const testBackup = (id: string, csrfToken: string) =>
  send('POST', `/${id}/test`, csrfToken);

export const deleteBackup = (id: string, csrfToken: string) =>
  send('DELETE', `/${id}`, csrfToken);

/** The office closes for a moment if this is accepted. */
export const restoreBackup = (
  id: string,
  password: string,
  csrfToken: string,
) => send('POST', `/${id}/restore`, csrfToken, { password });
