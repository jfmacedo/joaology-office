# Recovery guide

What to do when something goes wrong, also while the office doesn't start. The same guide is in the office in English and Portuguese, in *Security*, *Overview*.

- Run the commands yourself, in a terminal in the project folder. Those with a key need a real terminal window.
- Never type your recovery key into a web page, a chat or an email. Only these three commands ask for it: `check-recovery-key`, `use-recovery-key` and `restore-backup`.
- Don't delete anything in `~/Library/Application Support/joaology-office` while you try to solve a problem.

## Before anything happens

Do this now, and again about every three months or after making a new recovery key:

1. Run `npm run check-recovery-key` and type the key from where you keep it. It says whether the key is right, and restores your newest backup for a test with nothing but this key. Nothing is changed, and the key is not shown or saved.
2. Keep a second copy of your backups on an external disk, in *Settings*, *Backups*.
3. To test another backup, open it there and choose *Test restore*.

The Security Center shows when both were last successful.

| You have lost | What still helps |
|---|---|
| The password | This Mac |
| The Keychain entry | The recovery key |
| The recovery key | This Mac, with its Keychain. Make a new one at once |
| The Mac | A backup on another disk **and** the recovery key |
| The Keychain entry and the recovery key | Nothing. Nobody can open the data or the backups |

## Everything must stop now

1. Press *Pause* at the top of the office. If someone else may be signed in, choose *Pause and sign out everywhere* in *Security*, *Overview*.
2. If the page doesn't answer, run `npm run pause-office`. It needs no password, and says whether the office has confirmed it.
3. If that is not confirmed, press Control-C in the terminal where the office runs. It stays paused when it starts again. To be sure that the model has stopped too, quit Ollama.
4. Look at the report in *Security*, *Overview* before you resume. Nothing starts again by itself.

Backups go on during a pause. What had already ended is not undone.

## I forgot my password

1. Run `npm run reset-password`. All data stays, and everyone is signed out.
2. Open the office. It asks for a setup code, which is in the terminal where the office runs.
3. Choose a new password.

Nothing is encrypted with the password, so nothing is lost.

## The database is damaged

The terminal says *The database is damaged* or something similar, and the office doesn't start.

1. Stop the office with Control-C.
2. Run `npm run restore-backup` and choose the newest backup, or give the path of one on another disk. It is checked completely before anything is replaced.
3. Type `yes`. Data that can't be opened is kept unchanged in a folder `replaced-…`.
4. Start the office and sign in with the password from the time of the backup.

What you did after that backup is missing. If the backup is damaged too, choose an older one.

## The Keychain entry is missing or wrong

The terminal says that the key is missing from the Keychain or doesn't fit. If the Keychain is only locked, unlock it and start again.

1. Run `npm run use-recovery-key` and type your recovery key.
2. Start the office. Data, password and recovery key are unchanged.

## An upgrade failed

1. Stop the office and read the message. An upgrade happens completely or not at all, so after a failure your data is as before.
2. If the disk is full, make space and start again.
3. Otherwise go back to the earlier version of the program and start that one.
4. If the upgrade was finished but you want to go back, run `npm run restore-copy` with the office stopped, and then start the **earlier** version. The present version would upgrade the data again. What you did since the upgrade is then only in the database that is kept beside it. Files are not part of these copies.

## I lost my recovery key

While the office still starts on this Mac, nothing is lost.

1. Run `npm run recovery-key`. It asks for your password and shows a new key once. The earlier key no longer opens the present data.
2. Make a new backup in *Settings*. On another Mac, earlier backups still need the earlier key.
3. Run `npm run check-recovery-key`.

If somebody else may have the earlier key, also delete the earlier backups, because it still opens them.

## I have a new Mac

On the old Mac:

1. Run `npm run check-recovery-key`.
2. Make a new backup in *Settings* and choose *Test restore*.
3. Copy the whole folder `office-backup-…` to an external disk. Bring the recovery key separately, not on the same disk.

On the new Mac:

1. Install the project (see the [README](../README.md#development)), but don't start the office yet.
2. Run `npm run restore-backup`, and give the path of that folder and your recovery key. It makes a Keychain entry for this Mac.
3. Start the office and sign in with the password from the time of the backup.
4. AI models are not in a backup. Install them again with Ollama.
5. Choose the folder for the second copy of the backups again.

Compare your tasks, files and memories before you delete anything on the old Mac. From then on use only one of the two, because nothing brings them together again.

## After every restore

- Automatic deletion is off until you turn it on again in *Security*, *Privacy*.
- The audit log goes on, with an entry about the restore. The Security Center asks you to review it.
- Permissions, memories and the password are those of the backup. Check the permissions in *Team* if you have changed them since.
- Queued tasks wait until you start them.
