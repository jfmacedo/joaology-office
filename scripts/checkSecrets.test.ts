// SEC10. CI runs the real scanner with an invented key in its own job. Here a
// stand-in answers, so that the tests need no Gitleaks.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { checkSecrets, GITLEAKS_VERSION } from './checkSecrets.ts';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'office-test-'));
  spawnSync('git', ['init', '--quiet'], { cwd: root });
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

/** Finds what the real one would find in these tests, unless it is changed. */
function createTool(
  scan = 'if git diff --cached | grep -q "ghp_"; then exit 42; fi',
  version = GITLEAKS_VERSION,
) {
  const path = join(root, 'tool');
  writeFileSync(
    path,
    `#!/bin/sh\nif [ "$1" = version ]; then echo ${version}; exit 0; fi\n${scan}\n`,
    { mode: 0o755 },
  );
  return path;
}
function stage(text: string) {
  writeFileSync(join(root, 'new.txt'), text);
  spawnSync('git', ['add', 'new.txt'], { cwd: root });
}
const check = (tool: string) => checkSecrets({ folder: root, tool });

it('finds a staged key, and nothing in ordinary text', () => {
  const tool = createTool();
  expect(check(tool)).toBe('nothing_staged');
  stage('An ordinary text');
  expect(check(tool)).toBe('clean');
  stage(['ghp', 'z9Y8x7W6v5U4'.repeat(3)].join('_'));
  expect(check(tool)).toBe('leaks');
});

it('never says that all is well if the scanner does not work', () => {
  stage('An ordinary text');
  expect(check(join(root, 'nowhere'))).toBe('missing');
  expect(check(createTool(undefined, '8.0.0'))).toBe('wrong_version');
  // One that finds nothing, one that always finds something, a broken one, and
  // one that shows the key.
  for (const scan of [
    'exit 0',
    'exit 42',
    'exit 1',
    'if git diff --cached | grep "ghp_"; then exit 42; fi',
  ]) {
    expect(check(createTool(scan)), scan).toBe('not_reliable');
  }
});
