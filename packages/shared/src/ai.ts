/** What the office's AI can do now. Needs a session. */
export const AI_STATUS_PATH = '/api/ai';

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
