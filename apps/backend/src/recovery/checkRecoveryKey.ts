// Says whether the recovery key that the CEO has kept is the right one. It is
// never shown, saved, changed or passed on.
import { join } from 'node:path';
import type { AuditEvent } from '../audit/events.ts';
import { createRecords } from '../backups/records.ts';
import { isPresentVersion } from '../storage/database.ts';
import { officeFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';
import { isRestorePending } from '../storage/restoreJournal.ts';
import { checkBackups, checkKey, keysToCheck } from './keyCheck.ts';
import { PROBLEMS } from './problems.ts';
import { recordCommandIn } from './record.ts';
import { ask, runCommand } from './terminal.ts';

const TRIES = 3;

await runCommand(async () => {
  const base = officeFolder();
  const folder = join(base, 'database');
  if (isRestorePending(base)) {
    throw new Error(
      'A restore is not finished. Start the office once, and then run this again',
    );
  }
  const file = keysToCheck(base);
  const store = createKeychain();
  const record = (event: AuditEvent) => {
    // Opening an older database would upgrade it, and this changes nothing.
    if (isPresentVersion(folder)) recordCommandIn(folder, store, event);
    else {
      console.log(
        'The Security Center can’t show this check, because the database can’t be opened as it is.',
      );
    }
  };

  let typed = '';
  let check: ReturnType<typeof checkKey>;
  for (let tries = TRIES; tries > 0 && !check; tries--) {
    typed = await ask('Your recovery key: ', { secret: true });
    check = checkKey(file, store, typed);
    if (!check) console.log('That is not the recovery key of this office.');
  }
  if (!check) {
    record({ type: 'recovery-key-refused' });
    throw new Error(
      'Nothing was changed. If you no longer have the right one, make a new one now: npm run recovery-key',
    );
  }
  console.log('Your recovery key is right. It opens the data of this office.');
  if (!check.keychain) {
    console.log(
      'But the key in the Keychain is missing or can’t be used. If the office doesn’t start, run: npm run use-recovery-key',
    );
  } else record({ type: 'recovery-key-checked' });

  console.log('Testing your newest backup with only this key…');
  const { all, opened, newest } = await checkBackups(base, typed);
  if (!newest) {
    console.log('There is no backup on this Mac yet. Make one in Settings.');
    return;
  }
  const { name, header, problem } = newest;
  const made = new Date(header.createdAt).toLocaleString();
  console.log(`It opens ${String(opened)} of ${String(all)} backups here.`);
  if (problem === 'key') {
    console.log(
      `The newest one (${made}) is from before this key. Make a new backup in Settings.`,
    );
    return;
  }
  if (problem) {
    process.exitCode = 1;
    console.log(
      `The newest one (${made}) could not be restored for a test: ${PROBLEMS[problem]}.`,
    );
    return;
  }
  console.log(
    `The newest one (${made}) was restored completely for a test, and the test was deleted again.`,
  );
  if (check.keychain) {
    record({ type: 'backup-tested', backupId: name });
  }
  try {
    createRecords(base, Date.now).add({
      type: 'tested',
      kind: header.kind,
      backupAt: header.createdAt,
    });
  } catch {
    console.error('This could not be added to the history of the backups.');
  }
});
