import type {
  AiActivity,
  AiProblem,
  AiStatus,
  AvailableModel,
  ModelChoice,
} from '@office/shared';
import { createMock } from './mock.ts';
import { createOllama } from './ollama.ts';
import { createQueue, type Lane } from './queue.ts';
import {
  AiError,
  type AiAnswer,
  type AiMessage,
  type AiModelInfo,
  type AiProvider,
  type AiRequest,
  type Origin,
} from './provider.ts';
import type {
  AiSettings,
  ModelSettings,
  ProviderSettings,
} from './settings.ts';

const LONGEST_ANSWER_TOKENS = 1024;
/** Reading a full prompt and writing a long answer take minutes here. */
const ANSWER_MS = 5 * 60_000;
const CHECK_MS = 3_000;

export interface AiJob {
  agentId: string;
  /** What the model is asked for, because an employee can have several. */
  activity: AiActivity;
  /** If this is a task, and not a message. */
  taskId?: string;
  /** If this is a message in a conversation. */
  conversationId?: string;
  /** If this is said in a meeting, or about one. */
  meetingId?: string;
  /**
   * A model chosen for this one task. It comes from the CEO or the backend,
   * never from the text of a model.
   */
  taskModel?: ModelChoice | null | undefined;
  messages: readonly AiMessage[];
  maxTokens?: number;
  /** The form of the answer. See the provider. */
  schema?: AiRequest['schema'];
  signal?: AbortSignal;
  /** It has to wait for others. */
  onQueued?: () => void;
  /**
   * It has left the queue, and the model is asked now. What was prepared can be
   * outdated by then, so this may return the messages as they have to be now.
   * Whoever keeps a record saves `origin` here, so that a failure has it too.
   */
  onStart?: (origin: Origin) => readonly AiMessage[] | undefined;
  onText?: (text: string) => void;
  /**
   * Whether words of a file can be in the messages, also through an earlier
   * answer. Asked after `onStart`. Then only a model on this computer gets them.
   */
  holdsFiles?: () => boolean;
}

export interface AiResult extends AiAnswer, Origin {}

type Chooser = Pick<AiJob, 'agentId' | 'activity' | 'taskModel'>;

function createProvider(settings: ProviderSettings): AiProvider {
  return settings.type === 'ollama' ? createOllama(settings.url) : createMock();
}

/**
 * All local providers share one lane with one place, however many there are,
 * because they share the memory and the processor. Any other provider gets a
 * lane of its own, as wide as the settings say.
 */
export function laneOf(id: string, settings: ProviderSettings): Lane {
  return settings.type === 'ollama'
    ? { id: 'this-computer', limit: 1 }
    : { id: `provider-${id}`, limit: settings.parallel ?? 1 };
}

const ownEntry = <T>(entries: Readonly<Record<string, T>>, id: string) =>
  Object.hasOwn(entries, id) ? entries[id] : undefined;

/**
 * The choice for the task comes first, then the agent's for this kind of work,
 * then the agent's, then the default. If the first of them can't be used, that
 * is a problem, and the next one is never tried.
 */
