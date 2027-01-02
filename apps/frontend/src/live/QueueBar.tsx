import { use, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { chatStore } from '../chat/chatStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { cancelQueue } from '../services/live.ts';
import { useQueue, workOf } from './liveStore.ts';

/** Everyone with an unfinished request, in order. Nothing if there is none. */
export function QueueBar() {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const queue = useQueue();
  const [failed, setFailed] = useState(false);
  if (!queue || queue.length === 0) return null;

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
          const label = t.queue.cancel(name);
          return (
            <li key={agentId} data-state={work?.state} title={text}>
              <span>
                <strong>{name}</strong> {/* Short, so that everyone fits. */}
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
                    chatStore
                      .stop(agentId, csrfToken)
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
      {failed && (
        <span role="alert" className="problem">
          {t.queue.failed}
        </span>
      )}
      {queue.length > 1 && (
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
