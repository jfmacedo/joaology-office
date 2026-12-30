import { useEffect, useRef, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { usePreference } from '../config/usePreference.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Count, EventTime, LevelIcon } from './EventParts.tsx';
import { eventStore, type Notice } from './eventStore.ts';
import { useEvents } from './useEvents.ts';

/** The bell in the top bar, and the list that it opens. */
export function NotificationCenter() {
  const { t, format } = useI18n();
  const notices = useEvents('notices');
  const [showCount] = usePreference('unreadCount');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const unread = notices.filter(({ read }) => !read).length;

  useEffect(() => {
    if (!open) return;
    const closeOutside = ({ target }: PointerEvent) => {
      if (!rootRef.current?.contains(target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="notifications"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        setOpen(false);
        bellRef.current?.focus();
      }}
    >
      <button
        ref={bellRef}
        type="button"
        className="icon-button"
        aria-label={
          unread > 0
            ? t.notifications.unread(format.number(unread))
            : t.notifications.title
        }
        title={t.notifications.title}
        aria-expanded={open}
        aria-controls="notifications"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name="bell" />
        {showCount && unread > 0 && (
          <span className="unread-count" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <section
        id="notifications"
        className="notification-list"
        aria-label={t.notifications.title}
        hidden={!open}
      >
        <NoticeList notices={notices} unread={unread} />
      </section>
    </div>
  );
}

interface NoticeListProps {
  notices: readonly Notice[];
  unread: number;
}

export function NoticeList({ notices, unread }: NoticeListProps) {
  const { t } = useI18n();
  return (
    <>
      <div className="notification-header">
        <h2>{t.notifications.title}</h2>
        <button
          type="button"
          aria-disabled={unread === 0}
          onClick={eventStore.markAllRead}
        >
          {t.notifications.markAllRead}
        </button>
        <button
          type="button"
          aria-disabled={notices.length === 0}
          onClick={eventStore.clearNotices}
        >
          {t.notifications.clear}
        </button>
      </div>
      {notices.length === 0 ? (
        <p className="empty">{t.notifications.empty}</p>
      ) : (
        <ul>
          {notices.map(({ id, at, level, event, count, read, demo }) => (
            <li key={id} data-read={read}>
              <LevelIcon level={level} />
              <div>
                <p>
                  {demo && <span className="demo-tag">{t.demo}</span>}{' '}
                  {t.events[event]} <Count count={count} />
                </p>
                <EventTime at={at} />
              </div>
              {read ? (
                <span className="secondary">{t.notifications.read}</span>
              ) : (
                <button
                  type="button"
                  aria-label={`${t.notifications.markRead}: ${t.events[event]}`}
                  onClick={() => {
                    eventStore.markRead(id);
                  }}
                >
                  {t.notifications.markRead}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="notification-footer">
        <button type="button" onClick={eventStore.showExamples}>
          {t.notifications.showExamples}
        </button>
        <span className="secondary">{t.notifications.examplesHelp}</span>
      </div>
    </>
  );
}
