import type { ApiError, ApiErrorCode } from '@office/shared';
import type { Request, Response } from 'express';

const STATUS: Record<ApiErrorCode, number> = {
  already_answering: 409,
  archived: 409,
  already_set_up: 409,
  backup_busy: 409,
  backup_damaged: 409,
  backup_other_key: 409,
  backup_too_new: 409,
  contains_secret: 422,
  csrf_failed: 403,
  file_damaged: 409,
  file_too_large: 413,
  file_unusable: 409,
  folder_missing: 409,
  folder_protected: 409,
  folder_refused: 409,
  folder_synced: 409,
  forbidden_origin: 403,
  internal_error: 500,
  invalid_password: 401,
  invalid_request: 400,
  invalid_setup_code: 401,
  model_unavailable: 409,
  name_taken: 409,
  no_access: 409,
  not_available: 409,
  mission_closed: 409,
  needs_approval: 409,
  dependency_open: 409,
  meeting_running: 409,
  not_authenticated: 401,
  not_confirmed: 409,
  not_found: 404,
  office_paused: 423,
  outdated: 409,
  password_unchanged: 409,
  setup_required: 409,
  stop_unconfirmed: 503,
  storage_full: 409,
  too_many_attempts: 429,
  too_many_meetings: 409,
  too_many_tasks: 409,
  unsupported_file: 415,
  weak_password: 400,
  work_running: 409,
};

/** Long enough for any password, and too short to slow the server down. */
const LONGEST_TEXT = 1_000;

export function fail(response: Response, { error, retryAfter }: ApiError) {
  if (retryAfter !== undefined) response.set('Retry-After', `${retryAfter}`);
  const body: ApiError = {
    error,
    ...(retryAfter !== undefined && { retryAfter }),
  };
  response.status(STATUS[error]).json(body);
}

/** The named texts of a JSON body, or undefined if it holds anything else. */
export function readTexts<Name extends string>(
  { body }: Request,
  names: readonly Name[],
  longest = LONGEST_TEXT,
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
        value.length <= longest,
    );
  return valid ? (given as Record<Name, string>) : undefined;
}
