import {
  AGENTS_PATH,
  AI_SETTINGS_PATH,
  CSRF_HEADER,
  isAgentList,
  isAgentProfile,
  isAiSettingsView,
  isApiError,
  isPermissionView,
  isVersionList,
  type AiSettingsChange,
  type ApiErrorCode,
  type PermissionView,
  type ProfileChange,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type EmployeeFailure =
  | 'signed_out'
  | 'unreachable'
  | 'outdated'
  | 'secret'
  | 'invalid'
  | 'not_confirmed'
  | 'model_unavailable'
  | 'not_available';

const FAILURES: Partial<Record<ApiErrorCode, EmployeeFailure>> = {
  contains_secret: 'secret',
  invalid_request: 'invalid',
  model_unavailable: 'model_unavailable',
  not_available: 'not_available',
  not_confirmed: 'not_confirmed',
  not_found: 'outdated',
  outdated: 'outdated',
};

async function failureOf(response: Response): Promise<EmployeeFailure> {
  // 403 means that the page belongs to an older session.
  if (response.status === 401 || response.status === 403) return 'signed_out';
  const body: unknown = await response.json();
  return (isApiError(body) && FAILURES[body.error]) || 'unreachable';
}

/** The checked answer, or why there is none. */
async function ask<Answer>(
  path: string,
  isAnswer: (value: unknown) => value is Answer,
  init: RequestInit = {},
): Promise<Answer | EmployeeFailure> {
  try {
    const response = await fetch(path, { cache: 'no-store', ...init });
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isAnswer(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

const sending = (
  method: 'POST' | 'PATCH' | 'PUT',
  body: unknown,
  csrfToken: string,
): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
  body: JSON.stringify(body),
});

export const loadProfiles = () => ask(AGENTS_PATH, isAgentList);

export const changeProfile = (
  id: string,
  change: ProfileChange,
  csrfToken: string,
) =>
  ask(
    `${AGENTS_PATH}/${id}`,
    isAgentProfile,
    sending('PATCH', change, csrfToken),
  );

export const loadVersions = (id: string) =>
  ask(`${AGENTS_PATH}/${id}/versions`, isVersionList);

/** Brings an earlier profile back, as a new version. */
export const restoreProfile = (
  id: string,
  versions: { version: number; from: number },
  csrfToken: string,
) =>
  ask(
    `${AGENTS_PATH}/${id}/restore`,
    isAgentProfile,
    sending('POST', versions, csrfToken),
  );

export const loadPermissions = (id: string) =>
  ask(`${AGENTS_PATH}/${id}/permissions`, isPermissionView);

/** Replaces all of them. `confirmed` names exactly what is added. */
export const changePermissions = (
  { agentId, version, choices }: Omit<PermissionView, 'damaged'>,
  confirmed: readonly string[],
  csrfToken: string,
) => {
  const permissions: Record<string, Record<string, string>> = {};
  for (const { tool, scope, permission } of choices) {
    if (permission) (permissions[tool] ??= {})[scope] = permission;
  }
  return ask(
    `${AGENTS_PATH}/${agentId}/permissions`,
    isPermissionView,
    sending('PUT', { version, permissions, confirmed }, csrfToken),
  );
};

export const loadAiSettings = () => ask(AI_SETTINGS_PATH, isAiSettingsView);

export const changeAiSettings = (change: AiSettingsChange, csrfToken: string) =>
  ask(AI_SETTINGS_PATH, isAiSettingsView, sending('PUT', change, csrfToken));
