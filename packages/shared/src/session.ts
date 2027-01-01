export const SESSION_PATH = '/api/session';
export const SETUP_PATH = '/api/auth/setup';
export const LOGIN_PATH = '/api/auth/login';
export const LOGOUT_PATH = '/api/auth/logout';
/** WebSocket for live events. */
export const EVENTS_PATH = '/api/events';

/** Sent with every change, to prove that it comes from the interface. */
export const CSRF_HEADER = 'x-csrf-token';

export const PASSWORD_LENGTH = { min: 12, max: 128 } as const;
/** So that a password is not one repeated character. */
const MIN_DIFFERENT_CHARACTERS = 5;

export type SessionState =
  | { status: 'setup_required' }
  | { status: 'signed_out' }
  | { status: 'signed_in'; csrfToken: string; expiresAt: number };

export const API_ERRORS = [
  'already_answering',
  /** The CEO has put this conversation aside. */
  'archived',
  'already_set_up',
  'backup_damaged',
  /** Another backup or restore is not finished yet. */
  'backup_busy',
  /** It belongs to other data, and opens only in the terminal. */
  'backup_other_key',
  'backup_too_new',
  /** It looks like a password, a key or a card number. */
  'contains_secret',
  'csrf_failed',
  /** Its content was changed outside the office, or is missing. */
  'file_damaged',
  'file_too_large',
  /** Its folder isn't there, for example a disk that isn't connected. */
  'folder_missing',
  /** Inside the office itself or a code repository. */
  'folder_refused',
  /** An online service would upload what is in it. */
  'folder_synced',
  'folder_protected',
  'forbidden_origin',
  'internal_error',
  'invalid_password',
  'invalid_request',
  'invalid_setup_code',
  /** Another file in the same area has this name. */
  'name_taken',
  /** The model isn't installed, or the provider doesn't answer. */
  'model_unavailable',
  /** This employee may not read the file. */
  'file_unusable',
  'no_access',
  /** Prepared, but it can't be chosen yet. */
  /** The final report above it is being written or finished. */
  'mission_closed',
  /** Something is missing, and the CEO has to agree to that first. */
  'needs_approval',
  'not_available',
  /** Something that it needs has to be done first. */
  'dependency_open',
  /** As many meetings go on as the limits allow. */
  'meeting_running',
  'not_authenticated',
  /** The CEO has to confirm exactly what is added. */
  'not_confirmed',
  'not_found',
  /** All AI work is stopped until the CEO resumes it. */
  'office_paused',
  /** It was already decided, has expired or was replaced. */
  'outdated',
  'setup_required',
  /** No room for more files. */
  'storage_full',
  'too_many_attempts',
  /** End or cancel some first. */
  'too_many_meetings',
  /** Finish or cancel some first. */
  'too_many_tasks',
  /** Not a kind of file that can be kept, or not what its name says. */
  'unsupported_file',
  'weak_password',
] as const;
export type ApiErrorCode = (typeof API_ERRORS)[number];

export interface ApiError {
  error: ApiErrorCode;
  /** Seconds to wait, for too many attempts. */
  retryAfter?: number;
}

/** Whether a new password is long and varied enough. */
export function isAcceptablePassword(password: string): boolean {
  const characters = Array.from(password.normalize('NFKC'));
  return (
    characters.length >= PASSWORD_LENGTH.min &&
    characters.length <= PASSWORD_LENGTH.max &&
    new Set(characters).size >= MIN_DIFFERENT_CHARACTERS
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Validates an untrusted response body before it is used. */
export function isSessionState(value: unknown): value is SessionState {
  if (!isObject(value)) return false;
  switch (value.status) {
    case 'setup_required':
    case 'signed_out':
      return true;
    case 'signed_in':
      return (
        typeof value.csrfToken === 'string' &&
        typeof value.expiresAt === 'number'
      );
    default:
      return false;
  }
}

/** Validates an untrusted error body before it is used. */
export function isApiError(value: unknown): value is ApiError {
  return (
    isObject(value) &&
    API_ERRORS.some((code) => code === value.error) &&
    (value.retryAfter === undefined || typeof value.retryAfter === 'number')
  );
}
