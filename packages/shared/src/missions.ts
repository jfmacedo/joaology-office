/** Below a task: `POST` on /plan/accept and /plan/reject. */
export const PLAN_PATH = '/plan';

/** `GET` says which employees can plan with whom. */
export const DELEGATES_PATH = '/delegates';

/**
 * What became of a plan. `incomplete` has only questions for the CEO, and
 * `replaced` was for an earlier version of the task.
 */
export const PLAN_STATES = [
  'proposed',
  'incomplete',
  'accepted',
  'rejected',
  'replaced',
] as const;
export type PlanState = (typeof PLAN_STATES)[number];

/** Characters of what one employee is asked to do in a plan. */
export const LONGEST_PART = 1_000;

/** A suggestion of a model. It becomes a task only if the CEO accepts it. */
export interface PlanPart {
  /** Its number in the plan, from 0. */
  position: number;
  assigneeId: string;
  title: string;
  description: string;
  /** The positions of the parts whose results it needs first. */
  needs?: readonly number[];
}

export interface Plan {
  id: string;
  state: PlanState;
  parts: readonly PlanPart[];
  /** What the employee needs to know, or has assumed. */
  questions: readonly string[];
  createdAt: number;
}

/** Exactly these parts of exactly this plan. */
export interface PlanAcceptance {
  planId: string;
  parts: readonly number[];
}

/**
 * What an employee was given from a colleague's finished part, exactly as it
 * was given. Untrusted text of a model.
 */
export interface AgentMessage {
  fromTaskId: string;
  /** Who wrote it. */
  fromAgentId: string;
  text: string;
  /** Not all of the result. Marks in the text say where and why. */
  shortened?: boolean;
  model?: string;
  simulated?: boolean;
  at: number;
}

/** Whom an employee may give parts of a task, as the backend allows it now. */
export interface Delegates {
  agentId: string;
  to: readonly string[];
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null;

const areTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

export const isPlanState = (value: unknown): value is PlanState =>
  PLAN_STATES.some((one) => one === value);

const isPart = (value: unknown): value is PlanPart =>
  isObject(value) &&
  typeof value.position === 'number' &&
  typeof value.assigneeId === 'string' &&
  typeof value.title === 'string' &&
  typeof value.description === 'string' &&
  (value.needs === undefined ||
    (Array.isArray(value.needs) &&
      value.needs.every((one) => typeof one === 'number')));

/** Validates untrusted data before it is used. */
export const isPlan = (value: unknown): value is Plan =>
  isObject(value) &&
  typeof value.id === 'string' &&
  isPlanState(value.state) &&
  Array.isArray(value.parts) &&
  value.parts.every(isPart) &&
  areTexts(value.questions) &&
  typeof value.createdAt === 'number';

const isMaybe = (value: unknown, type: 'string' | 'boolean') =>
  value === undefined || typeof value === type;

export const isAgentMessage = (value: unknown): value is AgentMessage =>
  isObject(value) &&
  typeof value.fromTaskId === 'string' &&
  typeof value.fromAgentId === 'string' &&
  typeof value.text === 'string' &&
  isMaybe(value.shortened, 'boolean') &&
  isMaybe(value.model, 'string') &&
  isMaybe(value.simulated, 'boolean') &&
  typeof value.at === 'number';

export const isDelegatesList = (
  value: unknown,
): value is { delegates: Delegates[] } =>
  isObject(value) &&
  Array.isArray(value.delegates) &&
  value.delegates.every(
    (one) =>
      isObject(one) && typeof one.agentId === 'string' && areTexts(one.to),
  );
