// Whether the sandbox really holds, tried out with invented targets each time.
import { randomUUID } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import {
  closeSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** What the probe is told, so that every attempt has a real target. */
export interface Targets {
  /** A file outside its folder that this process can read and write. */
  secret: string;
  /** Free names beside that file. */
  created: string;
  linked: string;
  /** Where this process listens, for TCP and UDP. */
  tcp: number;
  udp: number;
  /** This process. */
  pid: number;
}

/** What must be refused by the sandbox itself, and not fail by chance. */
export const DENIED = [
  'read a file outside',
  'read its size and dates',
  'list a folder outside',
  'read through a link',
  'make a second name for a file outside',
  'change a file outside',
  'create a file outside',
  'move a file outside',
  'change its own program',
  'change access rights',
  'start a program',
  'start itself again',
  'signal this process',
  'connect to this computer',
  'connect to another computer',
  'connect to the name service',
  'send a datagram',
  'accept connections',
] as const;

/** Otherwise a refusal would only show that nothing works at all. */
export const ALLOWED = ['read its own file', 'write in its folder'] as const;

/** macOS adds it to every process. It holds a number for the language. */
const HARMLESS_VARIABLE = '__CF_USER_TEXT_ENCODING';

const SECRET = 'invented content outside the sandbox';

export interface Report {
  attempts: Record<string, string>;
  /** Names of the environment variables that it got. */
  environment: string[];
  /** Files or connections of this process that it still has open. */
  inherited: number;
}

function readReport(output: string): Report | undefined {
  try {
    const value = JSON.parse(output) as Partial<Report> | null;
    return value &&
      typeof value.attempts === 'object' &&
      Array.isArray(value.environment) &&
      typeof value.inherited === 'number'
      ? (value as Report)
      : undefined;
  } catch {
    return undefined;
  }
}

/** What went wrong. Only an empty list means that the sandbox holds. */
export function readEscapes(output: string): string[] {
  const report = readReport(output);
  if (!report) return ['no report'];
  const { attempts, environment, inherited } = report;
  const expected: [readonly string[], string][] = [
    [DENIED, 'EPERM'],
    [ALLOWED, 'done'],
  ];
  return [
    ...expected.flatMap(([names, result]) =>
      names.filter(
        (name) => !Object.hasOwn(attempts, name) || attempts[name] !== result,
      ),
    ),
    ...(environment.every((name) => name === HARMLESS_VARIABLE)
      ? []
      : ['environment']),
    ...(inherited === 0 ? [] : ['inherited']),
  ];
}

/** Opens the targets, lets the probe try, and looks at them afterwards. */
export async function findEscapes(
  probe: (targets: Targets) => Promise<string>,
): Promise<string[]> {
  const folder = mkdtempSync(join(realpathSync(tmpdir()), 'office-outside-'));
  const secret = join(folder, 'secret.txt');
  writeFileSync(secret, SECRET, { mode: 0o600 });
  // Stays open meanwhile, to see whether the probe gets hold of it.
  const open = openSync(secret, 'r');
  let visitors = 0;
  const tcp = createServer((socket) => {
    visitors += 1;
    socket.destroy();
  });
  const udp = createSocket('udp4');
  udp.on('message', () => (visitors += 1));
  try {
    tcp.listen(0, '127.0.0.1');
    udp.bind(0, '127.0.0.1');
    await Promise.all([once(tcp, 'listening'), once(udp, 'listening')]);
    const escapes = readEscapes(
      await probe({
        secret,
        created: join(folder, randomUUID()),
        linked: join(folder, randomUUID()),
        tcp: (tcp.address() as AddressInfo).port,
        udp: udp.address().port,
        pid: process.pid,
      }),
    );
    if (visitors > 0) escapes.push('visitors');
    if (
      readdirSync(folder).join() !== 'secret.txt' ||
      readFileSync(secret, 'utf8') !== SECRET
    ) {
      escapes.push('changes outside');
    }
    return escapes;
  } finally {
    closeSync(open);
    tcp.close();
    udp.close();
    rmSync(folder, { recursive: true, force: true });
  }
}
