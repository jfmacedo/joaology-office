import type { BackupProblem } from '@office/shared';

/** What a command in the terminal says about a backup. */
export const PROBLEMS: Record<BackupProblem, string> = {
  damaged: 'This backup is damaged. Choose another one',
  other_key: 'The key does not open this backup',
  too_new: 'This backup is from a newer version of the office. Update it first',
  no_space: 'There is not enough space on the disk',
  no_access: 'This folder may not be read or written',
  unreachable: 'There is no backup in this place',
  in_use: 'Stop the backend first',
  failed: 'It did not work',
};
