import { CHAT_LANGUAGES, type ChatLanguage } from './chat.ts';
import type { Employee } from './team.ts';

/**
 * `GET` lists the stored profiles, and `PATCH` below it changes one. `GET` and
 * `PUT` on /permissions below an employee show and replace the permissions.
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
  preferredLanguage: PreferredLanguage;
}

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
