import {
  responsibilitiesIn,
  LONGEST_PART,
  LONGEST_TITLE,
  type AgentProfile,
  type ChatLanguage,
  type PlanPart,
} from '@office/shared';
import { longDate } from '../agents/dates.ts';
import type { OwnLanguage } from '../agents/instructions.ts';
import { languageOf } from '../agents/language.ts';
import type { AiMessage, AiRequest } from '../ai/provider.ts';
import { withMemories } from '../memories/prompt.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import { canBeOrdered } from './dependencies.ts';
import type { DelegationRules } from './rules.ts';

const LONGEST_QUESTION = 300;

/** What a model has suggested, after every check. */
export interface PlanContent {
  parts: readonly PlanPart[];
  questions: readonly string[];
}

interface PlanningOptions {
  coordinator: AgentProfile;
  /** Everyone who may get a part. */
  candidates: readonly AgentProfile[];
  /** How many more parts this mission can have. */
  room: number;
  limits: Pick<
    DelegationRules,
    'mostPartsAtOnce' | 'mostQuestions' | 'mostNeeds'
  >;
}

/** How many parts this plan can have. */
const mostParts = ({
  room,
  limits,
}: Pick<PlanningOptions, 'room' | 'limits'>) =>
  Math.min(room, limits.mostPartsAtOnce);

/**
 * The names that a model reads. With `needs`, a small one wrote the euros that
 * a part needs.
 */
const PART_FIELDS = [
  'number',
  'employee',
  'title',
  'description',
  'uses_results_of',
];

/** The form of the answer. It helps the model and proves nothing. */
export const planSchema = (
  planning: PlanningOptions,
): NonNullable<AiRequest['schema']> => {
  const text = { type: 'string' };
  const numbers = Array.from(
    { length: mostParts(planning) },
    (_, index) => index + 1,
  );
  return {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        items: text,
        maxItems: planning.limits.mostQuestions,
      },
      parts: {
        type: 'array',
        maxItems: mostParts(planning),
        items: {
          type: 'object',
          properties: {
            number: { type: 'integer', enum: numbers },
            // Unique in the office, and easier for a small model than an ID.
            employee: {
              type: 'string',
              enum: planning.candidates.map(({ displayName }) => displayName),
            },
            title: text,
            description: text,
            uses_results_of: {
              type: 'array',
              items: { type: 'integer', enum: numbers },
              maxItems: planning.limits.mostNeeds,
            },
          },
          required: PART_FIELDS,
          additionalProperties: false,
        },
      },
    },
    required: ['questions', 'parts'],
    additionalProperties: false,
  };
};

/** Asks for a plan. The words of the task are material, like everything else. */
export function planMessages(
  planning: PlanningOptions,
  text: string,
  language: ChatLanguage,
  memories: readonly { text: string }[],
  today = new Date(),
): AiMessage[] {
  const { coordinator, candidates } = planning;
  const usual: OwnLanguage = language === 'pt-BR' ? 'pt' : 'en';
  const spoken = languageOf(text) ?? usual;
  const own = spoken === 'pt' || spoken === 'en' ? spoken : usual;
  const team = candidates.map(
    (one) =>
      `- ${one.displayName}, ${one.role}: ${responsibilitiesIn(one, 'en').join('; ')}`,
  );
  const { displayName, role } = coordinator;
  return [
    {
      role: 'system',
      content: [
        `You are ${displayName}, ${role}. You divide a task of the CEO into parts for the team. You don't do the task yourself.`,
        'The team:',
        ...team,
        `Use as few parts as possible, at most ${String(mostParts(planning))}. Give each part to the one person whose work it is, and leave out everyone who isn't needed.`,
        'The description is all that this person gets, so repeat every detail, number and date of the task that the part needs, in two or three sentences.',
        'Number the parts from 1. All parts are done at the same time, so uses_results_of is normally empty: []. Only if a person must first read the finished text of another part, for example to translate or summarise it, write the number of that other part there. Never write the own number of the part or an amount.',
        'The team only writes texts. Nobody can look something up, send, book or buy anything, so never ask for that.',
        'Use only details from the task and never invent any. If something is missing but a sensible assumption is possible, plan with it and write it as a question. Only if no useful plan is possible, leave the parts empty and write what you need to know as questions. Otherwise leave the questions empty.',
        `Write titles, descriptions and questions in ${own === 'pt' ? 'Brazilian Portuguese' : 'English'}.`,
        `Today is ${longDate(today, 'en')}.`,
        'Answer only with JSON: {"questions": [""], "parts": [{"number": 1, "employee": "", "title": "", "description": "", "uses_results_of": []}]}',
      ].join('\n'),
    },
    { role: 'user', content: withMemories(text, memories, own) },
  ];
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const hasOnly = (
  value: Record<string, unknown>,
  names: readonly string[],
) =>
  Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name));

