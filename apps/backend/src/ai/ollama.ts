import { AiError, type AiAnswer, type AiProvider } from './provider.ts';
import { readLocalUrl } from './localUrl.ts';
import { isModelName } from './settings.ts';

/** Room for the prompt and the answer. More needs more memory. */
const CONTEXT_TOKENS = 4096;
/** Low, because small models invent more when they vary more. */
const TEMPERATURE = 0.3;
/** Far more than any answer within the token limit. */
const LONGEST_RESPONSE = 4_000_000;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parse(text: string): Json {
  try {
    const value: unknown = JSON.parse(text);
    if (isObject(value)) return value;
  } catch {
    // Reported below.
  }
  throw new AiError('failed');
}

/**
 * Listens to the signal itself. In Node.js 22, fetch forgets its signal once
 * the memory was cleaned up, and a long answer could not be stopped any more.
 */
async function* readLines(
  response: Response,
  signal: AbortSignal,
): AsyncGenerator<Json> {
  const reader = response.body?.getReader();
  if (!reader) return;
  // Also closes the connection, and with it Ollama stops writing.
  const stop = () => {
    reader.cancel().catch(() => undefined);
  };
  signal.addEventListener('abort', stop, { once: true });
  const decoder = new TextDecoder();
  let rest = '';
  let size = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = (await reader.read()) as {
        done: boolean;
        value?: Uint8Array;
      };
      signal.throwIfAborted();
      if (done || !value) break;
      size += value.length;
      if (size > LONGEST_RESPONSE) throw new AiError('failed');
      const lines = (rest + decoder.decode(value, { stream: true })).split(
        '\n',
      );
      rest = lines.pop() ?? '';
      for (const line of lines) if (line) yield parse(line);
    }
    if (rest) yield parse(rest);
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
  }
}

async function readAll(response: Response, signal: AbortSignal): Promise<Json> {
  for await (const value of readLines(response, signal)) return value;
  throw new AiError('failed');
}

const number = (value: unknown) => (typeof value === 'number' ? value : 0);
const milliseconds = (nanoseconds: unknown) =>
  Math.round(number(nanoseconds) / 1e6);

/** Ollama can also pass a request on to its cloud. That is never accepted. */
const isRemote = (value: Json) =>
  Boolean(value.remote_host) || Boolean(value.remote_model);

/** Runs models with Ollama on this computer. */
export function createOllama(address: string): AiProvider {
  const base = readLocalUrl(address);

  async function call(path: string, signal: AbortSignal, body?: Json) {
    try {
      return await fetch(new URL(path, base), {
        ...(body && { method: 'POST', body: JSON.stringify(body) }),
        // A redirect could lead away from this computer.
        redirect: 'error',
        signal,
      });
    } catch {
      throw new AiError('unavailable');
    }
  }

  async function get(path: string, signal: AbortSignal) {
    const response = await call(path, signal);
    if (!response.ok) throw new AiError('unavailable');
    return readAll(response, signal);
  }

  async function installed(signal: AbortSignal) {
    const { models } = await get('/api/tags', signal);
    if (!Array.isArray(models)) throw new AiError('failed');
    return models.filter(isObject);
  }

  async function findModel(model: string, signal: AbortSignal) {
    const models = await installed(signal);
    const found = models.find(({ name }) => name === model);
    if (!found) throw new AiError('model_missing');
    if (isRemote(found)) throw new AiError('cloud_model');
    return found;
  }

  return {
    service: 'Ollama',
    local: true,
    simulated: false,

    async list(signal) {
      return (await installed(signal)).flatMap((one) => {
        const { name, size } = one;
        if (typeof name !== 'string' || !isModelName(name) || isRemote(one)) {
          return [];
        }
        return [{ name, ...(typeof size === 'number' && { size }) }];
      });
    },

    async check(model, signal) {
      const { digest } = await findModel(model, signal);
      const { version } = await get('/api/version', signal);
      if (typeof version !== 'string' || typeof digest !== 'string') {
        throw new AiError('failed');
      }
      return { version, digest };
    },

    async generate({ model, messages, maxTokens, schema }, signal, onText) {
      await findModel(model, signal);
      const response = await call('/api/chat', signal, {
        model,
        messages,
        think: false,
        // Too long is an error. Otherwise the start would be lost silently.
        truncate: false,
        shift: false,
        ...(schema && { format: schema }),
        options: {
          num_ctx: CONTEXT_TOKENS,
          num_predict: maxTokens,
          temperature: TEMPERATURE,
        },
      });
      if (response.status === 404) throw new AiError('model_missing');
      if (!response.ok) {
        const { error } = await readAll(response, signal);
        const tooLong =
          response.status === 400 && /context length/.test(String(error));
        throw new AiError(tooLong ? 'too_long' : 'failed');
      }

      let text = '';
      for await (const line of readLines(response, signal)) {
        if (isRemote(line)) throw new AiError('cloud_model');
        if (line.error !== undefined) throw new AiError('failed');
        const content = isObject(line.message) ? line.message.content : '';
        if (typeof content === 'string' && content) {
          text += content;
          onText?.(content);
        }
        if (line.done === true) {
          return {
            text,
            complete: line.done_reason === 'stop',
            promptTokens: number(line.prompt_eval_count),
            outputTokens: number(line.eval_count),
            loadMs: milliseconds(line.load_duration),
            promptMs: milliseconds(line.prompt_eval_duration),
            outputMs: milliseconds(line.eval_duration),
          } satisfies AiAnswer;
        }
      }
      // Without the last line, the answer was cut off.
      throw new AiError('failed');
    },
  };
}
