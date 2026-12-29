/**
 * Measures real local inference through an Ollama server on loopback.
 * Usage: node scripts/benchmark-inference.ts <model> [--answers]
 * All prompts are synthetic. Nothing is downloaded or stored.
 */
import { execFileSync } from 'node:child_process';

const BASE_URL = 'http://127.0.0.1:11434';
const MAX_TOKENS = 100;

interface Chunk {
  message?: { content?: string };
  error?: string;
  done?: boolean;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

const context = Array.from(
  { length: 60 },
  (_, i) =>
    `Task ${String(i + 1)}: desk ${String(i + 3)} needs ${String((i % 4) + 1)} fictional chairs.`,
).join(' ');

const prompts = [
  ['warm-up', 'Reply with the word ready.'],
  ['english', 'List four steps to plan a small team meeting. Be brief.'],
  [
    'french',
    'Corrige cette phrase et explique en anglais: "Je suis allé au magasin et j\'ai acheter deux pomme."',
  ],
  [
    'portuguese',
    'Explique em português do Brasil, em três frases, o que é um orçamento mensal.',
  ],
  ['czech', 'Translate to natural Czech: "The meeting starts at nine."'],
  ['spanish', 'Translate to natural Spanish: "I have been waiting for you."'],
  [
    'json',
    'Return only JSON with keys "title" (string) and "priority" ("low" or "high") for: urgent printer repair.',
  ],
  ['long-context', `${context} Which task mentions desk 40?`],
] as const;

function memoryMb(): number {
  const processes = execFileSync('ps', ['-axo', 'rss=,comm='], {
    encoding: 'utf8',
  });
  const kilobytes = processes
    .split('\n')
    .filter((line) => /\/(ollama|llama-server)$/.test(line))
    .reduce((sum, line) => sum + Number.parseInt(line, 10), 0);
  return Math.round(kilobytes / 1024);
}

function rate(count = 0, nanoseconds = 0): number {
  return nanoseconds > 0
    ? Math.round((count / nanoseconds) * 1e9 * 10) / 10
    : 0;
}

async function run(model: string, prompt: string) {
  const startedAt = performance.now();
  const response = await fetch(`${BASE_URL}/api/chat`, {
    method: 'POST',
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      think: false,
      options: { temperature: 0, seed: 1, num_predict: MAX_TOKENS },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Ollama returned ${String(response.status)}`);
  }

  let firstTokenAt: number | undefined;
  let answer = '';
  let last: Chunk = {};
  let buffer = '';
  const decoder = new TextDecoder();
  for await (const bytes of response.body) {
    buffer += decoder.decode(bytes as Uint8Array, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines.filter(Boolean)) {
      last = JSON.parse(line) as Chunk;
      if (last.error) throw new Error(last.error);
      if (last.message?.content) {
        firstTokenAt ??= performance.now();
        answer += last.message.content;
      }
    }
  }
  if (!last.done) throw new Error('The response ended early');

  const seconds = (end: number) => Math.round((end - startedAt) / 100) / 10;
  return {
    answer,
    row: {
      'load s': Math.round((last.load_duration ?? 0) / 1e8) / 10,
      'first token s': firstTokenAt ? seconds(firstTokenAt) : null,
      'total s': seconds(performance.now()),
      'prompt tokens': last.prompt_eval_count ?? 0,
      'prompt tok/s': rate(last.prompt_eval_count, last.prompt_eval_duration),
      'output tokens': last.eval_count ?? 0,
      'output tok/s': rate(last.eval_count, last.eval_duration),
      'memory MB': memoryMb(),
    },
  };
}

const [model, flag] = process.argv.slice(2);
if (!model) {
  console.error(
    'Usage: node scripts/benchmark-inference.ts <model> [--answers]',
  );
  process.exit(1);
}

const rows: Record<string, unknown> = {};
for (const [name, prompt] of prompts) {
  const result = await run(model, prompt);
  rows[name] = result.row;
  if (flag === '--answers') console.log(`[${name}] ${result.answer.trim()}\n`);
}
console.log(model);
console.table(rows);
