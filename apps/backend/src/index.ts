import type { DatabaseSync } from 'node:sqlite';
import { createAuth } from './auth/auth.ts';
import { HOST, PORT, TRUSTED_ORIGINS } from './config.ts';
import { createOfficeServer } from './server.ts';
import { openDatabase } from './storage/database.ts';
import { openDatabaseFolder } from './storage/dataDirectory.ts';

function start(database: DatabaseSync) {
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
