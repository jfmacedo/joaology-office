import type { DatabaseSync } from 'node:sqlite';
import { createRoster } from './agents/roster.ts';
import { createAi } from './ai/ai.ts';
import { DEFAULT_SETTINGS, loadSettings } from './ai/settings.ts';
import { createAuth } from './auth/auth.ts';
import { HOST, PORT, TRUSTED_ORIGINS } from './config.ts';
import { createOfficeServer } from './server.ts';
import { openDatabase } from './storage/database.ts';
import {
  aiSettingsFile,
  openDatabaseFolder,
  pauseFile,
} from './storage/dataDirectory.ts';
import { createPauseFile } from './supervision/pauseFile.ts';

/** A mistake in the file switches the AI off, and never the office. */
function openAi() {
  try {
    return createAi(loadSettings(aiSettingsFile()));
  } catch (error) {
    console.error(
      `AI switched off. ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    return createAi({ ...DEFAULT_SETTINGS, enabled: false });
  }
}

function start(database: DatabaseSync) {
  const roster = createRoster(database, {
    onProblem: (problem) => {
      console.error(`Employees: ${problem}`);
    },
  });
  const auth = createAuth({
    database,
    // The only secret ever printed. It works once, and only until the CEO has
    // chosen a password.
    onSetupCode: (code) => {
      console.log(`No password yet. Setup code: ${code}`);
    },
  });
  const office = createOfficeServer({
    auth,
    roster,
    ai: openAi(),
    pauseStore: createPauseFile(pauseFile()),
    trustedOrigins: TRUSTED_ORIGINS,
  });
  const { server } = office;
  server.once('error', (error) => {
    console.error(`Backend could not start: ${error.message}`);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    console.log(`Backend listening on http://${HOST}:${String(PORT)}`);
    auth.needsSetup();
  });
  server.once('close', () => {
    database.close();
  });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      office.close();
    });
  }
}

try {
  start(openDatabase(openDatabaseFolder()));
} catch (error) {
  console.error(
    `Backend could not start: ${error instanceof Error ? error.message : 'unknown error'}`,
  );
  process.exitCode = 1;
}
