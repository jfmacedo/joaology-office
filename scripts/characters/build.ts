// Sculpts the office characters and writes them to the frontend.
// Usage: npm run build:characters [-- output.glb [character ...]]

import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from 'node:worker_threads';
import { writeGlb, type FinishedCharacter } from './glb.ts';
import { CHARACTER_IDS, sculptCharacter } from './people.ts';

/** Sculpts one character in its own thread. */
function sculptAside(id: string): Promise<FinishedCharacter> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: id });
    worker.once('message', resolve);
    worker.once('error', reject);
  });
}

async function build(): Promise<void> {
  const [output, ...only] = process.argv.slice(2);
  const target =
    output ??
    new URL(
      '../../apps/frontend/src/office/people/characters.glb',
      import.meta.url,
    );
  const ids = only.length > 0 ? only : CHARACTER_IDS;
  const finished = new Map<string, FinishedCharacter>();
  const waiting = [...ids];
  const work = async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      const character = await sculptAside(id);
      finished.set(id, character);
      const [full, simple] = [character.full, character.simple].map(
        ({ triangles }) => triangles.length / 3,
      );
      console.log(`${id}: ${full} triangles, ${simple} simplified`);
    }
  };
  // Leaves some of the processor free for other programs.
  const threads = Math.max(1, Math.floor(availableParallelism() / 2) - 1);
  await Promise.all(Array.from({ length: threads }, work));
  const file = writeGlb(ids.map((id) => finished.get(id)!));
  writeFileSync(target, file);
  console.log(`${(file.length / 1e6).toFixed(2)} MB written`);
}

if (isMainThread) await build();
else parentPort?.postMessage(sculptCharacter(workerData as string));
