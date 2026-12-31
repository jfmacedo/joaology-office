import {
  LONGEST_AGENDA_POINT,
  LONGEST_MEETING_TITLE,
  LONGEST_PART,
  LONGEST_PURPOSE,
  type ActionItem,
  type Contribution,
  type Employee,
  type MeetingContent,
  type MinuteEntry,
} from '@office/shared';
import { hasOnly, isObject, readText, workOf } from '../missions/planning.ts';
import { guests } from './prompts.ts';
import type { MeetingRules } from './rules.ts';

const LONGEST_SUMMARY = 1_500;
const LONGEST_ENTRY = 500;
const LONGEST_REASON = 500;

/** What the leader has written, after every check. */
export interface MinutesContent {
  summary: string;
  decisions: readonly MinuteEntry[];
  questions: readonly MinuteEntry[];
  actions: readonly Omit<ActionItem, 'taskId'>[];
}

const parse = (answer: string): unknown => {
  try {
    return JSON.parse(answer);
  } catch {
    return undefined;
  }
};

/** Without a new line, for a title or a point of the agenda. */
const readLine = (value: unknown, longest: number) => {
  const text = readText(value, longest);
  return text && !/[\t\n]/.test(text) ? text : undefined;
};

/** Every element, or undefined if one of them is wrong. */
function readAll<Item>(
  value: unknown,
  most: number,
  read: (one: unknown, index: number) => Item | undefined,
): Item[] | undefined {
  if (!Array.isArray(value) || value.length > most) return undefined;
  const items: Item[] = [];
  for (const [index, one] of (value as unknown[]).entries()) {
    const item = read(one, index);
    if (item === undefined) return undefined;
    items.push(item);
  }
  return items;
}

/**
 * Reads the minutes, which are untrusted. Everything in them must name
 * contributions that exist, and action items are only for participants. One
 * mistake makes all of it unusable, so nothing is changed silently.
 */
export function readMinutes(
  answer: string,
  {
    participants,
    said,
    rules,
  }: {
    participants: readonly Pick<Employee, 'id' | 'displayName'>[];
    said: readonly Pick<Contribution, 'number'>[];
    rules: Pick<
      MeetingRules,
      'mostDecisions' | 'mostQuestions' | 'mostActions'
    >;
  },
): MinutesContent | undefined {
  const value = parse(answer);
  if (
    !isObject(value) ||
    !hasOnly(value, ['summary', 'decisions', 'open_questions', 'action_items'])
  ) {
    return undefined;
  }
  const readFrom = (from: unknown): number[] | undefined => {
    const numbers = readAll(from, said.length, (one) =>
      said.some(({ number }) => number === one) ? Number(one) : undefined,
    );
    return numbers?.length && new Set(numbers).size === numbers.length
      ? numbers.toSorted((one, other) => one - other)
      : undefined;
  };
  const readEntry = (one: unknown): MinuteEntry | undefined => {
    if (!isObject(one) || !hasOnly(one, ['text', 'from'])) return undefined;
    const text = readText(one.text, LONGEST_ENTRY);
    const from = readFrom(one.from);
    return text && from ? { text, from } : undefined;
  };
  const work = new Set<string>();
  const summary = readText(value.summary, LONGEST_SUMMARY);
  const decisions = readAll(value.decisions, rules.mostDecisions, readEntry);
  const questions = readAll(
    value.open_questions,
    rules.mostQuestions,
    readEntry,
  );
  const actions = readAll(
    value.action_items,
    rules.mostActions,
    (one, position) => {
      if (
        !isObject(one) ||
        !hasOnly(one, ['employee', 'title', 'description', 'from'])
      ) {
        return undefined;
      }
      const assigneeId = participants.find(
        ({ displayName }) => displayName === one.employee,
      )?.id;
      const title = readLine(one.title, LONGEST_MEETING_TITLE);
      const description = readText(one.description, LONGEST_PART);
      const from = readFrom(one.from);
      if (!assigneeId || !title || !description || !from) return undefined;
      // The same work twice would become two tasks.
      const key = workOf({ assigneeId, title });
      if (work.has(key)) return undefined;
      work.add(key);
      return { position, assigneeId, title, description, from };
    },
  );
  return summary && decisions && questions && actions
    ? { summary, decisions, questions, actions }
    : undefined;
}

/** A proposal, or why no meeting is needed. */
export type ProposalContent = { reason: string } & (
  { useful: false } | ({ useful: true } & Omit<MeetingContent, 'taskId'>)
);

/** Reads a proposal, which is untrusted. The proposer leads and is added. */
export function readProposal(
  answer: string,
  proposing: {
    proposer: Pick<Employee, 'id'>;
    colleagues: readonly Employee[];
    rules: Pick<
      MeetingRules,
      'fewestParticipants' | 'mostParticipants' | 'mostAgendaPoints'
    >;
  },
): ProposalContent | undefined {
  const value = parse(answer);
  if (
    !isObject(value) ||
    !hasOnly(value, [
      'useful',
      'reason',
      'title',
      'purpose',
      'agenda',
      'colleagues',
    ]) ||
    typeof value.useful !== 'boolean'
  ) {
    return undefined;
  }
  const reason = readText(value.reason, LONGEST_REASON);
  if (!reason) return undefined;
  // What else it says doesn't matter then.
  if (!value.useful) return { useful: false, reason };
  const { proposer, colleagues, rules } = proposing;
  const { fewest, most } = guests(proposing);
  const title = readLine(value.title, LONGEST_MEETING_TITLE);
  const purpose = readText(value.purpose, LONGEST_PURPOSE);
  const agenda = readAll(value.agenda, rules.mostAgendaPoints, (one) =>
    readLine(one, LONGEST_AGENDA_POINT),
  );
  const invited = readAll(
    value.colleagues,
    most,
    (name) => colleagues.find(({ displayName }) => displayName === name)?.id,
  );
  if (
    !title ||
    !purpose ||
    !agenda?.length ||
    !invited ||
    invited.length < fewest ||
    new Set(invited).size !== invited.length
  ) {
    return undefined;
  }
  const participants = [proposer.id, ...invited];
  return { useful: true, reason, title, purpose, agenda, participants };
}
