import { createRoster } from './agents/roster.ts';
import { createAi } from './ai/ai.ts';
import { DEFAULT_SETTINGS, loadSettings } from './ai/settings.ts';
import { createAuth } from './auth/auth.ts';
import { createVault } from './files/vault.ts';
import { HOST, PORT, TRUSTED_ORIGINS } from './config.ts';
import { createOfficeServer } from './server.ts';
import { openDatabase, type Storage } from './storage/database.ts';
import {
  aiSettingsFile,
  openDatabaseFolder,
  openFilesFolder,
  pauseFile,
} from './storage/dataDirectory.ts';
import { createKeychain } from './storage/keychain.ts';
import { hasRecoveryKey } from './storage/keys.ts';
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

function start(storage: Storage, folder: string) {
  const { database } = storage;
  const roster = createRoster(storage, {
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
    storage,
    vault: createVault(openFilesFolder(), storage.cipher),
    onTaskProblem: (problem) => {
      console.error(`Tasks: ${problem}`);
    },
    onFileProblem: (problem) => {
      console.error(`Files: ${problem}`);
    },
    onFigureProblem: (problem) => {
      console.error(`Figures: ${problem}`);
    },
    onMemoryProblem: (problem) => {
      console.error(`Memories: ${problem}`);
    },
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
    const needsPassword = auth.needsSetup();
    if (!needsPassword && !hasRecoveryKey(folder)) {
      console.log(
        'No recovery key yet. In another terminal, run: npm run recovery-key',
      );
    }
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
  const folder = openDatabaseFolder();
  start(openDatabase(folder, createKeychain()), folder);
} catch (error) {
  console.error(
    `Backend could not start: ${error instanceof Error ? error.message : 'unknown error'}`,
  );
  process.exitCode = 1;
}
