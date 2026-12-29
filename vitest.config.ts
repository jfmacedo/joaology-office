import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Lets tests read the character file.
  assetsInclude: ['**/*.glb'],
  test: {
    environment: 'node',
    include: ['{apps,packages}/*/src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
