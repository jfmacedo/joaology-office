// Opens the data again when the entry in the Keychain is missing or wrong.
import { openDatabaseFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';
import { useRecoveryKey } from '../storage/keys.ts';
import { recordCommandIn } from './record.ts';
import { ask, runCommand } from './terminal.ts';

await runCommand(async () => {
  const folder = openDatabaseFolder();
  const typed = await ask('Your recovery key: ', { secret: true });
  const store = createKeychain();
  if (!useRecoveryKey(folder, store, typed)) {
    throw new Error('That recovery key is not right. Nothing was changed');
  }
  recordCommandIn(folder, store, { type: 'keychain-renewed' });
  console.log(
    'There is a new key in the Keychain. Your data and your recovery key are unchanged. Start the office again.',
  );
});
