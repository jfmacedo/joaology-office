import type { AiProblem, AiStatus } from '@office/shared';
import { createMock } from './mock.ts';
import { createOllama } from './ollama.ts';
import {
  AiError,
  type AiAnswer,
  type AiMessage,
  type AiModelInfo,
  type AiProvider,
} from './provider.ts';
import type { AiSettings, ProviderSettings } from './settings.ts';

const LONGEST_ANSWER_TOKENS = 1024;
/** Reading a full prompt and writing a long answer take minutes here. */
const ANSWER_MS = 5 * 60_000;
const CHECK_MS = 3_000;

export interface AiJob {
  agentId: string;
  /**
   * A model chosen for this one task. It comes from the CEO or the backend,
   * never from the text of a model.
   */
  taskModel?: string;
  messages: readonly AiMessage[];
  maxTokens?: number;
  signal?: AbortSignal;
  onText?: (text: string) => void;
}

export interface AiResult extends AiAnswer {
  provider: string;
  model: string;
  simulated: boolean;
}

function createProvider(settings: ProviderSettings): AiProvider {
  return settings.type === 'ollama' ? createOllama(settings.url) : createMock();
}

/** The choice for the task comes first, then the agent's, then the default. */
export function chooseModel(
  { models, agents, defaultModel }: AiSettings,
  { agentId, taskModel }: Pick<AiJob, 'agentId' | 'taskModel'>,
) {
  const agentModel = Object.hasOwn(agents, agentId)
    ? agents[agentId]
    : undefined;
  const id = taskModel ?? agentModel ?? defaultModel;
  const model = Object.hasOwn(models, id) ? models[id] : undefined;
  if (!model) throw new AiError('model_missing');
  return model;
}

/** Ends the work on time or when asked, and says which of them it was. */
async function limited<T>(
  milliseconds: number,
  outside: AbortSignal | undefined,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let reason: AiProblem = 'failed';
  const stop = (problem: AiProblem) => {
    reason = problem;
    controller.abort();
  };
  const cancel = () => {
    stop('cancelled');
  };
  const timer = setTimeout(stop, milliseconds, 'timeout');
  outside?.addEventListener('abort', cancel, { once: true });
  try {
    if (outside?.aborted) cancel();
    controller.signal.throwIfAborted();
    const result = await work(controller.signal);
    // An answer that arrives after the cancellation doesn't count.
    controller.signal.throwIfAborted();
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw new AiError(reason);
    // Unexpected errors can quote the prompt, so they are not passed on.
    throw error instanceof AiError ? error : new AiError('failed');
  } finally {
    clearTimeout(timer);
    outside?.removeEventListener('abort', cancel);
  }
}

/**
 * The only way to a model. It runs one generation at a time and never tries
 * another model or provider after a problem.
 */
export function createAi(
  settings: AiSettings,
  { answerMs = ANSWER_MS, checkMs = CHECK_MS } = {},
) {
  const providers = new Map(
    Object.entries(settings.providers).map(([id, provider]) => [
      id,
      createProvider(provider),
    ]),
  );
  let busy = false;

  function find(job: Pick<AiJob, 'agentId' | 'taskModel'>) {
    if (!settings.enabled) throw new AiError('disabled');
    const model = chooseModel(settings, job);
    const provider = providers.get(model.provider);
    if (!provider) throw new AiError('unavailable');
    return { provider, model };
  }

  return {
    /** Which exact model would answer, or why none can. */
    async check(
      job: Pick<AiJob, 'agentId' | 'taskModel'>,
    ): Promise<AiModelInfo> {
      const { provider, model } = find(job);
      return limited(checkMs, undefined, (signal) =>
        provider.check(model.name, signal),
      );
    },

    /**
     * The state of the default model, or of the one an agent uses. Generates
     * nothing.
     */
    async status(agentId = ''): Promise<AiStatus> {
      if (!settings.enabled) return { status: 'disabled' };
      const { provider, model } = find({ agentId });
      const about = {
        provider: model.provider,
        service: provider.service,
        local: provider.local,
        model: model.name,
        simulated: provider.simulated,
      };
      try {
        const { version } = await limited(checkMs, undefined, (signal) =>
          provider.check(model.name, signal),
        );
        return { status: 'ready', ...about, version };
      } catch (error) {
        const problem = error instanceof AiError ? error.problem : 'failed';
        return { status: 'problem', problem, ...about };
      }
    },

    /** Rejects with an AiError if there is no complete answer. */
    async generate(job: AiJob): Promise<AiResult> {
      const { provider, model } = find(job);
      // Waiting in line comes with the queue in P12 B.
      if (busy) throw new AiError('busy');
      busy = true;
      try {
        const answer = await limited(answerMs, job.signal, (signal) =>
          provider.generate(
            {
              model: model.name,
              messages: job.messages,
              maxTokens: Math.min(
                job.maxTokens ?? LONGEST_ANSWER_TOKENS,
                LONGEST_ANSWER_TOKENS,
              ),
            },
            signal,
            job.onText,
          ),
        );
        return {
          ...answer,
          provider: model.provider,
          model: model.name,
          simulated: provider.simulated,
        };
      } finally {
        busy = false;
      }
    },
  };
}

export type Ai = ReturnType<typeof createAi>;
