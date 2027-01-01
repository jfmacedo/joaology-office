import {
  CHAT_LANGUAGES,
  isModelChoice,
  LONGEST_DESCRIPTION,
  LONGEST_TITLE,
  MOST_ATTACHED,
  PRIORITIES,
  type NewTask,
  type PlanAcceptance,
  type ReportRequest,
  type TaskChange,
  type TaskContent,
} from '@office/shared';
import { line } from '../security/tools.ts';

/** An ID that a page has chosen. */
export const isId = (value: unknown): value is string =>
  typeof value === 'string' && ID.test(value);

const ID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
/** The end of the year 2100, so that a wrong unit is noticed. */
const LATEST_DEADLINE = Date.UTC(2101, 0, 1);

const isTitle = line(LONGEST_TITLE);
/** Control characters other than a tab and a new line. */
const HIDDEN = /[^\P{Cc}\t\n]/u;

/** Different files, and few enough. Whether they can be read comes later. */
export function readAttached(value: unknown): string[] | undefined {
  const ids = readIds(value);
  return ids && ids.length <= MOST_ATTACHED ? ids : undefined;
}

type Reader = (value: unknown) => unknown;

/** The checked value of each part, or undefined if it is wrong. */
const READERS: { [Name in keyof TaskContent]-?: Reader } = {
  title(value) {
    if (typeof value !== 'string') return undefined;
    const text = value.normalize('NFC').trim();
    return isTitle(text) ? text : undefined;
  },
  description(value) {
    if (typeof value !== 'string') return undefined;
    const text = value.normalize('NFC').replaceAll('\r\n', '\n').trim();
    return text.length <= LONGEST_DESCRIPTION && !HIDDEN.test(text)
      ? text
      : undefined;
  },
  // Whether this employee exists is checked with the stored team.
  assigneeId: (value) =>
    typeof value === 'string' && value.length <= 40 ? value : undefined,
  priority: (value) => PRIORITIES.find((one) => one === value),
  dueAt: (value) =>
    value === null ||
    (Number.isSafeInteger(value) &&
      Number(value) > 0 &&
      Number(value) < LATEST_DEADLINE)
      ? value
      : undefined,
  coordinate: (value) => (typeof value === 'boolean' ? value : undefined),
  // Whether it can be used is asked from its provider.
  model: (value) =>
    value === null || isModelChoice(value) ? value : undefined,
  files: readAttached,
};
/** A new task needs all of these. */
const OPTIONAL = ['coordinate', 'model', 'files'];
const NEEDED = Object.keys(READERS).filter((name) => !OPTIONAL.includes(name));

function readContent(
  given: Record<string, unknown>,
): Partial<TaskContent> | undefined {
  const content: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(given)) {
    if (!Object.hasOwn(READERS, name)) return undefined;
    const read = READERS[name as keyof TaskContent](value);
    if (read === undefined) return undefined;
    content[name] = read;
  }
  return content;
}

export const asObject = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** The checked task, or undefined if anything is wrong, missing or extra. */
export function readNewTask(value: unknown): NewTask | undefined {
  const { id, language, start, ...others } = asObject(value);
  const content = readContent(others);
  const spoken = CHAT_LANGUAGES.find((one) => one === language);
  if (
    !isId(id) ||
    !spoken ||
    typeof start !== 'boolean' ||
    !content ||
    !NEEDED.every((name) => Object.hasOwn(content, name))
  ) {
    return undefined;
  }
  return { ...(content as TaskContent), id, language: spoken, start };
}

export function readVersion(value: unknown): number | undefined {
  const { version, ...others } = asObject(value);
  return Number.isSafeInteger(version) && Object.keys(others).length === 0
    ? Number(version)
    : undefined;
}

export function readTaskChange(value: unknown): TaskChange | undefined {
  const { version, ...others } = asObject(value);
  const content = readContent(others);
  if (!content || Object.keys(content).length === 0) return undefined;
  const seen = readVersion({ version });
  return seen === undefined ? undefined : { ...content, version: seen };
}

export function readPlanId(value: unknown): string | undefined {
  const { planId, ...others } = asObject(value);
  return isId(planId) && Object.keys(others).length === 0 ? planId : undefined;
}

/** Different IDs, or undefined. */
function readIds(value: unknown): string[] | undefined {
  return Array.isArray(value) &&
    value.length <= 100 &&
    value.every(isId) &&
    new Set(value).size === value.length
    ? value
    : undefined;
}

export function readReportRequest(value: unknown): ReportRequest | undefined {
  const { partial, ...lists } = asObject(value);
  const { without: left, cancels: open, ...others } = lists;
  const version = readVersion(others);
  const without = readIds(left);
  const cancels = readIds(open);
  return version !== undefined &&
    typeof partial === 'boolean' &&
    without &&
    cancels
    ? { version, partial, without, cancels }
    : undefined;
}

export function readAcceptance(value: unknown): PlanAcceptance | undefined {
  const { parts, ...others } = asObject(value);
  const planId = readPlanId(others);
  const isValid =
    Array.isArray(parts) &&
    parts.length > 0 &&
    parts.length <= 100 &&
    new Set(parts).size === parts.length &&
    parts.every((one) => Number.isSafeInteger(one) && Number(one) >= 0);
  return planId && isValid ? { planId, parts: parts as number[] } : undefined;
}
