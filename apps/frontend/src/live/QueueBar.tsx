import { use, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { chatStore } from '../chat/chatStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { stopSuggesting } from '../services/memories.ts';
import { cancelQueue } from '../services/live.ts';
import { stopMeeting } from '../services/meetings.ts';
import { cancelTask } from '../services/tasks.ts';
import { useCurrentTasks } from '../tasks/taskStore.ts';
import { useQueue, workOf } from './liveStore.ts';

/** Everyone with an unfinished request, in order. Nothing if there is none. */
export function QueueBar() {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const queue = useQueue();
  const [failed, setFailed] = useState(false);
  const tasks = useCurrentTasks();
  if (!queue || queue.length === 0) return null;

  /** Saved tasks that are not given to the AI yet. */
  const later =
    tasks?.filter(
      ({ id, state }) =>
        state === 'queued' && !queue.some(({ taskId }) => taskId === id),
    ).length ?? 0;
  const after = async (done: Promise<boolean>) => {
    const worked = await done;
    setFailed(!worked);
    // The session may have ended.
    if (!worked) await refresh();
  };
  return (
    <div className="queue-bar" role="group" aria-label={t.queue.title}>
      <span className="secondary">{t.queue.title}</span>
      <ol>
        {queue.map(({ agentId }) => {
          const work = workOf(queue, agentId);
          const name = findPerson(agentId, locale)?.name ?? agentId;
          const text =
            work?.position === undefined
              ? t.queue[work?.state === 'writing' ? 'writing' : 'reading']
              : t.queue.waiting(format.number(work.position));
          const taskId = work?.taskId;
          const meetingId = work?.meetingId;
          const label = taskId
            ? t.queue.cancelTask(name)
            : meetingId
              ? t.queue.stopMeeting(name)
              : t.queue.cancel(name);
          return (
            <li key={agentId} data-state={work?.state} title={text}>
              <span>
                <strong>{name}</strong> {taskId && `${t.queue.task} `}
                {meetingId && `${t.activity.kinds.meeting} `}
                {work?.memory && `${t.activity.kinds.memory} `}
                {/* Short, so that everyone fits. */}
                {work?.position !== undefined && (
                  <span aria-hidden="true">{format.number(work.position)}</span>
                )}
                {work && (
                  <span className={work.position ? 'visually-hidden' : ''}>
                    {text}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label={label}
                title={label}
                onClick={() => {
                  void after(
                    taskId
                      ? cancelTask(taskId, csrfToken).then(
                          // It has just ended, so there is nothing to cancel.
                          (answer) =>
                            typeof answer !== 'string' || answer === 'outdated',
                        )
                      : meetingId
                        ? stopMeeting(meetingId, csrfToken).then(
                            (answer) =>
                              typeof answer !== 'string' ||
                              answer === 'outdated',
                          )
                        : work?.memory
                          ? stopSuggesting(agentId, csrfToken).then(
                              (answer) => answer === true,
                            )
                          : chatStore
                              .stop(work?.conversationId ?? '', csrfToken)
                              .then((failure) => failure === undefined),
                  );
                }}
              >
                <Icon name="close" />
              </button>
            </li>
          );
        })}
      </ol>
      {later > 0 && (
        <span className="secondary">
          {t.queue.tasksLater(format.number(later))}
        </span>
      )}
      {failed && (
        <span role="alert" className="problem">
          {t.queue.failed}
        </span>
      )}
      {queue.length + later > 1 && (
        <button
          type="button"
          onClick={() => {
            void after(cancelQueue(csrfToken));
          }}
        >
          {t.queue.cancelAll}
        </button>
      )}
    </div>
  );
}
