// Asks the real local model, with the office's own settings. Never part of the
// ordinary tests. All prompts are synthetic, and nothing is stored.
import { execFileSync } from 'node:child_process';
import { INITIAL_TEAM } from '@office/shared';
import { aiSettingsFile } from '../storage/dataDirectory.ts';
import { chooseModel, createAi, type Ai } from './ai.ts';
import { AiError } from './provider.ts';
import { loadSettings } from './settingsFile.ts';

const PROMPTS = [
  {
    agent: 'Sophie',
    prompt: 'List three steps to plan a short team meeting. Be brief.',
    expected: /meeting|agenda|goal|time/i,
  },
  {
    agent: 'Will',
    prompt:
      'Um saldo de 250 euros recebe 100 e paga 75. Qual é o saldo final? Responda em uma frase.',
    expected: /275/,
  },
  {
    agent: 'Charlotte',
    prompt: 'Translate to French, only the sentence: "The house is blue."',
    expected: /maison est bleue/i,
  },
];

const seconds = (milliseconds: number) => Math.round(milliseconds / 100) / 10;

/** Memory of all Ollama processes. The model runs in one of its own. */
function modelMemoryMb(): number {
  const kilobytes = execFileSync('ps', ['-axo', 'rss=,comm='], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter((line) => /\/(ollama|llama-server)$/.test(line))
    .reduce((sum, line) => sum + Number.parseInt(line, 10), 0);
  return Math.round(kilobytes / 1024);
}

function agentId(name: string): string {
  const found = INITIAL_TEAM.employees.find(
    ({ displayName }) => displayName === name,
  );
  if (!found) throw new Error(`${name} is not in the team`);
  return found.id;
}

async function testCancellation(ai: Ai): Promise<boolean> {
  const controller = new AbortController();
  try {
    await ai.generate({
      activity: 'conversation',
      agentId: agentId('Sophie'),
      messages: [{ role: 'user', content: 'Count from 1 to 500.' }],
      signal: controller.signal,
      onText: () => {
        controller.abort();
      },
    });
    return false;
  } catch (error) {
    return error instanceof AiError && error.problem === 'cancelled';
  }
}

async function run(): Promise<boolean> {
  const settings = loadSettings(aiSettingsFile());
  const ai = createAi(settings);
  const status = await ai.status();
  if (status.status !== 'ready') {
    const reason = status.status === 'problem' ? status.problem : 'disabled';
    console.error(`No local AI: ${reason}. Nothing else was tried.`);
    return false;
  }
  if (status.simulated) {
    console.error(
      'The settings choose the mock. This test needs a real model.',
    );
    return false;
  }
  const { digest } = await ai.check({
    agentId: '',
    activity: 'conversation',
  });
  console.log(
    `Provider ${status.provider}, version ${status.version}\n` +
      `Model ${status.model}, ${digest.slice(0, 12)}\n`,
  );

  const rows: Record<string, unknown> = {};
  let passed = true;
  for (const { agent, prompt, expected } of PROMPTS) {
    const id = agentId(agent);
    const startedAt = performance.now();
    let firstTextMs: number | undefined;
    const answer = await ai.generate({
      agentId: id,
      activity: 'conversation',
      messages: [
        { role: 'system', content: `You are ${agent}. Answer briefly.` },
        { role: 'user', content: prompt },
      ],
      maxTokens: 120,
      onText: () => {
        firstTextMs ??= performance.now() - startedAt;
      },
    });
    const right = expected.test(answer.text);
    passed &&= right;
    console.log(`${agent}: ${answer.text.trim()}\n`);
    rows[agent] = {
      model: chooseModel(settings, {
        agentId: id,
        activity: 'conversation',
      }).name,
      'load s': seconds(answer.loadMs),
      'first text s': seconds(firstTextMs ?? 0),
      'total s': seconds(performance.now() - startedAt),
      'output tokens': answer.outputTokens,
      'tokens/s':
        answer.outputMs > 0
          ? Math.round((answer.outputTokens / answer.outputMs) * 1e4) / 10
          : null,
      'model MB': modelMemoryMb(),
      result: right ? 'as expected' : 'UNEXPECTED',
    };
  }
  console.table(rows);

  const cancelled = await testCancellation(ai);
  console.log(`Cancelling a running answer: ${cancelled ? 'works' : 'FAILED'}`);
  return passed && cancelled;
}

try {
  if (!(await run())) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
}
