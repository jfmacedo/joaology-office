import { use, useEffect } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { chatStore } from '../chat/chatStore.ts';
import { eventStore } from '../events/eventStore.ts';
import { watchLive } from '../services/live.ts';
import { liveStore } from './liveStore.ts';

/** Keeps everything live up to date while the office is open. */
export function useLive() {
  const { refresh } = use(SessionContext);
  useEffect(() => {
    const stop = watchLive({
      onEvent: (event) => {
        switch (event.type) {
          case 'snapshot':
            liveStore.setQueue(event.queue);
            eventStore.addAgentActivity(event.activity);
            // Changes may have been missed.
            chatStore.reload();
            break;
          case 'queue':
            liveStore.setQueue(event.queue);
            break;
          case 'activity':
            eventStore.addAgentActivity([event.activity]);
            break;
          case 'chat':
            chatStore.apply(event.agentId, event.event);
        }
      },
      onLost: () => {
        liveStore.setQueue(undefined);
        // It also closes when the session has ended.
        void refresh();
      },
    });
    return () => {
      stop();
      liveStore.setQueue(undefined);
    };
  }, [refresh]);
}
