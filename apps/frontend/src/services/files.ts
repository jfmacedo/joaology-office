import {
  CSRF_HEADER,
  FILE_DETAILS_HEADER,
  FILES_PATH,
  isApiError,
  isFileList,
  isOfficeFile,
  type ApiErrorCode,
  type FileChange,
  type FileList,
  type NewFile,
  type OfficeFile,
  type ResultFile,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type FileFailure =
  | 'signed_out'
  | 'unreachable'
  | 'outdated'
  | 'damaged'
  | 'name_taken'
  | 'no_access'
  | 'storage_full'
  | 'too_large'
  | 'unsupported';

const FAILURES: Partial<Record<ApiErrorCode, FileFailure>> = {
  file_damaged: 'damaged',
  file_too_large: 'too_large',
  name_taken: 'name_taken',
  no_access: 'no_access',
  not_found: 'outdated',
  outdated: 'outdated',
  storage_full: 'storage_full',
  unsupported_file: 'unsupported',
};

async function failureOf(response: Response): Promise<FileFailure> {
  // 403 means that the page belongs to an older session.
  if (response.status === 401 || response.status === 403) return 'signed_out';
  const body: unknown = await response.json();
  return (isApiError(body) && FAILURES[body.error]) || 'unreachable';
}

/** The answer as `read` returns it, or why there is none. */
async function ask<Answer>(
  path: string,
  read: (response: Response) => Promise<Answer | undefined>,
  init: RequestInit = {},
): Promise<Answer | FileFailure> {
  try {
    const response = await fetch(FILES_PATH + path, {
      cache: 'no-store',
      ...init,
    });
    if (!response.ok) return await failureOf(response);
    return (await read(response)) ?? 'unreachable';
  } catch {
    return 'unreachable';
  }
}

const checked =
  <Answer>(isAnswer: (value: unknown) => value is Answer) =>
  async (response: Response) => {
    const body: unknown = await response.json();
    return isAnswer(body) ? body : undefined;
  };

const send = (
  method: 'POST' | 'PATCH',
  path: string,
  body: unknown,
  csrfToken: string,
) =>
  ask(path, checked(isOfficeFile), {
    method,
    headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
    body: JSON.stringify(body),
  });

export const loadFiles = (): Promise<FileList | FileFailure> =>
  ask('', checked(isFileList));

export const addFile = (
  file: NewFile,
  content: Blob,
  csrfToken: string,
): Promise<OfficeFile | FileFailure> =>
  ask('', checked(isOfficeFile), {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      [FILE_DETAILS_HEADER]: encodeURIComponent(JSON.stringify(file)),
      [CSRF_HEADER]: csrfToken,
    },
    body: content,
  });

/** Keeps the result of a task as a file. */
export const addResultFile = (file: ResultFile, csrfToken: string) =>
  send('POST', '/from-task', file, csrfToken);

export const changeFile = (id: string, change: FileChange, csrfToken: string) =>
  send('PATCH', `/${id}`, change, csrfToken);

export const deleteFile = (
  id: string,
  csrfToken: string,
): Promise<true | FileFailure> =>
  ask(`/${id}`, () => Promise.resolve(true as const), {
    method: 'DELETE',
    headers: { [CSRF_HEADER]: csrfToken },
  });

export const loadContent = (id: string): Promise<Blob | FileFailure> =>
  ask(`/${id}/content`, (response) => response.blob());
