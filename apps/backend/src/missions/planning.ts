import {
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
  limits: Pick<DelegationRules, 'mostPartsAtOnce' | 'mostQuestions'>;
}

/** How many parts this plan can have. */
const mostParts = ({
  room,
  limits,
}: Pick<PlanningOptions, 'room' | 'limits'>) =>
  Math.min(room, limits.mostPartsAtOnce);

/** The form of the answer. It helps the model and proves nothing. */
export const planSchema = (
  planning: PlanningOptions,
): NonNullable<AiRequest['schema']> => {
  const text = { type: 'string' };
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
            // Unique in the office, and easier for a small model than an ID.
            employee: {
              type: 'string',
              enum: planning.candidates.map(({ displayName }) => displayName),
            },
            title: text,
            description: text,
          },
          required: ['employee', 'title', 'description'],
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
    ({ displayName, role, responsibilities }) =>
      `- ${displayName}, ${role}: ${responsibilities.join('; ')}`,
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
        'Every part must be possible at once and without the other parts. Its description is all that this person gets, so repeat every detail, number and date of the task that the part needs, in two or three sentences.',
        'The team only writes texts. Nobody can look something up, send, book or buy anything, so never ask for that.',
        'Use only details from the task and never invent any. If something is missing but a sensible assumption is possible, plan with it and write it as a question. Only if no useful plan is possible, leave the parts empty and write what you need to know as questions. Otherwise leave the questions empty.',
        `Write titles, descriptions and questions in ${own === 'pt' ? 'Brazilian Portuguese' : 'English'}.`,
        `Today is ${longDate(today, 'en')}.`,
        'Answer only with JSON: {"questions": [""], "parts": [{"employee": "", "title": "", "description": ""}]}',
      ].join('\n'),
    },
    { role: 'user', content: withMemories(text, memories, own) },
  ];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasOnly = (value: Record<string, unknown>, names: readonly string[]) =>
  Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name));

/** The text without needless space, or undefined if it can't be used. */
function readText(value: unknown, longest: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.normalize('NFC').replaceAll('\r\n', '\n').trim();
  // Invisible characters could hide something from the CEO.
  const visible = !/[^\P{C}\t\n]/u.test(text);
  return text && visible && text.length <= longest && !looksLikeSecret(text)
    ? text
    : undefined;
}

/** For noticing the same work again. */
const workOf = ({
  assigneeId,
  title,
}: Pick<PlanPart, 'assigneeId' | 'title'>) =>
  `${assigneeId} ${title.toLowerCase().replaceAll(/[^\p{L}\d]+/gu, ' ')}`.trim();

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
    if (!isObject(one) || !hasOnly(one, ['employee', 'title', 'description'])) {
      return undefined;
    }
    const assignee = planning.candidates.find(
      ({ displayName }) => displayName === one.employee,
    );
    const title = readText(one.title, LONGEST_TITLE);
    const description = readText(one.description, LONGEST_PART);
    if (!assignee || !title || /[\t\n]/.test(title) || !description) {
      return undefined;
    }
    const position = parts.length;
    const part = { position, assigneeId: assignee.id, title, description };
    if (work.has(workOf(part))) return undefined;
    work.add(workOf(part));
    parts.push(part);
  }
  return parts.length + questions.length > 0 ? { parts, questions } : undefined;
}

/** For the attempt, which always keeps what was written, and for a file. */
export const planText = (
  { parts, questions }: PlanContent,
  nameOf: (agentId: string) => string,
): string =>
  [
    ...parts.map(
      ({ position, assigneeId, title, description }) =>
        `${String(position + 1)}. ${nameOf(assigneeId)}: ${title}\n${description}`,
    ),
    ...questions.map((question) => `- ${question}`),
  ].join('\n\n');
