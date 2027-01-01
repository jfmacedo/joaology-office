import { createServer } from 'node:http';
import type { Ai } from './ai/ai.ts';
import { createApp, type AppOptions } from './api/app.ts';
import { attachEvents, type EventsOptions } from './api/events.ts';
import { createConversations } from './conversations/conversations.ts';
import { createLive } from './live/live.ts';
import { createApprovals } from './supervision/approvals.ts';
import { createControl } from './supervision/control.ts';
import type { PauseStore } from './supervision/pauseFile.ts';

export interface OfficeOptions
  extends
    Pick<AppOptions, 'auth' | 'trustedOrigins'>,
    Pick<EventsOptions, 'checkInterval' | 'abandonedAfter'> {
  ai: Pick<
    Ai,
    'status' | 'generate' | 'queue' | 'onQueueChange' | 'pause' | 'resume'
  >;
  pauseStore: PauseStore;
}

/** The API and its live events, without starting them. */
export function createOfficeServer(options: OfficeOptions) {
  const { ai, auth, pauseStore } = options;
  const live = createLive(() => ({
    control: control.state(),
    queue: ai.queue(),
    approvals: approvals.pending(),
  }));
  const approvals = createApprovals({
    isPaused: () => control.state().paused,
    onChange: (pending) => {
      live.publish({ type: 'approvals', approvals: pending });
    },
    onEvent: ({ agentId, test }, event) => {
      live.add({ agentId, event, test });
    },
  });
  const control = createControl({
    ai,
    store: pauseStore,
    onChange: (state) => {
      live.publish({ type: 'control', control: state });
      live.add({ event: state.paused ? 'office-paused' : 'office-resumed' });
      if (state.paused) approvals.cancelAll();
    },
  });
  ai.onQueueChange((queue) => {
    live.publish({ type: 'queue', queue });
  });
  const conversations = createConversations(ai, live);
  auth.onSignOut(() => {
    conversations.clearAll();
    approvals.cancelAll();
  });
  const server = createServer(
    createApp({ ...options, conversations, control, approvals }),
  );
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
