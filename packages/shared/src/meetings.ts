import { isAiProblem, type AiProblem } from './ai.ts';
import type { ChatLanguage } from './chat.ts';

/**
 * `GET` lists the meetings with their limits, `POST` adds one. Below one of
 * them: `GET`, `PATCH`, and `POST` on /start, /stop, /finish, /cancel and
 * /tasks. All need a session.
 */
export const MEETINGS_PATH = '/api/meetings';

/** `POST` asks the employee of a task whether a meeting would help. */
export const PROPOSE_PATH = '/propose';

/**
 * `waiting` has stopped and goes on only when the CEO says so. A meeting is
 * `completed` only with its minutes.
 */
export const MEETING_STATES = [
  'draft',
  'running',
  'waiting',
  'completed',
  'cancelled',
] as const;
export type MeetingState = (typeof MEETING_STATES)[number];

/** Characters in the texts that the CEO writes for a meeting. */
export const LONGEST_MEETING_TITLE = 120;
export const LONGEST_PURPOSE = 1_000;
export const LONGEST_AGENDA_POINT = 200;

/**
 * Every limit that a page has to know. The backend decides about them, so that
 * they can differ for a more capable AI provider.
 */
export interface MeetingLimits {
  fewestParticipants: number;
  mostParticipants: number;
  /** Contributions of all participants together. */
  mostTurns: number;
  mostAgendaPoints: number;
  /** Meetings that go on at the same time. */
  mostRunning: number;
}

/** Everyone speaks equally often, and at least once. */
export const turnsFor = (
  participants: number,
  { mostTurns }: Pick<MeetingLimits, 'mostTurns'>,
): number =>
  participants > 0
    ? Math.max(1, Math.floor(mostTurns / participants)) * participants
    : 0;

/**
 * Why a meeting waits. `cut_off` and `invalid_minutes` are about the minutes.
 * Somebody can't take part any more (`not_allowed`), a memory that was used was
 * deleted or taken away from a participant (`memory_revoked`), a text looks
 * like a secret (`not_shared`), or an earlier one is damaged (`unreadable`).
 */
const OWN_PROBLEMS = [
  'cut_off',
  'interrupted',
  'invalid_minutes',
  'not_allowed',
  'memory_revoked',
  'not_shared',
  'unreadable',
] as const;
export type MeetingProblem = AiProblem | (typeof OWN_PROBLEMS)[number];

export const isMeetingProblem = (value: unknown): value is MeetingProblem =>
  OWN_PROBLEMS.some((one) => one === value) || isAiProblem(value);

/** What the CEO decides before a meeting starts. */
export interface MeetingContent {
  title: string;
  purpose: string;
  agenda: readonly string[];
  /** In the order in which they speak. The first one leads. */
  participants: readonly string[];
  /** The participants get its title and description, and nothing else. */
  taskId: string | null;
}

/** `id` comes from the page, so that sending it twice adds one meeting. */
export interface NewMeeting extends MeetingContent {
  id: string;
  language: ChatLanguage;
}

/** `version` is the one that the CEO has seen. */
export type MeetingChange = { version: number } & Partial<MeetingContent>;

export interface ProposalRequest {
  /** Of the meeting that may come of it. */
  id: string;
  taskId: string;
  language: ChatLanguage;
}

export interface Meeting extends MeetingContent {
  id: string;
  state: MeetingState;
  version: number;
  problem?: MeetingProblem;
  /** An employee has suggested it, and why. Untrusted text of a model. */
  proposal?: { agentId: string; reason: string };
  /** Contributions until now, and how many there will be at most. */
  spoken: number;
  turns: number;
  /** Nobody speaks any more, and only the minutes are missing. */
  closing: boolean;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  endedAt?: number;
}

/** Said by one participant. Untrusted text of a model. */
export interface Contribution {
  /** From 1. The minutes refer to it. */
  number: number;
  agentId: string;
  /** Exactly what the others are given. */
  text: string;
  /** Not all of it. Marks in the text say where and why. */
  shortened: boolean;
  model: string;
  /** Invented by the mock for tests. Must always be labelled. */
  simulated: boolean;
  at: number;
}

/** With the numbers of the contributions that it is based on. */
export interface MinuteEntry {
  text: string;
  from: readonly number[];
}

/** A suggestion. It becomes a task only if the CEO chooses it. */
export interface ActionItem {
  /** Its number in the minutes, from 0. */
  position: number;
  assigneeId: string;
  title: string;
  description: string;
  from: readonly number[];
  /** The task that was made of it. */
  taskId?: string;
}

/** Written by the leader. Untrusted text of a model. */
export interface Minutes {
  summary: string;
  decisions: readonly MinuteEntry[];
  questions: readonly MinuteEntry[];
  actions: readonly ActionItem[];
  /** Who wrote them. */
  agentId: string;
  model: string;
  simulated: boolean;
  at: number;
}

