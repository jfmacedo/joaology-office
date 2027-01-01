import {
  CHAT_LANGUAGES,
  LONGEST_CONTEXT,
  LONGEST_CONVERSATION_TITLE,
  LONGEST_QUESTION,
  type ConversationChange,
  type NewConversation,
  type NewMessage,
} from '@office/shared';
import { asObject, isId, readAttached } from '../tasks/input.ts';

/** One line without control characters. Empty means the usual title. */
function readTitle(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.normalize('NFC').trim();
  return text.length <= LONGEST_CONVERSATION_TITLE &&
    !/[\p{Cc}\u2028\u2029]/u.test(text)
    ? text
    : undefined;
}

/** A tab and a new line are the only controls allowed. */
function readContext(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.normalize('NFC').replaceAll('\r\n', '\n').trim();
  return text.length <= LONGEST_CONTEXT && !/[^\P{Cc}\t\n]/u.test(text)
    ? text
    : undefined;
}

type Texts = Pick<ConversationChange, 'title' | 'context'>;

/** The checked texts that were given, or undefined if anything is wrong. */
function readTexts(given: Record<string, unknown>): Texts | undefined {
  const texts: Texts = {};
  for (const [name, value] of Object.entries(given)) {
    if (name !== 'title' && name !== 'context') return undefined;
    const text = name === 'title' ? readTitle(value) : readContext(value);
    if (text === undefined) return undefined;
    texts[name] = text;
  }
  return texts;
}

/** Whether the employee exists is checked with the stored team. */
export function readNewConversation(
  value: unknown,
): NewConversation | undefined {
  const { id, agentId, ...others } = asObject(value);
  const texts = readTexts(others);
  return isId(id) &&
    typeof agentId === 'string' &&
    agentId.length <= 40 &&
    texts
    ? { id, agentId, ...texts }
    : undefined;
}

export function readConversationChange(
  value: unknown,
): ConversationChange | undefined {
  const { version, archived, ...others } = asObject(value);
  const texts = readTexts(others);
  if (
    typeof version !== 'number' ||
    !Number.isSafeInteger(version) ||
    !texts ||
    (archived !== undefined && typeof archived !== 'boolean') ||
    (archived === undefined && Object.keys(texts).length === 0)
  ) {
    return undefined;
  }
  return { version, ...texts, ...(archived !== undefined && { archived }) };
}

export function readNewMessage(value: unknown): NewMessage | undefined {
  const {
    text: given,
    language: wanted,
    after,
    files: attached = [],
    ...others
  } = asObject(value);
  const files = readAttached(attached);
  const language = CHAT_LANGUAGES.find((one) => one === wanted);
  if (
    typeof given !== 'string' ||
    given.length > LONGEST_QUESTION ||
    !language ||
    !files ||
    typeof after !== 'number' ||
    !Number.isSafeInteger(after) ||
    after < 0 ||
    Object.keys(others).length > 0
  ) {
    return undefined;
  }
  const text = given.trim();
  return text
    ? { text, language, after, ...(files.length > 0 && { files }) }
    : undefined;
}
