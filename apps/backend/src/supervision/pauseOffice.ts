// The emergency pause from a terminal, for when the page can't be used. Ends
// with an error if it is not certain that everything has stopped.
import { PORT } from '../config.ts';
import { pauseFile } from '../storage/dataDirectory.ts';
import { pauseFromTerminal } from './pauseCommand.ts';

try {
  const isCertain = await pauseFromTerminal({ path: pauseFile(), port: PORT });
  if (!isCertain) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
}
