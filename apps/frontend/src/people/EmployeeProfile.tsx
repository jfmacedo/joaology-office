import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Icon, type IconName } from '../app/Icon.tsx';
import { AiInUse, ChatPanel } from '../chat/ChatPanel.tsx';
import { useChat } from '../chat/useChat.ts';
import { EmployeeDialog } from '../employees/EmployeeDialog.tsx';
import { useResponsibilities } from '../employees/employeeStore.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { PerformanceDialog } from '../figures/PerformanceDialog.tsx';
import { openFiles } from '../files/fileStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useAgentStatus, useQueue, workOf } from '../live/liveStore.ts';
import { StateLabel, useStateText } from '../live/WorkStatus.tsx';
import { openMeetings } from '../meetings/meetingStore.ts';
import { openMemories } from '../memories/memoryStore.ts';
import { openTasks, useCurrentTasks } from '../tasks/taskStore.ts';
import { Portrait } from './Portrait.tsx';
import { findPerson } from './roster.ts';

type Item = readonly [IconName, keyof Messages['profile']];

const ACTIVITY: readonly Item[] = [
  ['clock', 'availability'],
  ['activity', 'currentActivity'],
  ['check-box', 'currentTasks'],
  ['document', 'recentActivity'],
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
  const work = workOf(useQueue(), personId);
  const taskId = work?.taskId;
  const task = useCurrentTasks()?.find(({ id }) => id === taskId);
  if (!status) return <Unknown />;
  if (task && (status.state === 'thinking' || status.state === 'working')) {
    return t.tasks.worksOn(task.title);
  }
  if (
    (status.meeting && status.meeting.role !== 'busy') ||
    (work?.meetingId && status.state !== 'queued')
  ) {
    return t.meetings.inOne;
  }
  if (work?.memory && status.state !== 'queued') return t.memories.lookingNow;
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

/** More are only counted, so that the panel stays short. */
const MOST_SHOWN = 3;

/** The open tasks, each of which can be opened. */
function CurrentTasks({ personId }: { personId: string }) {
  const { t, format } = useI18n();
  const tasks = useCurrentTasks();
  if (!tasks) return <Unknown />;
  const open = tasks.filter(
    ({ assigneeId, state }) =>
      assigneeId === personId &&
      state !== 'completed' &&
      state !== 'failed' &&
      state !== 'cancelled',
  );
  if (open.length === 0) return t.tasks.none;
  // What runs now comes first.
  const shown = open
    .toSorted(
      (one, other) =>
        Number(other.state === 'running') - Number(one.state === 'running'),
    )
    .slice(0, MOST_SHOWN);
  return (
    <ul>
      {shown.map(({ id, title, state }) => (
        <li key={id}>
          <button
            type="button"
            className="task-title"
            onClick={() => {
              openTasks({
                assigneeId: personId,
                dialog: { kind: 'task', id },
              });
            }}
          >
            {title}
          </button>{' '}
          <span className="secondary">{t.tasks.states[state]}</span>
        </li>
      ))}
      {open.length > shown.length && (
        <li className="secondary">
          {t.tasks.more(format.number(open.length - shown.length))}
        </li>
      )}
    </ul>
  );
}

/** The task that ended last. */
function RecentTask({ personId }: { personId: string }) {
  const { t } = useI18n();
  const tasks = useCurrentTasks();
  if (!tasks) return <Unknown />;
  const last = tasks
    .filter(
      ({ assigneeId, state }) =>
        assigneeId === personId &&
        (state === 'completed' || state === 'failed' || state === 'cancelled'),
    )
    .toSorted((one, other) => other.updatedAt - one.updatedAt)[0];
  return last ? `${t.tasks.states[last.state]}: ${last.title}` : t.tasks.none;
}

interface EmployeeProfileProps {
  selectedId: string | null;
  /** The camera follows this person. */
  followed: boolean;
  onFollow: (follow: boolean) => void;
}

export function EmployeeProfile({
  selectedId,
  followed,
  onFollow,
}: EmployeeProfileProps) {
  const { t, locale } = useI18n();
  const person = findPerson(selectedId, locale);
  /** Stays the same when another employee is selected. */
  const [view, setView] = useState<'profile' | 'chat'>('profile');
  const [performance, setPerformance] = useState(false);
  const [editing, setEditing] = useState(false);
  const responsibilitiesOf = useResponsibilities();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chat = useChat(person && !person.isCeo ? person.id : undefined);
  if (!person) {
    return <p className="secondary">{t.profile.empty}</p>;
  }
  const { name, role, department, avatarId, isCeo } = person;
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
              {responsibilitiesOf(person).map((text) => (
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
                    ) : id === 'currentTasks' ? (
                      <CurrentTasks personId={person.id} />
                    ) : (
                      <RecentTask personId={person.id} />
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
              <button
                type="button"
                onClick={() => {
                  openTasks({
                    assigneeId: person.id,
                    dialog: { kind: 'new' },
                  });
                }}
              >
                <Icon name="check-box" />
                <span>{t.profile.assignTask}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  openTasks({ assigneeId: person.id });
                }}
              >
                <Icon name="document" />
                <span>{t.profile.taskHistory}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  openFiles({ agentId: person.id });
                }}
              >
                <Icon name="folder" />
                <span>{t.files.title}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  openMemories({ agentId: person.id });
                }}
              >
                <Icon name="bookmark" />
                <span>{t.memories.title}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                }}
              >
                <Icon name="sliders" />
                <span>{t.employee.action}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPerformance(true);
                }}
              >
                <Icon name="chart" />
                <span>{t.profile.performance}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFollow(!followed);
                }}
              >
                <Icon name="target" />
                <span>
                  {followed ? t.profile.stopFollowing : t.profile.locate}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  openMeetings({ kind: 'new', agentId: person.id });
                }}
              >
                <Icon name="camera" />
                <span>{t.meetings.create}</span>
              </button>
            </div>
          </section>
          {editing && (
            <EmployeeDialog
              key={person.id}
              person={person}
              onClose={() => {
                setEditing(false);
              }}
            />
          )}
          {performance && (
            <PerformanceDialog
              person={person}
              onClose={() => {
                setPerformance(false);
              }}
            />
          )}
        </>
      )}
    </article>
  );
}
