import { CHAT_LANGUAGES, type ChatLanguage } from './chat.ts';
import type { Employee } from './team.ts';

/**
 * `GET` lists the stored profiles, and `PATCH` below it changes one. Below an
 * employee, `GET` on /versions shows the earlier profiles and `POST` on /restore
 * brings one back. `GET` and `PUT` on /permissions show and replace the
 * permissions.
 */
export const AGENTS_PATH = '/api/agents';

/** `auto` follows the language of the interface and of the messages. */
export const PREFERRED_LANGUAGES = ['auto', ...CHAT_LANGUAGES] as const;
export type PreferredLanguage = 'auto' | ChatLanguage;

/** An employee as stored. It names no AI provider or model. */
export interface AgentProfile extends Employee {
  /** Counts the changes. A change must name the one it is based on. */
  version: number;
  /** For the instructions of any model, in English. */
  personality: string;
  responsibilitiesPt: readonly string[];
  preferredLanguage: PreferredLanguage;
}

/** What the CEO can change about an employee, and nothing else. */
export type ProfileContent = Pick<
  AgentProfile,
  | 'personality'
  | 'responsibilities'
  | 'responsibilitiesPt'
  | 'preferredLanguage'
>;

/** `version` is the one that the CEO has seen. */
export type ProfileChange = { version: number } & Partial<ProfileContent>;

/** A profile as it was from this moment on. */
export interface ProfileVersion extends ProfileContent {
  version: number;
  createdAt: number;
  /** The earlier version that was brought back with it. */
  restoredFrom?: number;
}

export const LONGEST_PERSONALITY = 200;
/**
 * They are part of every request, and planning names those of all employees.
 * So they stay short. `together` counts all lines in one language.
 */
export const RESPONSIBILITY_LIMITS = {
  lines: 8,
  line: 120,
  together: 400,
} as const;

/** One thing that an employee may ask for, or could be given. */
export interface PermissionChoice {
  tool: string;
  scope: string;
  /** With `approval`, the CEO must agree to every single use. */
  permission: 'allowed' | 'approval' | null;
  /** The most that anybody can have. */
  most: 'allowed' | 'approval';
  /** False while the tool doesn't exist. It can then only be taken away. */
  canAdd: boolean;
}

export interface PermissionView {
  agentId: string;
  version: number;
  /**
   * The stored permissions are missing or were changed from outside. This
   * employee has none until the CEO sets them again.
   */
  damaged: boolean;
  choices: readonly PermissionChoice[];
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;

const areTexts = (value: unknown) =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

const isProfileContent = (value: Unknown) =>
  typeof value.personality === 'string' &&
  areTexts(value.responsibilities) &&
  areTexts(value.responsibilitiesPt) &&
  PREFERRED_LANGUAGES.some((one) => one === value.preferredLanguage) &&
  Number.isSafeInteger(value.version);

/** Validates untrusted data before it is used. */
export const isAgentProfile = (value: unknown): value is AgentProfile =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.displayName === 'string' &&
  isProfileContent(value);

export const isAgentList = (
  value: unknown,
): value is { agents: AgentProfile[] } =>
  isObject(value) &&
  Array.isArray(value.agents) &&
  value.agents.every(isAgentProfile);

export const isVersionList = (
  value: unknown,
): value is { versions: ProfileVersion[] } =>
  isObject(value) &&
  Array.isArray(value.versions) &&
  value.versions.every(
    (one) =>
      isObject(one) &&
      isProfileContent(one) &&
      typeof one.createdAt === 'number' &&
      (one.restoredFrom === undefined || typeof one.restoredFrom === 'number'),
  );

/** How one permission is named when the CEO confirms it. */
export const permissionName = ({
  tool,
  scope,
}: Pick<PermissionChoice, 'tool' | 'scope'>) => `${tool} ${scope}`;

const isPermission = (value: unknown) =>
  value === 'allowed' || value === 'approval';

export function isPermissionView(value: unknown): value is PermissionView {
  if (typeof value !== 'object' || value === null) return false;
  const view = value as Partial<Record<keyof PermissionView, unknown>>;
  return (
    typeof view.agentId === 'string' &&
    Number.isSafeInteger(view.version) &&
    typeof view.damaged === 'boolean' &&
    Array.isArray(view.choices) &&
    view.choices.every((choice: unknown) => {
      if (typeof choice !== 'object' || choice === null) return false;
      const { tool, scope, permission, most, canAdd } = choice as Partial<
        Record<keyof PermissionChoice, unknown>
      >;
      return (
        typeof tool === 'string' &&
        typeof scope === 'string' &&
        (permission === null || isPermission(permission)) &&
        isPermission(most) &&
        typeof canAdd === 'boolean'
      );
    })
  );
}