export interface MeetingDetails {
  meeting: Meeting;
  contributions: readonly Contribution[];
  minutes?: Minutes;
}

export interface MeetingList {
  /** The newest first. */
  meetings: readonly Meeting[];
  limits: MeetingLimits;
  /** Who could propose a meeting now, because there is somebody to invite. */
  proposers: readonly string[];
}

/** What came of asking an employee. */
export interface ProposalResult {
  /** Missing if the employee sees no use in a meeting, or with a problem. */
  meeting?: Meeting;
  /** Why no meeting is needed. */
  reason?: string;
  problem?: AiProblem | 'invalid_proposal';
}

export const canStartMeeting = ({ state }: Pick<Meeting, 'state'>) =>
  state === 'draft' || state === 'waiting';
export const canCancelMeeting = ({ state }: Pick<Meeting, 'state'>) =>
  state === 'draft' || state === 'waiting' || state === 'running';
/** Leave out who has not spoken yet, and go on with the minutes. */
export const canFinishMeeting = ({
  state,
  closing,
  spoken,
}: Pick<Meeting, 'state' | 'closing' | 'spoken'>) =>
  (state === 'running' || state === 'waiting') && !closing && spoken > 0;

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;

const areTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

const areNumbers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'number');

const isMaybe = (value: unknown, type: 'string' | 'number') =>
  value === undefined || typeof value === type;

/** Validates untrusted data before it is used. */
export const isMeeting = (value: unknown): value is Meeting =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.title === 'string' &&
  typeof value.purpose === 'string' &&
  areTexts(value.agenda) &&
  areTexts(value.participants) &&
  (value.taskId === null || typeof value.taskId === 'string') &&
  MEETING_STATES.some((one) => one === value.state) &&
  typeof value.version === 'number' &&
  (value.problem === undefined || isMeetingProblem(value.problem)) &&
  (value.proposal === undefined ||
    (isObject(value.proposal) &&
      typeof value.proposal.agentId === 'string' &&
      typeof value.proposal.reason === 'string')) &&
  typeof value.spoken === 'number' &&
  typeof value.turns === 'number' &&
  typeof value.closing === 'boolean' &&
  typeof value.createdAt === 'number' &&
  typeof value.updatedAt === 'number' &&
  isMaybe(value.startedAt, 'number') &&
  isMaybe(value.endedAt, 'number');

const isContribution = (value: unknown): value is Contribution =>
  isObject(value) &&
  typeof value.number === 'number' &&
  typeof value.agentId === 'string' &&
  typeof value.text === 'string' &&
  typeof value.shortened === 'boolean' &&
  typeof value.model === 'string' &&
  typeof value.simulated === 'boolean' &&
  typeof value.at === 'number';

const isEntry = (value: unknown): value is MinuteEntry =>
  isObject(value) && typeof value.text === 'string' && areNumbers(value.from);

const isAction = (value: unknown): value is ActionItem =>
  isObject(value) &&
  typeof value.position === 'number' &&
  typeof value.assigneeId === 'string' &&
  typeof value.title === 'string' &&
  typeof value.description === 'string' &&
  areNumbers(value.from) &&
  isMaybe(value.taskId, 'string');

const isMinutes = (value: unknown): value is Minutes =>
  isObject(value) &&
  typeof value.summary === 'string' &&
  Array.isArray(value.decisions) &&
  value.decisions.every(isEntry) &&
  Array.isArray(value.questions) &&
  value.questions.every(isEntry) &&
  Array.isArray(value.actions) &&
  value.actions.every(isAction) &&
  typeof value.agentId === 'string' &&
  typeof value.model === 'string' &&
  typeof value.simulated === 'boolean' &&
  typeof value.at === 'number';

export const isMeetingDetails = (value: unknown): value is MeetingDetails =>
  isObject(value) &&
  isMeeting(value.meeting) &&
  Array.isArray(value.contributions) &&
  value.contributions.every(isContribution) &&
  (value.minutes === undefined || isMinutes(value.minutes));

const LIMITS = [
  'fewestParticipants',
  'mostParticipants',
  'mostTurns',
  'mostAgendaPoints',
  'mostRunning',
] as const satisfies readonly (keyof MeetingLimits)[];

export const isMeetingList = (value: unknown): value is MeetingList => {
  if (!isObject(value)) return false;
  const { meetings, limits, proposers } = value;
  return (
    Array.isArray(meetings) &&
    meetings.every(isMeeting) &&
    isObject(limits) &&
    LIMITS.every((name) => Number.isSafeInteger(limits[name])) &&
    areTexts(proposers)
  );
};

export const isProposalResult = (value: unknown): value is ProposalResult =>
  isObject(value) &&
  (value.meeting === undefined || isMeeting(value.meeting)) &&
  isMaybe(value.reason, 'string') &&
  (value.problem === undefined ||
    value.problem === 'invalid_proposal' ||
    isAiProblem(value.problem));
