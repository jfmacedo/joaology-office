import { isAiProblem, type AiProblem } from './ai.ts';
import type { ChatLanguage } from './chat.ts';
import {
  isAgentMessage,
  isPlan,
  isPlanState,
  type AgentMessage,
  type Plan,
  type PlanState,
} from './missions.ts';

/**
 * `GET` lists the tasks and `POST` adds one. Below it, by the task's ID:
 * `GET` and `PATCH` on the address itself, `POST` on /start, /cancel and /plan.
 */
export const TASKS_PATH = '/api/tasks';

/** The states of the specification, section 8. Their names are translated. */
export const TASK_STATES = [
  'draft',
  'queued',
  'running',
  'waiting_dependency',
  'waiting_input',
  'awaiting_approval',
  'completed',
  'failed',
  'cancelled',
] as const;
export type TaskState = (typeof TASK_STATES)[number];

export const isFinished = (state: TaskState) =>
  state === 'completed' || state === 'failed' || state === 'cancelled';

export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Characters in the texts of a task. */
export const LONGEST_TITLE = 120;
export const LONGEST_DESCRIPTION = 4_000;

/**
 * Every allowed change of state. Nothing leaves `completed`, and only a
 * running task gets there. A running task goes back to `queued` only when a
 * restart has interrupted it. A task that was planned with the team waits for
 * its parts, and for the CEO when none of them goes on by itself. A part waits
 * in the same way for the other parts whose results it needs.
 */
const TRANSITIONS: Readonly<Record<TaskState, readonly TaskState[]>> = {
  draft: ['queued', 'cancelled'],
  queued: ['running', 'waiting_input', 'cancelled'],
  running: ['completed', 'failed', 'cancelled', 'waiting_input', 'queued'],
  waiting_dependency: ['queued', 'waiting_input', 'cancelled'],
  waiting_input: ['queued', 'waiting_dependency', 'cancelled'],
  awaiting_approval: ['cancelled'],
  completed: [],
  failed: ['queued', 'waiting_dependency'],
  cancelled: ['queued', 'waiting_dependency'],
};

export const canBecome = (from: TaskState, to: TaskState) =>
  TRANSITIONS[from].includes(to);

/** Its work is divided among others, so it isn't done a second time. */
const isDivided = ({ plan }: Pick<Task, 'plan'>) => plan === 'accepted';

/** Whether the CEO can start it, also again. */
export const canStart = (task: Pick<Task, 'state' | 'plan'>) =>
  task.state !== 'running' &&
  task.state !== 'waiting_dependency' &&
  !isDivided(task) &&
  canBecome(task.state, 'queued');
export const canCancel = (state: TaskState) => canBecome(state, 'cancelled');
/** What was worked on must stay what the result belongs to. */
export const canEdit = (task: Pick<Task, 'state' | 'plan'>) =>
  task.state !== 'running' && task.state !== 'completed' && !isDivided(task);

/**
 * Why a task has stopped or waits. `cut_off` reached the length limit, and
 * `interrupted` was running when the backend ended. With `invalid_plan` the
 * model has suggested something that can't be used. The others are for parts:
 * one that they need has stopped (`dependency`), nobody may give this employee
 * the work any more (`not_allowed`), or a needed result can't be given: a memory
 * behind it was deleted or taken away from this employee (`memory_revoked`), it
 * looks like a secret (`not_shared`), or it is damaged (`unreadable`).
 */
export type TaskProblem =
  | AiProblem
  | 'cut_off'
  | 'interrupted'
  | 'invalid_plan'
  | 'dependency'
  | 'not_allowed'
  | 'memory_revoked'
  | 'not_shared'
  | 'unreadable';

export const isTaskProblem = (value: unknown): value is TaskProblem =>
  value === 'cut_off' ||
  value === 'interrupted' ||
  value === 'invalid_plan' ||
  value === 'dependency' ||
  value === 'not_allowed' ||
  value === 'memory_revoked' ||
  value === 'not_shared' ||
  value === 'unreadable' ||
  isAiProblem(value);

/** What the CEO decides about a task. */
export interface TaskContent {
  title: string;
  /** Can be empty. */
  description: string;
  assigneeId: string;
  priority: Priority;
  /** Milliseconds since 1970, so it is the same moment in every time zone. */
  dueAt: number | null;
  /** The employee first suggests how to divide it among the team. */
  coordinate?: boolean;
}

/** `id` comes from the page, so that sending it twice adds one task. */
export interface NewTask extends TaskContent {
  id: string;
  /** For the answer, if the text of the task doesn't show another one. */
  language: ChatLanguage;
  /** Otherwise it is saved as a draft. */
  start: boolean;
}