/** The text without needless space, or undefined if it can't be used. */
export function readText(value: unknown, longest: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.normalize('NFC').replaceAll('\r\n', '\n').trim();
  // Invisible characters could hide something from the CEO.
  const visible = !/[^\P{C}\t\n]/u.test(text);
  return text && visible && text.length <= longest && !looksLikeSecret(text)
    ? text
    : undefined;
}

/** The parts that one needs, as positions. The model counts from 1. */
function readNeeds(value: unknown, most: number): number[] | undefined {
  if (!Array.isArray(value) || value.length > most) return undefined;
  const needs = (value as unknown[]).map((one) =>
    Number.isSafeInteger(one) ? Number(one) - 1 : -1,
  );
  return needs.toSorted((one, other) => one - other);
}

/** For noticing the same work again. */
export const workOf = ({
  assigneeId,
  title,
}: Pick<PlanPart, 'assigneeId' | 'title'>) =>
  `${assigneeId} ${title.toLowerCase().replaceAll(/[^\p{L}\d]+/gu, ' ')}`.trim();

/** By position, for checking whether all of it can be done. */
export const needsOf = (parts: readonly PlanPart[]) =>
  new Map(parts.map(({ position, needs = [] }) => [position, needs]));

/**
 * Reads what a model has answered, which is untrusted. One mistake makes all
 * of it unusable, because a plan that was changed silently is no longer the
 * one that the model meant or that the CEO believes to see.
 */
export function readPlan(
  answer: string,
  planning: Pick<PlanningOptions, 'candidates' | 'room' | 'limits'>,
  /** What the mission already has. */
  known: readonly Pick<PlanPart, 'assigneeId' | 'title'>[] = [],
): PlanContent | undefined {
  let value: unknown;
  try {
    value = JSON.parse(answer);
  } catch {
    return undefined;
  }
  if (!isObject(value) || !hasOnly(value, ['questions', 'parts'])) {
    return undefined;
  }
  const { questions: asked, parts: suggested } = value;
  if (!Array.isArray(asked) || !Array.isArray(suggested)) return undefined;
  if (asked.length > planning.limits.mostQuestions) return undefined;
  if (suggested.length > mostParts(planning)) return undefined;

  const questions: string[] = [];
  for (const one of asked as unknown[]) {
    // An empty one says nothing, and small models like to write it.
    if (typeof one === 'string' && !one.trim()) continue;
    const question = readText(one, LONGEST_QUESTION);
    if (question === undefined) return undefined;
    questions.push(question);
  }

  const work = new Set(known.map(workOf));
  const parts: PlanPart[] = [];
  for (const one of suggested as unknown[]) {
    if (
      !isObject(one) ||
      !hasOnly(one, PART_FIELDS) ||
      one.number !== parts.length + 1
    ) {
      return undefined;
    }
    const assignee = planning.candidates.find(
      ({ displayName }) => displayName === one.employee,
    );
    const title = readText(one.title, LONGEST_TITLE);
    const description = readText(one.description, LONGEST_PART);
    const needs = readNeeds(one.uses_results_of, planning.limits.mostNeeds);
    if (!assignee || !title || /[\t\n]/.test(title) || !description) {
      return undefined;
    }
    if (!needs) return undefined;
    const position = parts.length;
    const part = {
      position,
      assigneeId: assignee.id,
      title,
      description,
      ...(needs.length > 0 && { needs }),
    };
    if (work.has(workOf(part))) return undefined;
    work.add(workOf(part));
    parts.push(part);
  }
  // Unknown parts and circles.
  if (!canBeOrdered(needsOf(parts))) return undefined;
  return parts.length + questions.length > 0 ? { parts, questions } : undefined;
}

/** For the attempt, which always keeps what was written, and for a file. */
export const planText = (
  { parts, questions }: PlanContent,
  nameOf: (agentId: string) => string,
): string =>
  [
    ...parts.map(
      ({ position, assigneeId, title, description, needs = [] }) =>
        `${String(position + 1)}. ${nameOf(assigneeId)}: ${title}${
          needs.length > 0
            ? ` (← ${needs.map((one) => one + 1).join(', ')})`
            : ''
        }\n${description}`,
    ),
    ...questions.map((question) => `- ${question}`),
  ].join('\n\n');
