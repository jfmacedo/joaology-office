import { useEffect, useRef, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { Count, EventTime, LevelIcon } from './EventParts.tsx';
import { eventStore, type Notice } from './eventStore.ts';
import { useEvents } from './useEvents.ts';

/** The bell in the top bar, and the list that it opens. */
export function NotificationCenter() {
  const notices = useEvents('notices');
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
            ? `Notifications, ${String(unread)} unread`
            : 'Notifications'
        }
        title="Notifications"
        aria-expanded={open}
        aria-controls="notifications"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name="bell" />
        {unread > 0 && (
          <span className="unread-count" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <section
        id="notifications"
        className="notification-list"
        aria-label="Notifications"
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
  return (
    <>
      <div className="notification-header">
        <h2>Notifications</h2>
        <button
          type="button"
          aria-disabled={unread === 0}
          onClick={eventStore.markAllRead}
        >
          Mark all as read
        </button>
        <button
          type="button"
          aria-disabled={notices.length === 0}
          onClick={eventStore.clearNotices}
        >
          Clear
        </button>
      </div>
      {notices.length === 0 ? (
        <p className="empty">
          No notifications. Problems with the backend or the 3D view will appear
          here.
        </p>
      ) : (
        <ul>
          {notices.map(({ id, at, level, text, count, read, demo }) => (
            <li key={id} data-read={read}>
              <LevelIcon level={level} />
              <div>
                <p>
                  {demo && <span className="demo-tag">Demo</span>} {text}{' '}
                  <Count count={count} />
                </p>
                <EventTime at={at} />
              </div>
              {read ? (
                <span className="secondary">Read</span>
              ) : (
                <button
                  type="button"
                  aria-label={`Mark as read: ${text}`}
                  onClick={() => {
                    eventStore.markRead(id);
                  }}
                >
                  Mark as read
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="notification-footer">
        <button type="button" onClick={eventStore.showExamples}>
          Show examples
        </button>
        <span className="secondary">Adds three labelled demo notices.</span>
      </div>
    </>
  );
}
