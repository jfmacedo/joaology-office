// Removes the CEO's password and signs out everywhere. It needs access to the
// owner's account on this computer. Nothing else is deleted.
import { INITIAL_TEAM } from '@office/shared';
import { openDatabase } from '../storage/database.ts';
import { openDatabaseFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';

const { database } = openDatabase(openDatabaseFolder(), createKeychain());
const { changes } = database
  .prepare('DELETE FROM users WHERE id = ?')
  .run(INITIAL_TEAM.ceo.id);
database.close();
console.log(
  Number(changes) > 0
    ? 'Password removed. Open the office to choose a new one.'
    : 'There was no password to remove.',
);
