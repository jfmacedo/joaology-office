/** What the office's AI can do now. Needs a session. */
export const AI_STATUS_PATH = '/api/ai';

/** Why there is no answer. Nothing else is tried instead. */
export type AiProblem =
  | 'busy'
  | 'cancelled'
  | 'cloud_model'
  | 'disabled'
  | 'failed'
  | 'model_missing'
  | 'timeout'
  | 'too_long'
  | 'unavailable';

export type AiStatus =
  | { status: 'disabled' }
  | {
      status: 'ready';
      provider: string;
      model: string;
      version: string;
      /** Invented answers, for tests. Must always be labelled. */
      simulated: boolean;
    }
  | {
      status: 'problem';
      problem: AiProblem;
      provider: string;
      model: string;
      simulated: boolean;
    };
