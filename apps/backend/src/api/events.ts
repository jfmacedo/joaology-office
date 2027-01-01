import { STATUS_CODES, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { EVENTS_PATH } from '@office/shared';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  hasLocalHost,
  hasTrustedOrigin,
  sessionToken,
} from '../security/requests.ts';
import type { AppOptions } from './app.ts';

/** Milliseconds between checks that the sessions are still valid. */
const CHECK_INTERVAL = 30_000;
const POLICY_VIOLATION = 1008;
const GOING_AWAY = 1001;

function refuse(socket: Duplex, status: number) {
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
}

export interface EventsOptions extends AppOptions {
  checkInterval?: number;
}

/**
 * Live events for the signed-in interface. Only the protected connection
 * exists: real events follow with the task queue.
 */
export function attachEvents(
  server: Server,
  { auth, trustedOrigins, checkInterval = CHECK_INTERVAL }: EventsOptions,
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const connections = new Map<WebSocket, { id: string; token: string }>();

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {
      socket.destroy();
    });
    const { headers } = request;
    if (
      !hasLocalHost(headers) ||
      !hasTrustedOrigin(headers, trustedOrigins, true)
    ) {
      refuse(socket, 403);
      return;
    }
    const token = sessionToken(headers);
    const session = auth.findSession(token);
    if (!session || token === undefined) {
      refuse(socket, 401);
      return;
    }
    if (request.url !== EVENTS_PATH) {
      refuse(socket, 404);
      return;
    }
    sockets.handleUpgrade(request, socket, head, (connection) => {
      connections.set(connection, { id: session.id, token });
      connection.on('close', () => connections.delete(connection));
      connection.on('error', () => {
        connection.terminate();
      });
      // The interface has nothing to say here. Changes go through the API.
      connection.on('message', () => {
        connection.close(POLICY_VIOLATION, 'No messages expected');
      });
      connection.send(JSON.stringify({ type: 'connected' }));
    });
  });

  auth.onSignOut((sessionId) => {
    for (const [connection, { id }] of connections) {
      if (id === sessionId) connection.close(POLICY_VIOLATION, 'Signed out');
    }
  });

  // Sessions also end by time, or when the password is reset.
  const timer = setInterval(() => {
    for (const [connection, { token }] of connections) {
      if (!auth.findSession(token)) {
        connection.close(POLICY_VIOLATION, 'Session ended');
      }
    }
  }, checkInterval);

  return {
    close() {
      clearInterval(timer);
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
