import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Lets tests read the character file.
  assetsInclude: ['**/*.glb'],
  test: {
    environment: 'node',
    // Every password hash takes 128 MB and a third of a second on purpose, and
    // some tests run whole offices as processes of their own. One worker for
    // each thread of the processor made these wait for each other until they
    // passed their time limit.
    maxWorkers: Math.max(1, Math.min(4, availableParallelism() - 1)),
    // Whole offices, real encryption and password hashes need seconds on a busy
    // computer. The usual 5 s failed such tests without a mistake in them. This
    // only ends what hangs. What has to be quick measures its own time.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Otherwise style sheets are empty in tests.
    css: { include: [/styles\.css/] },
    include: ['{apps,packages}/*/src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
