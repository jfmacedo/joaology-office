import { isAiProblem, type AiProblem } from './ai.ts';
import type { ChatLanguage } from './chat.ts';

/**
 * `GET` lists the tasks and `POST` adds one. Below it, by the task's ID:
 * `GET` and `PATCH` on the address itself, `POST` on /start and /cancel.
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
 * restart has interrupted it.
 */
const TRANSITIONS: Readonly<Record<TaskState, readonly TaskState[]>> = {
  draft: ['queued', 'cancelled'],
  queued: ['running', 'waiting_input', 'cancelled'],
  running: ['completed', 'failed', 'cancelled', 'waiting_input', 'queued'],
  waiting_dependency: ['queued', 'cancelled'],
  waiting_input: ['queued', 'cancelled'],
  awaiting_approval: ['cancelled'],
  completed: [],
  failed: ['queued'],
  cancelled: ['queued'],
};

export const canBecome = (from: TaskState, to: TaskState) =>
  TRANSITIONS[from].includes(to);

/** Whether the CEO can start it, also again. */
export const canStart = (state: TaskState) =>
  state !== 'running' && canBecome(state, 'queued');
export const canCancel = (state: TaskState) => canBecome(state, 'cancelled');
/** What was worked on must stay what the result belongs to. */
export const canEdit = (state: TaskState) =>
  state !== 'running' && state !== 'completed';

/**
 * Why a task has stopped or waits. `cut_off` reached the length limit, and
 * `interrupted` was running when the backend ended.
 */
export type TaskProblem = AiProblem | 'cut_off' | 'interrupted';

export const isTaskProblem = (value: unknown): value is TaskProblem =>
  value === 'cut_off' || value === 'interrupted' || isAiProblem(value);

/** What the CEO decides about a task. */
export interface TaskContent {
  title: string;
  /** Can be empty. */
  description: string;
  assigneeId: string;
  priority: Priority;
  /** Milliseconds since 1970, so it is the same moment in every time zone. */
  dueAt: number | null;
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
    value.executions.every(isExecution)
  );
}
