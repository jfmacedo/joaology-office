import { STATUS_CODES, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { EVENTS_PATH } from '@office/shared';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  hasLocalHost,
  hasTrustedOrigin,
  sessionToken,
} from '../security/requests.ts';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import type { Auth } from '../auth/auth.ts';
import type { Live } from '../live/live.ts';

/** Milliseconds between checks that the sessions are still valid. */
const CHECK_INTERVAL = 30_000;
/** Milliseconds without any open page. Long enough to reload one. */
const ABANDONED_AFTER = 30_000;
const POLICY_VIOLATION = 1008;
const GOING_AWAY = 1001;

function refuse(socket: Duplex, status: number) {
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
}

export interface EventsOptions {
  auth: Auth;
  audit?: Recorder;
  live: Pick<Live, 'snapshot' | 'subscribe'>;
  /** Pages that may listen. */
  trustedOrigins: readonly string[];
  /** Nobody has had the office open for a while. */
  onAbandoned: () => void;
  checkInterval?: number;
  abandonedAfter?: number;
}

/**
 * Live events for the signed-in interface: a snapshot first, and then every
 * change. The connection only sends.
 */
export function attachEvents(
  server: Server,
  {
    auth,
    audit = NO_AUDIT,
    live,
    trustedOrigins,
    onAbandoned,
    checkInterval = CHECK_INTERVAL,
    abandonedAfter = ABANDONED_AFTER,
  }: EventsOptions,
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const connections = new Map<WebSocket, { id: string; token: string }>();

  let abandoned: ReturnType<typeof setTimeout> | undefined;

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {
      socket.destroy();
    });
    const { headers } = request;
    if (
      !hasLocalHost(headers) ||
      !hasTrustedOrigin(headers, trustedOrigins, true)
    ) {
      audit.record({ type: 'request-refused', reason: 'forbidden_origin' });
      refuse(socket, 403);
      return;
    }
    const token = sessionToken(headers);
    const session = auth.findSession(token);
    if (!session || token === undefined) {
      audit.record({ type: 'request-refused', reason: 'not_authenticated' });
      refuse(socket, 401);
      return;
    }
    if (request.url !== EVENTS_PATH) {
      refuse(socket, 404);
      return;
    }
    sockets.handleUpgrade(request, socket, head, (connection) => {
      // Before the page is added: making it can find a change and report it at
      // once, and a page must never hear that first. Nothing is missed between
      // the two, because nothing else runs in this moment.
      const snapshot = JSON.stringify(live.snapshot());
      connections.set(connection, { id: session.id, token });
      clearTimeout(abandoned);
      connection.on('close', () => {
        connections.delete(connection);
        if (connections.size > 0) return;
        clearTimeout(abandoned);
        abandoned = setTimeout(onAbandoned, abandonedAfter);
        abandoned.unref();
      });
      connection.on('error', () => {
        connection.terminate();
      });
      // The interface has nothing to say here. Changes go through the API.
      connection.on('message', () => {
        connection.close(POLICY_VIOLATION, 'No messages expected');
      });
      connection.send(snapshot);
    });
  });

  auth.onSignOut((sessionId) => {
    for (const [connection, { id }] of connections) {
      if (id === sessionId) connection.close(POLICY_VIOLATION, 'Signed out');
    }
  });

  /** Sessions also end by time, or when the password is reset. */
  const closeEnded = () => {
    for (const [connection, { token }] of connections) {
      if (!auth.findSession(token)) {
        connection.close(POLICY_VIOLATION, 'Session ended');
      }
    }
  };
  const timer = setInterval(closeEnded, checkInterval);

  const unsubscribe = live.subscribe((event) => {
    // Before anything is sent, because it can hold private text.
    closeEnded();
    const data = JSON.stringify(event);
    for (const connection of connections.keys()) {
      if (connection.readyState === connection.OPEN) connection.send(data);
    }
  });

  return {
    close() {
      clearInterval(timer);
      clearTimeout(abandoned);
      unsubscribe();
      for (const connection of connections.keys()) {
        connection.close(GOING_AWAY);
        // For a browser that doesn't answer.
        setTimeout(() => {
          connection.terminate();
        }, 1000).unref();
      }
    },
  };
}
