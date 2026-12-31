import {
  CHAT_LANGUAGES,
  isAudience,
  isMemoryKind,
  isMemoryMode,
  LONGEST_MEMORY,
  type Audience,
  type MemoryChange,
  type MemoryContent,
  type MemoryMode,
  type NewMemory,
  type SuggestionRequest,
} from '@office/shared';
import { asObject, isId } from '../tasks/input.ts';

/** More than there are employees and departments. */
const MOST_CHOSEN = 40;

const hasOnly = (value: object, names: readonly string[]) =>
  Object.keys(value).every((name) => names.includes(name));

const isShortId = (value: string) => value.length > 0 && value.length <= 40;

/** The checked words, or undefined. A new line is the only control allowed. */
export function readMemoryText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.normalize('NFC').replaceAll('\r\n', '\n').trim();
  return text && text.length <= LONGEST_MEMORY && !/[^\P{Cc}\t\n]/u.test(text)
    ? text
    : undefined;
}

/** Whether the people exist is checked with the stored team. */
function readAudience(value: unknown): Audience | undefined {
  if (!isAudience(value)) return undefined;
  switch (value.type) {
    case 'private':
      return hasOnly(value, ['type', 'agentId']) && isShortId(value.agentId)
        ? value
        : undefined;
    case 'selected': {
      const agentIds = [...new Set(value.agentIds)];
      const departmentIds = [...new Set(value.departmentIds)];
      const all = [...agentIds, ...departmentIds];
      return hasOnly(value, ['type', 'agentIds', 'departmentIds']) &&
        all.length <= MOST_CHOSEN &&
        all.every(isShortId)
        ? { type: 'selected', agentIds, departmentIds }
        : undefined;
    }
    case 'everyone':
      return hasOnly(value, ['type']) ? value : undefined;
  }
}

function readContent(
  given: Record<string, unknown>,
): MemoryContent | undefined {
  const { kind, text: givenText, audience: givenAudience } = given;
  const text = readMemoryText(givenText);
  const audience = readAudience(givenAudience);
  return hasOnly(given, ['kind', 'text', 'audience']) &&
    isMemoryKind(kind) &&
    text !== undefined &&
    audience
    ? { kind, text, audience }
    : undefined;
}

/** The checked memory, or undefined if anything is wrong or extra. */
export function readNewMemory(value: unknown): NewMemory | undefined {
  const { id, suggestionId, ...others } = asObject(value);
  const content = readContent(others);
  if (!isId(id) || !content) return undefined;
  if (suggestionId === undefined) return { id, ...content };
  return isId(suggestionId) ? { id, suggestionId, ...content } : undefined;
}

export function readMemoryChange(value: unknown): MemoryChange | undefined {
  const { version, ...others } = asObject(value);
  const content = readContent(others);
  return typeof version === 'number' && Number.isSafeInteger(version) && content
    ? { version, ...content }
    : undefined;
}

export function readMode(value: unknown): MemoryMode | undefined {
  const given = asObject(value);
  return hasOnly(given, ['mode']) && isMemoryMode(given.mode)
    ? given.mode
    : undefined;
}

export function readAgentId(value: unknown): string | undefined {
  const given = asObject(value);
  return hasOnly(given, ['agentId']) &&
    typeof given.agentId === 'string' &&
    isShortId(given.agentId)
    ? given.agentId
    : undefined;
}

export function readSuggestionRequest(
  value: unknown,
): SuggestionRequest | undefined {
  const { source, language, ...others } = asObject(value);
  const agentId = readAgentId(others);
  const spoken = CHAT_LANGUAGES.find((one) => one === language);
  const { type, ...where } = asObject(source);
  if (agentId === undefined || !spoken) return undefined;
  if (type === 'conversation') {
    const { conversationId } = where;
    return hasOnly(where, ['conversationId']) && isId(conversationId)
      ? { agentId, source: { type, conversationId }, language: spoken }
      : undefined;
  }
  const { taskId } = where;
  return type === 'task' && hasOnly(where, ['taskId']) && isId(taskId)
    ? { agentId, source: { type, taskId }, language: spoken }
    : undefined;
}
