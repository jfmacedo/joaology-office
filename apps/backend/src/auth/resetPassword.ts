// Removes the CEO's password and signs out everywhere. It needs access to the
// owner's account on this computer. Nothing else is deleted, and no key changes.
import { openDatabase } from '../storage/database.ts';
import { openDatabaseFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';
import { removePassword } from './auth.ts';

const { database } = openDatabase(openDatabaseFolder(), createKeychain());
const removed = removePassword(database);
database.close();
console.log(
  removed
    ? 'Password removed, and signed out everywhere. Nothing else was changed.\nReload the office in the browser. The terminal where the backend runs then shows a setup code.'
    : 'There was no password to remove.',
);
