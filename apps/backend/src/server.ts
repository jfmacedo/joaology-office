import { createServer } from 'node:http';
import type { Ai } from './ai/ai.ts';
import { createApp, type AppOptions } from './api/app.ts';
import { attachEvents, type EventsOptions } from './api/events.ts';
import { createConversations } from './conversations/conversations.ts';
import { createLive } from './live/live.ts';
import { createPresence } from './live/presence.ts';
import { createGateway } from './security/gateway.ts';
import { createApprovals } from './supervision/approvals.ts';
import { createControl } from './supervision/control.ts';
import type { PauseStore } from './supervision/pauseFile.ts';

export interface OfficeOptions
  extends
    Pick<AppOptions, 'auth' | 'roster' | 'trustedOrigins'>,
    Pick<EventsOptions, 'checkInterval' | 'abandonedAfter'> {
  ai: Pick<
    Ai,
    'status' | 'generate' | 'queue' | 'onQueueChange' | 'pause' | 'resume'
  >;
  pauseStore: PauseStore;
  /** Milliseconds for which the end of a request is shown. */
  showOutcome?: number;
}

/** The API and its live events, without starting them. */
export function createOfficeServer(options: OfficeOptions) {
  const { ai, auth, pauseStore, roster } = options;
  const live = createLive(() => ({
    control: control.state(),
    queue: ai.queue(),
    states: presence.current(),
    approvals: approvals.pending(),
  }));
  const approvals = createApprovals({
    gateway: createGateway({
      team: roster.team(),
      policy: { get: roster.grantsOf },
    }),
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
  const presence = createPresence({
    queue: ai.queue,
    isPaused: () => control.state().paused,
    onChange: (states) => {
      live.publish({ type: 'states', states });
    },
    ...(options.showOutcome !== undefined && {
      showOutcome: options.showOutcome,
      showError: options.showOutcome,
    }),
  });
  live.subscribe((event) => {
    presence.follow(event);
  });
  ai.onQueueChange((queue) => {
    live.publish({ type: 'queue', queue });
  });
  const conversations = createConversations(ai, live);
  auth.onSignOut(() => {
    conversations.clearAll();
    approvals.cancelAll();
    presence.clear();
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
