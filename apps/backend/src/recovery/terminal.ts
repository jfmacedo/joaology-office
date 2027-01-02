import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const SHOW_PAGE = '\u001b[?1049h\u001b[2J\u001b[H';
const HIDE_PAGE = '\u001b[2J\u001b[3J\u001b[H\u001b[?1049l';

/**
 * Keys may be seen only by the person at the terminal. In a file, a log or the
 * output of another program they would stay.
 */
export function requireTerminal(): void {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Run this yourself in a terminal window');
  }
}

/** Asks for one line. What is typed is not shown if it is secret. */
export function ask(question: string, { secret = false } = {}) {
  return new Promise<string>((resolve) => {
    process.stdout.write(question);
    const input = createInterface({
      input: process.stdin,
      // Otherwise every typed letter would be repeated here.
      output: secret
        ? new Writable({
            write(_chunk, _encoding, done) {
              done();
            },
          })
        : process.stdout,
      terminal: true,
      historySize: 0,
    });
    // Also on Ctrl+C and Ctrl+D: nothing more is done.
    let answered = false;
    input.once('close', () => {
      if (answered) return;
      process.stdout.write('\nCancelled.\n');
      process.exit(1);
    });
    input.once('line', (line) => {
      answered = true;
      input.close();
      if (secret) process.stdout.write('\n');
      resolve(line);
    });
  });
}

/** A page of its own that disappears, also from the scrolled text. */
export async function showOnce(text: string, question: string): Promise<void> {
  const hide = () => {
    process.stdout.write(HIDE_PAGE);
  };
  process.once('exit', hide);
  process.stdout.write(`${SHOW_PAGE}${text}\n\n`);
  await ask(question, { secret: true });
  process.off('exit', hide);
  hide();
}

/** Shows only the message, never details that could hold a secret. */
export async function runCommand(command: () => Promise<void>): Promise<void> {
  try {
    requireTerminal();
    await command();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  }
}
