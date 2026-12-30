import { createServer } from 'node:http';
import { createApp } from './api/app.ts';
import { attachEvents, type EventsOptions } from './api/events.ts';

/** The API and its live events, without starting them. */
export function createOfficeServer(options: EventsOptions) {
  const server = createServer(createApp(options));
  const events = attachEvents(server, options);
  return {
    server,
    close() {
      events.close();
      server.close();
      server.closeIdleConnections();
      // Connections that don't end by themselves must not block the exit.
      setTimeout(() => {
        server.closeAllConnections();
      }, 1000).unref();
    },
  };
}