export function chooseModel(
  settings: AiSettings,
  { agentId, activity, taskModel }: Chooser,
): ModelSettings {
  const { models, agents, activities, defaultModel } = settings;
  if (taskModel) {
    const { provider, model } = taskModel;
    if (!ownEntry(settings.providers, provider)) {
      throw new AiError('model_missing');
    }
    return { provider, name: model };
  }
  const id =
    ownEntry(activities, agentId)?.[activity] ??
    ownEntry(agents, agentId) ??
    defaultModel;
  const model = ownEntry(models, id);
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
    const why: unknown = outside?.reason;
    stop(why instanceof AiError ? why.problem : 'cancelled');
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
 * The only way to a model, so nothing can pass the queue. It never tries
 * another model or provider after a problem.
 */
export function createAi(
  initial: AiSettings,
  { answerMs = ANSWER_MS, checkMs = CHECK_MS } = {},
) {
  let settings = initial;
  const providers = new Map(
    Object.entries(initial.providers).map(([id, provider]) => [
      id,
      { ...createProvider(provider), lane: laneOf(id, provider) },
    ]),
  );
  const queue = createQueue();

  function find(job: Chooser) {
    if (!settings.enabled) throw new AiError('disabled');
    const model = chooseModel(settings, job);
    const provider = providers.get(model.provider);
    if (!provider) throw new AiError('unavailable');
    const origin: Origin = {
      provider: model.provider,
      model: model.name,
      simulated: provider.simulated,
    };
    return { provider, model, origin };
  }

  return {
    /** Who waits and who is answered now. */
    queue: queue.entries,
    onQueueChange: queue.onChange,
    /** For the emergency pause. Applies to every provider. */
    pause: queue.pause,
    stops: queue.stops,
    resume: queue.resume,

    settings: () => settings,
    /**
     * Another choice of models, for every request from now on. One that waits
     * or runs keeps the model that was chosen for it. The providers stay.
     */
    choose(
      next: Pick<
        AiSettings,
        'models' | 'defaultModel' | 'agents' | 'activities'
      >,
    ) {
      const { models, defaultModel, agents, activities } = next;
      settings = { ...settings, models, defaultModel, agents, activities };
    },

    /** The models of every provider that can be chosen now. */
    list: () =>
      Promise.all(
        [...providers].map(async ([id, provider]) => {
          const { service, local, simulated } = provider;
          const about = { id, service, local, simulated };
          try {
            const models = await limited(checkMs, undefined, (signal) =>
              provider.list(signal),
            );
            return { ...about, models };
          } catch (error) {
            const problem = error instanceof AiError ? error.problem : 'failed';
            const models: readonly AvailableModel[] = [];
            return { ...about, models, problem };
          }
        }),
      ),

    /** Which exact model would answer, or why none can. */
    async check(job: Chooser): Promise<AiModelInfo> {
      const { provider, model } = find(job);
      return limited(checkMs, undefined, (signal) =>
        provider.check(model.name, signal),
      );
    },

    /**
     * The state of the default model, or of the one with which an agent talks.
     * Generates nothing.
     */
    async status(agentId = ''): Promise<AiStatus> {
      if (!settings.enabled) return { status: 'disabled' };
      const { provider, model } = find({ agentId, activity: 'conversation' });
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

    /**
     * Waits for its turn, then asks the model. Waiting doesn't count towards
     * the time limit. Rejects with an AiError if there is no complete answer.
     */
    async generate(job: AiJob): Promise<AiResult> {
      const { provider, model, origin } = find(job);
      const { agentId, activity, taskId, conversationId, meetingId, signal } =
        job;
      const { onQueued, onText } = job;
      let { messages } = job;
      try {
        return await queue.run(
          {
            agentId,
            taskId,
            conversationId,
            meetingId,
            memory: activity === 'memory',
            lane: provider.lane,
            signal,
            onQueued,
            onStart: () => {
              messages = job.onStart?.(origin) ?? messages;
            },
          },
          async (onWriting, stopping) => {
            // Never a model without what the employee has to know.
            if (!stopping.aborted && messages.length === 0) {
              throw new AiError('failed');
            }
            if (!provider.local && job.holdsFiles?.()) {
              throw new AiError('local_only');
            }
            const answer = await limited(answerMs, stopping, (ownSignal) =>
              provider.generate(
                {
                  model: model.name,
                  messages,
                  maxTokens: Math.min(
                    job.maxTokens ?? LONGEST_ANSWER_TOKENS,
                    LONGEST_ANSWER_TOKENS,
                  ),
                  ...(job.schema && { schema: job.schema }),
                },
                ownSignal,
                (text) => {
                  // Late text of a stopped answer doesn't count.
                  if (ownSignal.aborted) return;
                  onWriting();
                  onText?.(text);
                },
              ),
            );
            return { ...answer, ...origin };
          },
        );
      } catch (error) {
        const known = error instanceof AiError ? error.problem : 'failed';
        // A new one, because one error can end several requests.
        const own = new AiError(known);
        own.origin = origin;
        throw own;
      }
    },
  };
}

export type Ai = ReturnType<typeof createAi>;
