// Goes back to a copy that was made before an upgrade.
import { carryIntoCopy } from '../audit/carry.ts';
import { listCopies, restoreCopy } from '../storage/copies.ts';
import { openDatabaseFolder } from '../storage/dataDirectory.ts';
import { createKeychain } from '../storage/keychain.ts';
import { openKeys } from '../storage/keys.ts';
import { ask, runCommand } from './terminal.ts';

await runCommand(async () => {
  const folder = openDatabaseFolder();
  const copies = listCopies(folder);
  if (copies.length === 0) throw new Error('There is no copy to go back to');
  const cipher = openKeys(folder, createKeychain(), false);
  copies.forEach((name, index) => {
    console.log(`${String(index + 1)}. ${name}`);
  });
  const number = Number(await ask('Number of the copy: '));
  const name = copies[number - 1];
  if (!name) throw new Error('There is no such copy. Nothing was changed');
  console.log(
    'Changes made since then disappear from the office. The present database is kept beside the copy, encrypted.',
  );
  if ((await ask(`Type "yes" to go back to ${name}: `)).trim() !== 'yes') {
    throw new Error('Nothing was changed');
  }
  restoreCopy(folder, name, cipher, new Date(), (present, copy) => {
    const log = carryIntoCopy(present, copy, cipher, (problem) => {
      console.error(problem);
    });
    if (log === undefined) {
      console.log(
        'This copy is from before there was an audit log. The present log stays in the database that is kept beside it.',
      );
    }
  });
  console.log(
    'Done. The restored database may not be encrypted. The present version of the office encrypts it at the next start.',
  );
});
