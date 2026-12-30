import { createServer } from 'node:http';
import type { Ai } from './ai/ai.ts';
import { createApp, type AppOptions } from './api/app.ts';
import { attachEvents, type EventsOptions } from './api/events.ts';
import { createConversations } from './conversations/conversations.ts';
import { createLive } from './live/live.ts';

export interface OfficeOptions
  extends
    Pick<AppOptions, 'auth' | 'trustedOrigins'>,
    Pick<EventsOptions, 'checkInterval' | 'abandonedAfter'> {
  ai: Pick<Ai, 'status' | 'generate' | 'queue' | 'onQueueChange'>;
}

/** The API and its live events, without starting them. */
export function createOfficeServer(options: OfficeOptions) {
  const { ai, auth } = options;
  const live = createLive(ai.queue);
  ai.onQueueChange((queue) => {
    live.publish({ type: 'queue', queue });
  });
  const conversations = createConversations(ai, live);
  auth.onSignOut(() => {
    conversations.clearAll();
  });
  const server = createServer(createApp({ ...options, conversations }));
  const events = attachEvents(server, {
    ...options,
    live,
    onAbandoned: conversations.stopAll,
  });
  return {
    server,
    close() {
      // Otherwise the backend would run until the last answer is written.
      conversations.stopAll();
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
