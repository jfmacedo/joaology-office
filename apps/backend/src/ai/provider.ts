import type { AiProblem } from '@office/shared';

export class AiError extends Error {
  readonly problem: AiProblem;

  constructor(problem: AiProblem) {
    super(`AI: ${problem}`);
    this.name = 'AiError';
    this.problem = problem;
  }
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiRequest {
  /** The provider's own name for the model. */
  model: string;
  messages: readonly AiMessage[];
  maxTokens: number;
  /**
   * The answer should be JSON of this form, as a JSON schema. It only helps
   * the model: whoever asks must still check the answer.
   */
  schema?: Readonly<Record<string, unknown>>;
}

/** Untrusted text. Only the gateway may turn it into an action. */
export interface AiAnswer {
  text: string;
  /** False if it stopped at the token limit. */
  complete: boolean;
  promptTokens: number;
  outputTokens: number;
  loadMs: number;
  promptMs: number;
  outputMs: number;
}

export interface AiModelInfo {
  version: string;
  /** Identifies the exact model file. */
  digest: string;
}

/**
 * Something that runs models. A new one, local or not, only has to implement
 * this. Both functions reject with an AiError, or with any error once the
 * signal is aborted.
 */
export interface AiProvider {
  /** Its name for people, such as Ollama. */
  service: string;
  /** It runs on this computer, so prompts don't leave it. */
  local: boolean;
  /** Its answers are invented. */
  simulated: boolean;
  check(model: string, signal: AbortSignal): Promise<AiModelInfo>;
  generate(
    request: AiRequest,
    signal: AbortSignal,
    onText?: (text: string) => void,
  ): Promise<AiAnswer>;
}
