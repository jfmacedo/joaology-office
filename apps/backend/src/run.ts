import { createRoster } from './agents/roster.ts';
import { createAi } from './ai/ai.ts';
import { createAudit } from './audit/audit.ts';
import { DEFAULT_SETTINGS, parseSettings } from './ai/settings.ts';
import { createSettingsFile } from './ai/settingsFile.ts';
import { createAuth } from './auth/auth.ts';
import type { BackupPlace } from './backups/backups.ts';
import { createVault } from './files/vault.ts';
import { HOST } from './config.ts';
import { createOfficeServer } from './server.ts';
import { openDatabase } from './storage/database.ts';
import {
  aiSettingsFile,
  officeFolder,
  openDatabaseFolder,
  openFilesFolder,
  pauseFile,
} from './storage/dataDirectory.ts';
import { createKeychain, type KeyStore } from './storage/keychain.ts';
import { hasRecoveryKey } from './storage/keys.ts';
import { isRestorePending } from './storage/restoreJournal.ts';
import { createPauseFile } from './supervision/pauseFile.ts';

/** A mistake in the file switches the AI off, and never the office. */
function openAi() {
  try {
    return createAi(parseSettings(createSettingsFile(aiSettingsFile()).read()));
  } catch (error) {
    console.error(
      `AI switched off. ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    return createAi({ ...DEFAULT_SETTINGS, enabled: false });
  }
}

export interface RunOptions {
  port: number;
  trustedOrigins: readonly string[];
  /** Only tests use another one than the Keychain. */
  store?: KeyStore;
}

/**
 * Runs the office with the real data folder and Keychain, and opens it again
 * after a restore. Returns how to end it.
 */
export function runOffice({ port, trustedOrigins, store: given }: RunOptions) {
  /** Set when the office should end, also while it restarts. */
  let ending = false;
  let close = () => {};

  function start(outcome?: BackupPlace['outcome']) {
    const folder = openDatabaseFolder();
    const store = given ?? createKeychain();
    const storage = openDatabase(folder, store);
    const { database } = storage;
    /** What happens between closing the office and opening it again. */
    let between: (() => Promise<void>) | undefined;
    const audit = createAudit({
      storage,
      onProblem: (problem) => {
        console.error(`Audit log: ${problem}`);
      },
    });
    const roster = createRoster(storage, {
      audit,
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
      audit,
      vault: createVault(openFilesFolder(), storage.cipher),
      onTaskProblem: (problem) => {
        console.error(`Tasks: ${problem}`);
      },
      onMeetingProblem: (problem) => {
        console.error(`Meetings: ${problem}`);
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
      onChatProblem: (problem) => {
        console.error(`Conversations: ${problem}`);
      },
      onApprovalProblem: (problem) => {
        console.error(`Approvals: ${problem}`);
      },
      onBackupProblem: (problem) => {
        console.error(`Backups: ${problem}`);
      },
      backups: {
        base: officeFolder(),
        store,
        outcome,
        restart: (work) => {
          between = work;
          // The page should still receive its answer.
          setTimeout(office.close, 200);
        },
      },
      ai: openAi(),
      aiSettings: createSettingsFile(aiSettingsFile()),
      pauseStore: createPauseFile(pauseFile()),
      trustedOrigins,
    });
    const { server } = office;
    server.once('error', (error) => {
      console.error(`Backend could not start: ${error.message}`);
      process.exit(1);
    });
    server.listen(port, HOST, () => {
      console.log(`Backend listening on http://${HOST}:${String(port)}`);
      const needsPassword = auth.needsSetup();
      if (!needsPassword && !hasRecoveryKey(folder)) {
        console.log(
          'No recovery key yet. In another terminal, run: npm run recovery-key',
        );
      }
    });
    close = office.close;
    server.once('close', () => {
      void office.settled().then(async () => {
        let next: BackupPlace['outcome'];
        if (between) {
          try {
            await between();
            next = 'backup-restored';
            console.log('A backup was restored.');
          } catch {
            // Once it was decided, the next lines finish it.
            next = isRestorePending(officeFolder())
              ? 'backup-restored'
              : 'restore-failed';
          }
          if (next === 'restore-failed') {
            console.error('No backup was restored. Nothing was changed.');
          }
        }
        if (database.isOpen) database.close();
        if (between && !ending) open(next);
      });
    });
  }

  /** Also ends the process if it can't be opened. */
  function open(outcome?: BackupPlace['outcome']) {
    try {
      start(outcome);
    } catch (error) {
      console.error(
        `Backend could not start: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      process.exitCode = 1;
    }
  }

  open();
  return () => {
    ending = true;
    close();
  };
}
