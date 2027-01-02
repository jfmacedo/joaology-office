import { use, useEffect } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { backupStore } from '../backups/backupStore.ts';
import { chatStore } from '../chat/chatStore.ts';
import { employeeStore } from '../employees/employeeStore.ts';
import { eventStore } from '../events/eventStore.ts';
import { figureStore } from '../figures/figureStore.ts';
import { fileStore } from '../files/fileStore.ts';
import { meetingStore } from '../meetings/meetingStore.ts';
import { memoryStore } from '../memories/memoryStore.ts';
import { watchLive } from '../services/live.ts';
import { securityStore } from '../security/securityStore.ts';
import { taskStore } from '../tasks/taskStore.ts';
import { liveStore } from './liveStore.ts';

/** Keeps everything live up to date while the office is open. */
export function useLive() {
  const { refresh } = use(SessionContext);
  useEffect(() => {
    const stop = watchLive({
      onEvent: (event) => {
        switch (event.type) {
          case 'snapshot':
            liveStore.set({
              control: event.control,
              queue: event.queue,
              // Counts anew after a restart of the backend.
              states: event.states,
              approvals: event.approvals,
            });
            eventStore.addActivity(event.activity);
            // Changes may have been missed.
            chatStore.reload();
            void taskStore.load();
            void meetingStore.load();
            void figureStore.load();
            void fileStore.load();
            void memoryStore.load();
            void employeeStore.load();
            backupStore.refresh();
            securityStore.refresh();
            break;
          case 'queue':
            liveStore.set({ queue: event.queue });
            break;
          case 'states':
            liveStore.setStates(event.states);
            break;
          case 'control':
            liveStore.set({ control: event.control });
            securityStore.refresh();
            break;
          case 'approvals':
            liveStore.set({ approvals: event.approvals });
            securityStore.refresh();
            break;
          case 'activity':
            eventStore.addActivity([event.activity]);
            break;
          case 'task':
            taskStore.apply(event.task);
            void figureStore.load();
            break;
          case 'meeting':
            meetingStore.apply(event.meeting);
            break;
          case 'deleted':
            taskStore.remove(event.taskIds);
            meetingStore.remove(event.meetingIds);
            break;
          case 'files':
            void fileStore.load();
            break;
          case 'memories':
            void memoryStore.load();
            break;
          case 'permissions':
            void fileStore.load();
            void taskStore.load();
            void meetingStore.load();
            break;
          case 'agents':
            void employeeStore.load();
            break;
          case 'ai':
            // An open conversation shows which model answers.
            chatStore.reload();
            break;
          case 'backups':
            backupStore.refresh();
            securityStore.refresh();
            break;
          case 'security':
            securityStore.refresh();
            break;
          case 'figures':
            void figureStore.load();
            break;
          case 'chat':
            chatStore.apply(event.conversationId, event.event);
            break;
          case 'conversations':
            void chatStore.loadList();
        }
      },
      onLost: () => {
        liveStore.reset();
        taskStore.disconnect();
        meetingStore.disconnect();
        figureStore.disconnect();
        fileStore.disconnect();
        memoryStore.disconnect();
        backupStore.disconnect();
        securityStore.disconnect();
        // It also closes when the session has ended.
        void refresh();
      },
    });
    return () => {
      stop();
      liveStore.reset();
      taskStore.disconnect();
      meetingStore.disconnect();
      figureStore.disconnect();
      fileStore.disconnect();
      memoryStore.disconnect();
      backupStore.disconnect();
      securityStore.disconnect();
    };
  }, [refresh]);
}
