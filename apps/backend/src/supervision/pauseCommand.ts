import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { StopLine, StopPart } from '@office/shared';
import { HOST } from '../config.ts';
import { writePrivateFile } from '../storage/files.ts';
import { createPauseFile, type Pause } from './pauseFile.ts';

const LOOK_EVERY = 200;

const NAMES: Record<StopPart, string> = {
  ai: 'Requests to the AI',
  deletion: 'Automatic deletion',
  approvals: 'Approvals',
  tasks: 'Tasks',
  meetings: 'Meetings',
  sessions: 'Sessions',
  state: 'Kept after a restart',
};

const textOf = ({ part, stopped, pending, unconfirmed }: StopLine) =>
  `  ${NAMES[part]}: ${[
    unconfirmed
      ? 'NOT CONFIRMED'
      : pending > 0
        ? 'still ending'
        : part === 'state'
          ? 'saved'
          : 'stopped',
    ...(stopped > 0 ? [`${String(stopped)} ended`] : []),
    ...(pending > 0 ? [`${String(pending)} not ended yet`] : []),
  ].join(', ')}`;

/** Also true for an office that hangs, because the system answers for it. */
const isListening = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ host: HOST, port, timeout: 1_000 });
    const end = (answer: boolean) => {
      socket.destroy();
      resolve(answer);
    };
    socket.once('connect', () => {
      end(true);
    });
    socket.once('timeout', () => {
      end(true);
    });
    socket.once('error', () => {
      end(false);
    });
  });

export interface PauseCommand {
  path: string;
  port: number;
  /** Milliseconds to wait for the running office. */
  patience?: number;
  say?: (line: string) => void;
}

/**
 * The emergency pause without the page, the password, the database and the
 * Keychain: only a file, for which the office looks every second. Returns
 * whether everything has certainly stopped.
 */
export async function pauseFromTerminal({
  path,
  port,
  patience = 15_000,
  say = console.log,
}: PauseCommand): Promise<boolean> {
  if (!existsSync(dirname(path))) {
    throw new Error('There is no data of an office here, so nothing to pause.');
  }
  const store = createPauseFile(path);
  const pause: Pause = {
    paused: true,
    id: randomUUID(),
    since: Date.now(),
    fromTerminal: true,
  };
  let isNew: boolean;
  try {
    // One that is there already stays as it is.
    isNew = writePrivateFile(path, JSON.stringify(pause), { replace: false });
  } catch {
    throw new Error(
      'The pause could NOT be saved. Stop the office now: press Control-C in the terminal where it runs.',
    );
  }
  say(
    isNew
      ? 'The pause is saved. It stays after a restart, until you resume it in the office.'
      : 'The office was paused already, and stays paused.',
  );
  if (!(await isListening(port))) {
    say('The office is not running. It will be paused when it starts.');
    return true;
  }
  const until = Date.now() + patience;
  let report: Pause['report'];
  do {
    await wait(LOOK_EVERY);
    report = store.load()?.report;
  } while (
    Date.now() < until &&
    (!report || report.some(({ pending }) => pending > 0))
  );
  if (!report) {
    say(
      'The office has NOT confirmed this, so it may still be working. Press Control-C in the terminal where it runs. It will be paused when it starts again.',
    );
    return false;
  }
  say('The office has answered:');
  for (const line of report) say(textOf(line));
  const isCertain = report.every(
    ({ pending, unconfirmed }) => pending === 0 && !unconfirmed,
  );
  if (!isCertain) {
    say(
      'Not everything is certain. To be sure, press Control-C in the terminal where the office runs, and quit Ollama.',
    );
  }
  return isCertain;
}
