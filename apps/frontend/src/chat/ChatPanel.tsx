import {
  isAiProblem,
  isAnswering,
  LONGEST_QUESTION,
  type AiProblem,
  type AiStatus,
  type ChatTurn,
} from '@office/shared';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '../app/Icon.tsx';
import { FilePicker, UsedFiles } from '../files/FilePicker.tsx';
import { SuggestMemories } from '../memories/SuggestMemories.tsx';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useControl, useQueue, workOf } from '../live/liveStore.ts';
import { Dots, StateLabel } from '../live/WorkStatus.tsx';
import { Portrait } from '../people/Portrait.tsx';
import type { Person } from '../people/roster.ts';
import { AnswerText } from './AnswerText.tsx';
import { chatStore, isNew } from './chatStore.ts';
import { ConversationBar } from './ConversationBar.tsx';
import type { useChat } from './useChat.ts';

function problemText({ chat }: Messages, problem: AiProblem, ai?: AiStatus) {
  return problem === 'unavailable'
    ? chat.unavailable(ai && 'service' in ai ? ai.service : 'AI')
    : chat.problems[problem];
}

/** Which model answers, and whether it can. */
export function AiInUse({ ai }: { ai: AiStatus }) {
  const { t } = useI18n();
  if (ai.status === 'disabled') return t.chat.problems.disabled;
  return (
    <>
      {ai.service} · {ai.model}
      <span className="secondary">
        {ai.simulated
          ? t.chat.simulated
          : ai.local
            ? t.chat.local
            : t.chat.remote}
      </span>
    </>
  );
}

interface TurnProps {
  turn: ChatTurn;
  name: string;
  /** In words, while the message waits in the queue. */
  waiting: string;
  ai: AiStatus;
  /** Only for the last message, while nobody answers. */
  onRetry?: (() => void) | undefined;
}

function Turn({ turn, name, waiting, ai, onRetry }: TurnProps) {
  const { t, format } = useI18n();
  const { question, answer, state, memories, files, simulated } = turn;
  return (
    <li>
      <div className="bubble" data-from="ceo">
        <span className="visually-hidden">{t.you}: </span>
        <p>{question}</p>
      </div>
      {answer && (
        <div className="bubble" data-from="agent">
          <span className="visually-hidden">{name}: </span>
          <AnswerText text={answer} />
        </div>
      )}
      {isAnswering(turn) && (
        <p className="chat-note">
          {state === 'waiting' ? <Icon name="clock" /> : <Dots />}
          {state === 'waiting'
            ? waiting
            : state === 'reading'
              ? t.chat.reading(name)
              : t.chat.writing(name)}
        </p>
      )}
      {memories !== undefined && (
        <p className="chat-note">
          <Icon name="bookmark" />
          {t.memories.used(format.number(memories), memories === 1)}
        </p>
      )}
      {files && (
        <p className="chat-note">
          <Icon name="document" />
          <span>
            <UsedFiles files={files} />
          </span>
        </p>
      )}
      {simulated && (
        <p className="chat-note">
          <Icon name="chip" />
          {t.chat.simulated}
        </p>
      )}
      {state === 'cut_off' && (
        <p className="chat-note" data-problem="true">
          {t.chat.cutOff}
        </p>
      )}
      {(isAiProblem(state) ||
        state === 'interrupted' ||
        state === 'file_revoked' ||
        state === 'file_unusable') && (
        <p
          className="chat-note"
          data-problem={state !== 'cancelled' && state !== 'paused'}
        >
          {state === 'interrupted'
            ? t.chat.interrupted
            : state === 'file_revoked' || state === 'file_unusable'
              ? t.chat.problems[state]
              : problemText(t, state, ai)}
          {onRetry && (
            <button type="button" onClick={onRetry}>
              {t.chat.tryAgain}
            </button>
          )}
        </p>
      )}
    </li>
  );
}

/** Asks first, because a deleted conversation cannot be brought back. */
function DeleteConversation({ onDelete }: { onDelete: () => void }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        className="icon-button"
        aria-label={t.chat.remove}
        title={t.chat.remove}
        onClick={() => {
          setAsking(true);
        }}
      >
        <Icon name="trash" />
      </button>
    );
  }
  return (
    <span className="chat-confirm" role="group" aria-label={t.chat.remove}>
      <button
        type="button"
        autoFocus
        onClick={() => {
          setAsking(false);
          onDelete();
        }}
      >
        {t.chat.confirmRemove}
      </button>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
        }}
      >
        {t.settings.cancel}
      </button>
    </span>
  );
}

