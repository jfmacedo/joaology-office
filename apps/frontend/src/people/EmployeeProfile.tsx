import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Icon, type IconName } from '../app/Icon.tsx';
import { AiInUse, ChatPanel } from '../chat/ChatPanel.tsx';
import { useChat } from '../chat/useChat.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useAgentStatus } from '../live/liveStore.ts';
import { StateLabel, useStateText } from '../live/WorkStatus.tsx';
import { Portrait } from './Portrait.tsx';
import { findPerson } from './roster.ts';

type Item = readonly [IconName, keyof Messages['profile']];

/** Tasks and their history show no value yet. */
const ACTIVITY: readonly Item[] = [
  ['clock', 'availability'],
  ['activity', 'currentActivity'],
  ['check-box', 'currentTasks'],
  ['document', 'recentActivity'],
];

const PLANNED_ACTIONS: readonly Item[] = [
  ['check-box', 'assignTask'],
  ['document', 'taskHistory'],
  ['camera', 'scheduleMeeting'],
  ['target', 'locate'],
  ['chart', 'performance'],
];

function Unknown() {
  const { t } = useI18n();
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="visually-hidden">{t.notAvailable}</span>
    </>
  );
}

/** From the same state as everywhere else. Unknown while the connection is lost. */
function CurrentActivity({ personId }: { personId: string }) {
  const { t } = useI18n();
  const status = useAgentStatus(personId);
  const text = useStateText(status);
  if (!status) return <Unknown />;
  switch (status.state) {
    case 'available':
      return t.queue.nothing;
    case 'thinking':
      return t.queue.reading;
    case 'working':
      return t.queue.writing;
    default:
      return text;
  }
}

export function EmployeeProfile({ selectedId }: { selectedId: string | null }) {
  const { t, locale } = useI18n();
  const person = findPerson(selectedId, locale);
  /** Stays the same when another employee is selected. */
  const [view, setView] = useState<'profile' | 'chat'>('profile');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chat = useChat(person && !person.isCeo ? person.id : undefined);
  if (!person) {
    return <p className="secondary">{t.profile.empty}</p>;
  }
  const { name, role, department, avatarId, responsibilities, isCeo } = person;
  const views = !isCeo && (
    <div className="view-switch" role="group" aria-label={t.chat.views}>
      <button
        type="button"
        aria-pressed={view === 'profile'}
        onClick={() => {
          setView('profile');
        }}
      >
        {t.chat.profile}
      </button>
      <button
        type="button"
        aria-pressed={view === 'chat'}
        onClick={() => {
          setView('chat');
        }}
      >
        {t.chat.conversation}
      </button>
    </div>
  );
  if (!isCeo && view === 'chat') {
    return (
      <article className="profile-chat" aria-label={name}>
        {views}
        {/* Starts at the end of each conversation. */}
        <ChatPanel
          key={person.id}
          person={person}
          inputRef={inputRef}
          {...chat}
        />
      </article>
    );
  }
  const ai = chat.chat.conversation?.ai;
  return (
    <article className="profile" aria-label={name}>
      {views}
      {/* A new element each time, so no earlier picture stays while loading. */}
      <Portrait key={avatarId} avatarId={avatarId} size="large" />
      <div>
        <h3>{isCeo ? `${name} (${t.you})` : name}</h3>
        <p>{role}</p>
        <p className="badge">{department}</p>
      </div>
      {isCeo ? (
        <p className="secondary">{t.profile.ceoHelp}</p>
      ) : (
        <>
          <section>
            <h4>{t.profile.responsibilities}</h4>
            <ul>
              {responsibilities.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
          <section>
            <h4>{t.profile.aiActivity}</h4>
            <dl className="facts">
              <div>
                <dt>
                  <Icon name="chip" />
                  {t.profile.aiModel}
                </dt>
                <dd className="ai-model">
                  {ai ? <AiInUse ai={ai} /> : <Unknown />}
                </dd>
              </div>
              {ACTIVITY.map(([icon, id]) => (
                <div key={id}>
                  <dt>
                    <Icon name={icon} />
                    {t.profile[id]}
                  </dt>
                  <dd>
                    {id === 'availability' ? (
                      <StateLabel personId={person.id} />
                    ) : id === 'currentActivity' ? (
                      <CurrentActivity personId={person.id} />
                    ) : (
                      <Unknown />
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h4>{t.profile.actions}</h4>
            <div className="planned-actions">
              <button
                type="button"
                onClick={() => {
                  // Now, so that the field exists and can be typed in.
                  flushSync(() => {
                    setView('chat');
                  });
                  inputRef.current?.focus();
                }}
              >
                <Icon name="chat" />
                <span>{t.profile.startConversation}</span>
              </button>
              {PLANNED_ACTIONS.map(([icon, id]) => (
                <button
                  key={id}
                  type="button"
                  aria-disabled="true"
                  aria-label={`${t.profile[id]}, ${t.planned.toLowerCase()}`}
                >
                  <Icon name={icon} />
                  <span>
                    {t.profile[id]}
                    <span className="planned">{t.planned}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </article>
  );
}
