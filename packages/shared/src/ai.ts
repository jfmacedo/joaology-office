/** What the office's AI can do now. Needs a session. */
export const AI_STATUS_PATH = '/api/ai';

/**
 * Which models are used. `GET` shows the choices and what is installed, and
 * `PUT` changes the choices for one employee or for the whole office.
 */
export const AI_SETTINGS_PATH = '/api/ai-settings';

/** What a model is asked for. An employee can have another one for each. */
export const AI_ACTIVITIES = [
  'conversation',
  'task',
  'plan',
  'report',
  'meeting',
  'memory',
] as const;
export type AiActivity = (typeof AI_ACTIVITIES)[number];

/** One exact model. Both names together, because neither says enough alone. */
export interface ModelChoice {
  /** The provider's ID in the settings. */
  provider: string;
  /** The provider's own name for the model. */
  model: string;
}

export interface AgentModels {
  /** Missing if the model of the office counts. */
  model?: ModelChoice;
  /** Only where it differs. */
  activities: Partial<Record<AiActivity, ModelChoice>>;
}

/** A model that can be chosen now. */
export interface AvailableModel {
  name: string;
  /** In bytes. */
  size?: number;
}

export interface ProviderView {
  id: string;
  /** Its name for people, such as Ollama. */
  service: string;
  local: boolean;
  simulated: boolean;
  models: readonly AvailableModel[];
  /** Why the models can't be listed. */
  problem?: AiProblem;
}

export interface AiSettingsView {
  /** A change must name the version that it is based on. */
  version: string;
  enabled: boolean;
  /**
   * Nothing can be changed here. `damaged`: the file has a mistake, so the AI is
   * off. `changed_outside`: it was edited, which counts after a restart.
   */
  problem?: 'damaged' | 'changed_outside';
  defaultModel: ModelChoice;
  agents: Readonly<Record<string, AgentModels>>;
  providers: readonly ProviderView[];
}

/** For one employee everything at once, and for the office one model. */
export type AiSettingsChange = { version: string } & (
  { defaultModel: ModelChoice } | ({ agentId: string } & AgentModels)
);

/** Why there is no answer. Nothing else is tried instead. */
export const AI_PROBLEMS = [
  /** Something behind it was taken away while it was being written. */
  'access_revoked',
  /** This employee already has a request that is not finished. */
  'busy',
  'cancelled',
  'cloud_model',
  'disabled',
  'failed',
  /** It holds words of a file, and the model isn't on this computer. */
  'local_only',
  'model_missing',
  /** Stopped or refused by the emergency pause. */
  'paused',
  'queue_full',
  'timeout',
  'too_long',
  'unavailable',
] as const;
export type AiProblem = (typeof AI_PROBLEMS)[number];

interface AiChoice {
  /** The provider's ID in the settings. */
  provider: string;
  /** Its name for people, such as Ollama. */
  service: string;
  /** Whether it runs on this computer, so that nothing leaves it. */
  local: boolean;
  model: string;
  /** Invented answers, for tests. Must always be labelled. */
  simulated: boolean;
}

export type AiStatus =
  | { status: 'disabled' }
  | ({ status: 'ready'; version: string } & AiChoice)
  | ({ status: 'problem'; problem: AiProblem } & AiChoice);

export function isAiProblem(value: unknown): value is AiProblem {
  return AI_PROBLEMS.some((problem) => problem === value);
}

/** Validates an untrusted response body before it is used. */
export function isAiStatus(value: unknown): value is AiStatus {
  if (typeof value !== 'object' || value === null) return false;
  const status = value as Record<string, unknown>;
  if (status.status === 'disabled') return true;
  return (
    ((status.status === 'ready' && typeof status.version === 'string') ||
      (status.status === 'problem' && isAiProblem(status.problem))) &&
    [status.provider, status.service, status.model].every(
      (text) => typeof text === 'string',
    ) &&
    typeof status.local === 'boolean' &&
    typeof status.simulated === 'boolean'
  );
}

type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isModelChoice = (value: unknown): value is ModelChoice =>
  isObject(value) &&
  Object.keys(value).length === 2 &&
  [value.provider, value.model].every(
    (text) => typeof text === 'string' && text !== '' && text.length <= 200,
  );

export const isSameModel = (
  one: ModelChoice | null | undefined,
  other: ModelChoice | null | undefined,
) => one?.provider === other?.provider && one?.model === other?.model;

export const isAgentModels = (value: unknown): value is AgentModels =>
  isObject(value) &&
  (value.model === undefined || isModelChoice(value.model)) &&
  isObject(value.activities) &&
  Object.entries(value.activities).every(
    ([activity, model]) =>
      AI_ACTIVITIES.some((one) => one === activity) && isModelChoice(model),
  );

const isProviderView = (value: unknown): value is ProviderView =>
  isObject(value) &&
  typeof value.id === 'string' &&
  typeof value.service === 'string' &&
  typeof value.local === 'boolean' &&
  typeof value.simulated === 'boolean' &&
  (value.problem === undefined || isAiProblem(value.problem)) &&
  Array.isArray(value.models) &&
  value.models.every(
    (one: unknown) =>
      isObject(one) &&
      typeof one.name === 'string' &&
      (one.size === undefined || typeof one.size === 'number'),
  );

/** Validates an untrusted response body before it is used. */
export const isAiSettingsView = (value: unknown): value is AiSettingsView =>
  isObject(value) &&
  typeof value.version === 'string' &&
  typeof value.enabled === 'boolean' &&
  (value.problem === undefined ||
    value.problem === 'damaged' ||
    value.problem === 'changed_outside') &&
  isModelChoice(value.defaultModel) &&
  isObject(value.agents) &&
  Object.values(value.agents).every(isAgentModels) &&
  Array.isArray(value.providers) &&
  value.providers.every(isProviderView);

/**
 * The one order for everybody: the task, then this kind of work, then the
 * employee, then the office. Used by the backend to choose, and by the
 * interface to show what would be used.
 */
export const modelFor = (
  { defaultModel, agents }: Pick<AiSettingsView, 'defaultModel' | 'agents'>,
  agentId: string,
  activity: AiActivity,
  taskModel?: ModelChoice | null,
): {
  choice: ModelChoice;
  from: 'task' | 'activity' | 'employee' | 'office';
} => {
  if (taskModel) return { choice: taskModel, from: 'task' };
  const own = Object.hasOwn(agents, agentId) ? agents[agentId] : undefined;
  const special = own?.activities[activity];
  if (special) return { choice: special, from: 'activity' };
  return own?.model
    ? { choice: own.model, from: 'employee' }
    : { choice: defaultModel, from: 'office' };
};
