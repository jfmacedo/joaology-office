// Makes the key that opens the data if the Keychain entry is lost. It is shown
// once, only to the CEO, and is stored nowhere.
import { storedPasswordHash } from '../auth/auth.ts';
import { verifyPassword } from '../auth/password.ts';
import { openDatabase } from '../storage/database.ts';
import { openDatabaseFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';
import {
  createRecoveryKey,
  hasRecoveryKey,
  sameRecoveryKey,
  saveRecoveryKey,
} from '../storage/keys.ts';
import { recordCommandIn } from './record.ts';
import { ask, runCommand, showOnce } from './terminal.ts';

await runCommand(async () => {
  const folder = openDatabaseFolder();
  const store = createKeychain();
  const { database } = openDatabase(folder, store);
  const hash = storedPasswordHash(database);
  database.close();
  if (hash === undefined) {
    throw new Error('Open the office and choose a password first');
  }
  const password = await ask('Your office password: ', { secret: true });
  if (!(await verifyPassword(password, hash))) {
    recordCommandIn(folder, store, {
      type: 'password-refused',
      reason: 'invalid_password',
    });
    throw new Error('That is not the password. Nothing was changed');
  }
  if (hasRecoveryKey(folder)) {
    console.log('There is a recovery key already. A new one replaces it.');
    if ((await ask('Type "yes" to replace it: ')).trim() !== 'yes') {
      throw new Error('Nothing was changed');
    }
  }
  const recoveryKey = createRecoveryKey();
  await showOnce(
    [
      'Your recovery key:',
      '',
      `    ${recoveryKey}`,
      '',
      'Write it down on paper or save it in a password manager, not only on',
      'this computer. Never share it, and take no screenshot. Whoever has it',
      'and a copy of your data can read everything.',
      '',
      'It is shown only now.',
    ].join('\n'),
    'Press Enter when you have it. This page then disappears.',
  );
  for (let tries = 3; tries > 0; tries--) {
    const typed = await ask('Type the recovery key to check it: ', {
      secret: true,
    });
    if (sameRecoveryKey(typed, recoveryKey)) {
      saveRecoveryKey(folder, store, recoveryKey);
      recordCommandIn(folder, store, { type: 'recovery-key-changed' });
      console.log('Your recovery key works now. Keep it somewhere safe.');
      return;
    }
    console.log('That is not the same.');
  }
  throw new Error(
    'The new recovery key was not saved. Nothing was changed. Run this again',
  );
});