interface ChatPanelProps extends ReturnType<typeof useChat> {
  person: Person;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}

/** Talking to one employee. Everything shown comes from the backend. */
export function ChatPanel({
  person,
  inputRef,
  chatId,
  chat,
  csrfToken,
  report,
}: ChatPanelProps) {
  const { t, locale, format } = useI18n();
  const { id, name, role, avatarId, teaches } = person;
  const { conversation, draft, files, asking, failure } = chat;
  const work = workOf(useQueue(), id);
  const listRef = useRef<HTMLDivElement>(null);
  /** Follows the answer, unless the owner has scrolled up to read. */
  const followRef = useRef(true);
  /** Distance from the end, so that adding earlier messages moves nothing. */
  const fromEndRef = useRef<number | undefined>(undefined);
  const turns = conversation?.turns ?? [];
  const last = turns.at(-1);
  const firstRead = turns.findIndex(
    (turn) => turn.id >= (conversation?.readFrom ?? 0),
  );
  const answering = last !== undefined && isAnswering(last);
  const paused = useControl()?.paused === true;
  const [showsFiles, setShowsFiles] = useState(false);
  /** The queue takes one request for each employee. */
  const onTask = work?.taskId !== undefined;
  const inMeeting = work?.meetingId !== undefined;
  const onMemory = work?.memory === true;
  const elsewhere =
    work?.conversationId !== undefined && work.conversationId !== chatId;
  const archived = typeof conversation?.archivedAt === 'number';
  const free =
    conversation !== undefined &&
    !asking &&
    !answering &&
    !paused &&
    !onTask &&
    !onMemory &&
    !inMeeting &&
    !elsewhere &&
    !archived;
  const waiting =
    work?.state === 'waiting' && !elsewhere
      ? t.queue.waiting(format.number(work.position ?? 1))
      : t.queue.inLine;
  const stopLabel =
    last?.state === 'waiting' ? t.chat.cancelRequest : t.chat.stop;

  useLayoutEffect(() => {
    // Each conversation starts at its end.
    followRef.current = true;
  }, [chatId]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (fromEndRef.current !== undefined) {
      list.scrollTop = list.scrollHeight - fromEndRef.current;
      fromEndRef.current = undefined;
    } else if (followRef.current) list.scrollTop = list.scrollHeight;
  }, [conversation]);

  const ask = (text: string, files?: readonly string[]) => {
    const question = text.trim();
    if (!question || !free || chatId === undefined) return;
    followRef.current = true;
    // Makes room for the answer. How many there are stays visible.
    setShowsFiles(false);
    void report(chatStore.ask(chatId, question, locale, csrfToken, files));
  };

  return (
    <div className="chat">
      <div className="chat-header">
        <Portrait avatarId={avatarId} size="small" />
        <div>
          <h3>{name}</h3>
          <p className="secondary">{role}</p>
          <p className="secondary">
            <StateLabel personId={id} />
          </p>
        </div>
        {chatId !== undefined && !isNew(chatId) && !answering && (
          <DeleteConversation
            key={chatId}
            onDelete={() => {
              void report(chatStore.remove(chatId, csrfToken));
              inputRef.current?.focus();
            }}
          />
        )}
      </div>
      {chatId !== undefined && (
        <ConversationBar
          agentId={id}
          chatId={chatId}
          conversation={conversation}
          answering={answering}
          csrfToken={csrfToken}
          report={report}
          onNew={() => {
            inputRef.current?.focus();
          }}
        />
      )}
      {conversation && (
        <p className="chat-ai" data-status={conversation.ai.status}>
          <Icon name="chip" />
          <span>
            <AiInUse ai={conversation.ai} />
          </span>
        </p>
      )}
      <div
        ref={listRef}
        className="chat-list"
        role="region"
        aria-label={t.chat.list(name)}
        tabIndex={0}
        onScroll={({ currentTarget: list }) => {
          followRef.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 40;
        }}
      >
        {conversation && turns.length === 0 && (
          <div className="empty">
            <p>{t.chat.empty(name)}</p>
            <p>{t.chat.kept}</p>
            {teaches.length > 0 && (
              <div
                className="practice"
                role="group"
                aria-label={t.chat.practice}
              >
                <span>{t.chat.practice}</span>
                {teaches.map((code) => {
                  const language = languageName(code, locale);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        if (chatId === undefined) return;
                        chatStore.setDraft(chatId, t.chat.practise(language));
                        inputRef.current?.focus();
                      }}
                    >
                      {language}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {conversation?.earlier && chatId !== undefined && (
          <button
            type="button"
            className="chat-earlier"
            onClick={() => {
              const list = listRef.current;
              if (list) {
                followRef.current = false;
                fromEndRef.current = list.scrollHeight - list.scrollTop;
              }
              void report(chatStore.loadEarlier(chatId));
            }}
          >
            {t.chat.earlier}
          </button>
        )}
        {conversation && (
          <ol>
            {turns.map((turn, index) => [
              index > 0 && index === firstRead && (
                <li key="read-from" className="chat-divider">
                  {t.chat.readFrom(name)}
                </li>
              ),
              <Turn
                key={turn.id}
                turn={turn}
                name={name}
                waiting={waiting}
                ai={conversation.ai}
                onRetry={
                  turn === last && free
                    ? () => {
                        ask(
                          turn.question,
                          turn.files?.flatMap(({ id }) => id ?? []) ?? [],
                        );
                      }
                    : undefined
                }
              />,
            ])}
          </ol>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {last?.state === 'waiting' && waiting}
        {last?.state === 'reading' && t.chat.reading(name)}
        {last?.state === 'complete' && t.chat.answered(name)}
      </p>
      <div role="alert" className="problem">
        {paused
          ? t.supervision.chatPaused
          : onTask
            ? t.chat.onTask(name)
            : inMeeting
              ? t.chat.inMeeting(name)
              : elsewhere
                ? t.chat.elsewhere(name)
                : // Refused because of a pause that is over now.
                  failure && failure !== 'paused'
                  ? failure === 'outdated'
                    ? t.chat.outdated
                    : t.conversations.failures[failure]
                  : conversation?.ai.status === 'problem' &&
                    // Otherwise the last answer already says it.
                    (!last || last.state === 'complete') &&
                    problemText(t, conversation.ai.problem, conversation.ai)}
      </div>
      {turns.length > 0 && !answering && chatId !== undefined && (
        <SuggestMemories
          key={chatId}
          agentId={id}
          name={name}
          source={{ type: 'conversation', conversationId: chatId }}
        />
      )}
      {conversation && archived && (
        <p className="chat-note">
          {t.conversations.archivedNote}
          <button
            type="button"
            onClick={() => {
              void report(chatStore.archive(conversation, false, csrfToken));
            }}
          >
            {t.conversations.unarchive}
          </button>
        </p>
      )}
      {conversation && chatId !== undefined && !archived && (
        <details
          className="chat-files"
          open={showsFiles}
          onToggle={({ currentTarget }) => {
            setShowsFiles(currentTarget.open);
          }}
        >
          <summary>
            {files.length > 0
              ? t.files.attach.count(format.number(files.length))
              : t.files.attach.title}
          </summary>
          <FilePicker
            key={chatId}
            agentId={id}
            value={files}
            onChange={(chosen) => {
              chatStore.attach(chatId, chosen);
            }}
          />
        </details>
      )}
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          ask(draft);
        }}
      >
        <textarea
          ref={inputRef}
          name="question"
          rows={2}
          maxLength={LONGEST_QUESTION}
          aria-label={t.chat.message(name)}
          placeholder={t.chat.message(name)}
          title={t.chat.keys}
          value={draft}
          onChange={({ target }) => {
            if (chatId !== undefined) chatStore.setDraft(chatId, target.value);
          }}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              // Enter also ends the input of an accent or a character.
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              ask(draft);
            }
          }}
        />
        {answering ? (
          <button
            type="button"
            aria-label={stopLabel}
            title={stopLabel}
            onClick={() => {
              if (chatId === undefined) return;
              void report(chatStore.stop(chatId, csrfToken));
            }}
          >
            <Icon name="stop" />
          </button>
        ) : (
          <button
            type="submit"
            className="primary"
            aria-label={t.chat.send}
            title={t.chat.send}
            disabled={!free || !draft.trim()}
          >
            <Icon name="send" />
          </button>
        )}
      </form>
      <p className="chat-disclaimer">{t.chat.disclaimer}</p>
    </div>
  );
}

function languageName(code: string, locale: string): string {
  return new Intl.DisplayNames(locale, { type: 'language' }).of(code) ?? code;
}