/** `version` is the one that the CEO has seen. */
export type TaskChange = { version: number } & Partial<TaskContent>;

export interface Task extends TaskContent {
  id: string;
  state: TaskState;
  /** Counts the changes. The higher one is newer. */
  version: number;
  problem?: TaskProblem;
  /** What became of the latest plan. */
  plan?: PlanState;
  /** Only for a part of another task, whose words come from a model. */
  part?: {
    parentId: string;
    /** The task of the CEO with which all of it began. */
    missionId: string;
    /** 1 for a part of that task, 2 for a part of a part. */
    depth: number;
    /** The parts of the same plan that must be completed first. */
    needs?: readonly string[];
  };
  /** Made of an action item of this meeting, whose words come from a model. */
  meetingId?: string;
  createdAt: number;
  updatedAt: number;
}

export const EXECUTION_STATES = [
  'running',
  'completed',
  'failed',
  'cancelled',
  'interrupted',
] as const;
export type ExecutionState = (typeof EXECUTION_STATES)[number];

/** One attempt. Every one is kept. */
export interface TaskExecution {
  attempt: number;
  /** Who worked on it, also if the task belongs to somebody else now. */
  agentId: string;
  state: ExecutionState;
  startedAt: number;
  endedAt?: number;
  problem?: TaskProblem;
  /** Untrusted text of a model. Not complete unless the state says so. */
  result?: string;
  model?: string;
  /** Invented by the mock for tests. Must always be labelled. */
  simulated?: boolean;
}

export interface TaskDetails {
  task: Task;
  /** The newest first. */
  executions: readonly TaskExecution[];
  plan?: Plan;
  /** The tasks that came from its accepted plan. */
  parts?: readonly Task[];
  /** What colleagues have contributed to the latest attempt. */
  messages?: readonly AgentMessage[];
}

export const isOverdue = (
  { dueAt, state }: Pick<Task, 'dueAt' | 'state'>,
  now: number,
) =>
  dueAt !== null &&
  dueAt < now &&
  state !== 'completed' &&
  state !== 'cancelled';

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

/** Validates untrusted data before it is used. */
export function isTask(value: unknown): value is Task {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    typeof value.assigneeId === 'string' &&
    PRIORITIES.some((one) => one === value.priority) &&
    (value.dueAt === null || typeof value.dueAt === 'number') &&
    TASK_STATES.some((one) => one === value.state) &&
    typeof value.version === 'number' &&
    (value.problem === undefined || isTaskProblem(value.problem)) &&
    isOptional(value.coordinate, 'boolean') &&
    (value.plan === undefined || isPlanState(value.plan)) &&
    (value.part === undefined ||
      (isObject(value.part) &&
        typeof value.part.parentId === 'string' &&
        typeof value.part.missionId === 'string' &&
        typeof value.part.depth === 'number' &&
        (value.part.needs === undefined ||
          (Array.isArray(value.part.needs) &&
            value.part.needs.every((one) => typeof one === 'string'))))) &&
    isOptional(value.meetingId, 'string') &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number'
  );
}

export function isTaskList(value: unknown): value is { tasks: Task[] } {
  return (
    isObject(value) && Array.isArray(value.tasks) && value.tasks.every(isTask)
  );
}

const isOptional = (value: unknown, type: 'string' | 'number' | 'boolean') =>
  value === undefined || typeof value === type;

function isExecution(value: unknown): value is TaskExecution {
  return (
    isObject(value) &&
    typeof value.attempt === 'number' &&
    typeof value.agentId === 'string' &&
    EXECUTION_STATES.some((one) => one === value.state) &&
    typeof value.startedAt === 'number' &&
    isOptional(value.endedAt, 'number') &&
    (value.problem === undefined || isTaskProblem(value.problem)) &&
    isOptional(value.result, 'string') &&
    isOptional(value.model, 'string') &&
    isOptional(value.simulated, 'boolean')
  );
}

export function isTaskDetails(value: unknown): value is TaskDetails {
  return (
    isObject(value) &&
    isTask(value.task) &&
    Array.isArray(value.executions) &&
    value.executions.every(isExecution) &&
    (value.plan === undefined || isPlan(value.plan)) &&
    (value.parts === undefined ||
      (Array.isArray(value.parts) && value.parts.every(isTask))) &&
    (value.messages === undefined ||
      (Array.isArray(value.messages) && value.messages.every(isAgentMessage)))
  );
}
