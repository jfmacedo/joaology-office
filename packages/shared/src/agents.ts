import { CHAT_LANGUAGES, type ChatLanguage } from './chat.ts';
import type { Employee } from './team.ts';

/** `GET` lists the stored profiles, and `PATCH` below it changes one. */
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
