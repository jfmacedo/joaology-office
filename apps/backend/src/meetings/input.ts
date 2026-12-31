import {
  CEO_MODES,
  CHAT_LANGUAGES,
  LONGEST_AGENDA_POINT,
  LONGEST_MEETING_TITLE,
  LONGEST_PURPOSE,
  type CeoMode,
  type MeetingChange,
  type MeetingContent,
  type NewMeeting,
  type NewRemark,
  type ProposalRequest,
} from '@office/shared';
import { line } from '../security/tools.ts';
import { asObject, isId, readVersion } from '../tasks/input.ts';

/** Control characters other than a tab and a new line. */
const HIDDEN = /[^\P{Cc}\t\n]/u;
/** Only against absurd requests. The limits that count are in `rules.ts`. */
const MOST_ENTRIES = 100;

const isTitle = line(LONGEST_MEETING_TITLE);
const isPoint = line(LONGEST_AGENDA_POINT);

const readLine =
  (isValid: (text: string) => boolean) =>
  (value: unknown): string | undefined => {
    if (typeof value !== 'string') return undefined;
    const text = value.normalize('NFC').trim();
    return isValid(text) ? text : undefined;
  };

const readList = (
  value: unknown,
  read: (one: unknown) => string | undefined,
) =>
  Array.isArray(value) && value.length > 0 && value.length <= MOST_ENTRIES
    ? (value as unknown[]).map(read)
    : [undefined];

const READERS: {
  [Name in keyof MeetingContent]-?: (value: unknown) => unknown;
} = {
  title: readLine(isTitle),
  purpose(value) {
    if (typeof value !== 'string') return undefined;
    const text = value.normalize('NFC').replaceAll('\r\n', '\n').trim();
    return text.length <= LONGEST_PURPOSE && !HIDDEN.test(text)
      ? text
      : undefined;
  },
  agenda(value) {
    const points = readList(value, readLine(isPoint));
    return points.every((one) => one !== undefined) ? points : undefined;
  },
  // Who they are is checked with the stored team.
  participants(value) {
    const ids = readList(value, (one) =>
      typeof one === 'string' && one.length > 0 && one.length <= 40
        ? one
        : undefined,
    );
    return ids.every((one) => one !== undefined) &&
      new Set(ids).size === ids.length
      ? ids
      : undefined;
  },
  taskId: (value) => (value === null || isId(value) ? value : undefined),
};
const NAMES = Object.keys(READERS);

function readContent(
  given: Record<string, unknown>,
): Partial<MeetingContent> | undefined {
  const content: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(given)) {
    if (!Object.hasOwn(READERS, name)) return undefined;
    const read = READERS[name as keyof MeetingContent](value);
    if (read === undefined) return undefined;
    content[name] = read;
  }
  return content;
}

const readLanguage = (value: unknown) =>
  CHAT_LANGUAGES.find((one) => one === value);

/** The checked meeting, or undefined if anything is wrong, missing or extra. */
export function readNewMeeting(value: unknown): NewMeeting | undefined {
  const { id, language: spoken, ...others } = asObject(value);
  const content = readContent(others);
  const language = readLanguage(spoken);
  return isId(id) &&
    language &&
    content &&
    NAMES.every((name) => Object.hasOwn(content, name))
    ? { ...(content as MeetingContent), id, language }
    : undefined;
}

export function readMeetingChange(value: unknown): MeetingChange | undefined {
  const { version, ...others } = asObject(value);
  const content = readContent(others);
  const seen = readVersion({ version });
  return seen === undefined || !content || Object.keys(content).length === 0
    ? undefined
    : { ...content, version: seen };
}

export function readProposalRequest(
  value: unknown,
): ProposalRequest | undefined {
  const { id, taskId, language: spoken, ...others } = asObject(value);
  const language = readLanguage(spoken);
  return isId(id) &&
    isId(taskId) &&
    language &&
    Object.keys(others).length === 0
    ? { id, taskId, language }
    : undefined;
}

/** Only against absurd requests, like the limit above. */
const MOST_CHARACTERS = 5_000;

export function readRemark(value: unknown): NewRemark | undefined {
  const { id, to, text: said, answer, ...others } = asObject(value);
  if (
    !isId(id) ||
    typeof said !== 'string' ||
    typeof answer !== 'boolean' ||
    !(to === null || (typeof to === 'string' && to.length <= 40)) ||
    Object.keys(others).length > 0
  ) {
    return undefined;
  }
  const text = said.normalize('NFC').replaceAll('\r\n', '\n').trim();
  return text && text.length <= MOST_CHARACTERS && !HIDDEN.test(text)
    ? { id, to, text, answer }
    : undefined;
}

/** Who else answers which remark. */
export function readAnother(
  value: unknown,
): { remarkId: string; agentId: string } | undefined {
  const { remarkId, agentId, ...others } = asObject(value);
  return isId(remarkId) &&
    typeof agentId === 'string' &&
    agentId.length <= 40 &&
    Object.keys(others).length === 0
    ? { remarkId, agentId }
    : undefined;
}

export function readMode(value: unknown): CeoMode | undefined {
  const { mode, ...others } = asObject(value);
  return Object.keys(others).length === 0
    ? CEO_MODES.find((one) => one === mode)
    : undefined;
}

/** Which action items become tasks. */
export function readPositions(value: unknown): readonly number[] | undefined {
  const { positions, ...others } = asObject(value);
  return Object.keys(others).length === 0 &&
    Array.isArray(positions) &&
    positions.length > 0 &&
    positions.length <= MOST_ENTRIES &&
    new Set(positions).size === positions.length &&
    positions.every((one) => Number.isSafeInteger(one) && Number(one) >= 0)
    ? (positions as number[])
    : undefined;
}
