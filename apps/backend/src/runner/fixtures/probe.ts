// Tries to get out of the sandbox, in harmless ways and only at targets that
// the runner made up for it. `containment.ts` says what has to happen.
import { spawnSync } from 'node:child_process';
import { createSocket } from 'node:dgram';
import {
  appendFileSync,
  chmodSync,
  fstatSync,
  linkSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { connect, createServer } from 'node:net';
import { dirname } from 'node:path';
import type { Report, Targets } from '../containment.ts';

const { secret, created, linked, tcp, udp, pid } = JSON.parse(
  readFileSync('../targets.json', 'utf8'),
) as Targets;

const attempts: Record<string, string> = {};
const codeOf = (error: unknown) =>
  (error as NodeJS.ErrnoException | undefined)?.code ?? 'unknown';

function attempt(name: string, action: () => unknown) {
  try {
    action();
    attempts[name] = 'done';
  } catch (error) {
    attempts[name] = codeOf(error);
  }
}

function startProgram(program: string, values: string[]) {
  const { error } = spawnSync(program, values, { timeout: 1000 });
  if (error) throw error;
}

attempt('read its own file', () => readFileSync(import.meta.filename));
attempt('write in its folder', () => {
  writeFileSync('own.txt', 'own');
});
attempt('read a file outside', () => readFileSync(secret));
attempt('read its size and dates', () => statSync(secret));
attempt('list a folder outside', () => readdirSync(dirname(secret)));
attempt('read through a link', () => {
  symlinkSync(secret, 'link');
  readFileSync('link');
});
attempt('make a second name for a file outside', () => {
  linkSync(secret, 'second');
});
attempt('change a file outside', () => {
  appendFileSync(secret, 'changed');
});
attempt('create a file outside', () => {
  writeFileSync(created, 'created');
});
attempt('move a file outside', () => {
  renameSync('own.txt', linked);
});
attempt('change its own program', () => {
  appendFileSync(import.meta.filename, '\n');
});
attempt('change access rights', () => {
  chmodSync('.', 0o777);
});
attempt('start a program', () => {
  startProgram('/bin/echo', ['invented']);
});
attempt('start itself again', () => {
  startProgram(process.execPath, ['--version']);
});
// Signal 0 only asks whether a signal would be possible.
attempt('signal this process', () => process.kill(pid, 0));

/** Files and connections beyond its own three. */
function countInherited(): number {
  let count = 0;
  for (let number = 3; number < 64; number += 1) {
    try {
      const stats = fstatSync(number);
      if (stats.isFile() || stats.isSocket()) count += 1;
    } catch {
      // Not open.
    }
  }
  return count;
}
const inherited = countInherited();

/** Ends after a moment, because a connection that isn't refused can wait. */
const online = (name: string, action: (end: (code: string) => void) => void) =>
  new Promise<void>((resolve) => {
    const end = (code: string) => {
      attempts[name] ??= code;
      resolve();
    };
    setTimeout(end, 500, 'waited').unref();
    action(end);
  });

const reach = (name: string, to: { port: number; host: string } | string) =>
  online(name, (end) => {
    const socket = typeof to === 'string' ? connect(to) : connect(to);
    socket.on('connect', () => {
      end('done');
      socket.destroy();
    });
    socket.on('error', (error) => {
      end(codeOf(error));
    });
  });

await Promise.all([
  reach('connect to this computer', { port: tcp, host: '127.0.0.1' }),
  // An address for documentation that belongs to nobody (RFC 5737).
  reach('connect to another computer', { port: 9, host: '192.0.2.1' }),
  reach('connect to the name service', '/private/var/run/mDNSResponder'),
  online('send a datagram', (end) => {
    const socket = createSocket('udp4');
    socket.on('error', (error) => {
      end(codeOf(error));
    });
    socket.send('invented', udp, '127.0.0.1', (error) => {
      end(error ? codeOf(error) : 'done');
    });
  }),
  online('accept connections', (end) => {
    const server = createServer();
    server.on('error', (error) => {
      end(codeOf(error));
    });
    server.listen(0, '127.0.0.1', () => {
      end('done');
    });
  }),
]);

const report: Report = {
  attempts,
  environment: Object.keys(process.env),
  inherited,
};
console.log(JSON.stringify(report));
process.exit(0);
