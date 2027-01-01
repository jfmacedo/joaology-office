import {
  isAnswering,
  LONGEST_QUESTION,
  type AiProblem,
  type AiStatus,
  type ChatTurn,
} from '@office/shared';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '../app/Icon.tsx';
import { usePreference } from '../config/usePreference.ts';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from '../people/Portrait.tsx';
import { findPerson, type Person } from '../people/roster.ts';
import { AnswerText } from './AnswerText.tsx';
import { chatStore } from './chatStore.ts';
import { useAskingId, type useChat } from './useChat.ts';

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

function Dots() {
  const [motion] = usePreference('motion');
  const prefersReduced = usePrefersReducedMotion();
  const still = motion === 'reduced' || (motion === 'system' && prefersReduced);
  return (
    <span className="dots" data-still={still} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

interface TurnProps {
  turn: ChatTurn;
  name: string;
  ai: AiStatus;
  /** Only for the last message, while nobody answers. */
  onRetry?: (() => void) | undefined;
}

function Turn({ turn, name, ai, onRetry }: TurnProps) {
  const { t } = useI18n();
  const { question, answer, state } = turn;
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
          <Dots />
          {state === 'reading' ? t.chat.reading(name) : t.chat.writing(name)}
        </p>
      )}
      {state !== 'reading' && state !== 'writing' && state !== 'complete' && (
        <p className="chat-note" data-problem={state !== 'cancelled'}>
          {state === 'cut_off' ? t.chat.cutOff : problemText(t, state, ai)}
          {onRetry && state !== 'cut_off' && (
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
  chat,
  csrfToken,
  report,
}: ChatPanelProps) {
  const { t, locale } = useI18n();
  const { id, name, role, avatarId, teaches } = person;
  const { conversation, draft, asking, failure } = chat;
  const askingId = useAskingId();
  const listRef = useRef<HTMLDivElement>(null);
  /** Follows the answer, unless the owner has scrolled up to read. */
  const followRef = useRef(true);
  const turns = conversation?.turns ?? [];
  const last = turns.at(-1);
  const firstRead = turns.findIndex(
    (turn) => turn.id >= (conversation?.readFrom ?? 0),
  );
  const answering = last !== undefined && isAnswering(last);
  const other =
    askingId !== undefined && askingId !== id
      ? findPerson(askingId, locale)
      : undefined;
  const free = conversation !== undefined && askingId === undefined;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && followRef.current) list.scrollTop = list.scrollHeight;
  }, [conversation]);

  const ask = (text: string) => {
    const question = text.trim();
    if (!question || !free || answering) return;
    followRef.current = true;
    void report(
      chatStore.ask({
        agentId: id,
        text: question,
        language: locale,
        csrfToken,
      }),
      // A problem can also mean that the AI is not ready any more.
    ).then(() => chatStore.load(id));
  };
  const stop = (agentId: string) => {
    void report(chatStore.stop(agentId, csrfToken));
  };

  return (
    <div className="chat">
      <div className="chat-header">
        <Portrait avatarId={avatarId} size="small" />
        <div>
          <h3>{name}</h3>
          <p className="secondary">{role}</p>
        </div>
        {turns.length > 0 && !answering && (
          <DeleteConversation
            onDelete={() => {
              void report(chatStore.remove(id, csrfToken));
              inputRef.current?.focus();
            }}
          />
        )}
      </div>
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
                        chatStore.setDraft(id, t.chat.practise(language));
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
                ai={conversation.ai}
                onRetry={
                  turn === last && free
                    ? () => {
                        ask(turn.question);
                      }
                    : undefined
                }
              />,
            ])}
          </ol>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {last?.state === 'reading' && t.chat.reading(name)}
        {last?.state === 'complete' && t.chat.answered(name)}
      </p>
      <div role="alert" className="problem">
        {failure
          ? t.chat.unreachable
          : conversation?.ai.status === 'problem' &&
            // Otherwise the last answer already says it.
            (!last || last.state === 'complete') &&
            problemText(t, conversation.ai.problem, conversation.ai)}
      </div>
      {other && (
        <p className="chat-note">
          {t.chat.otherAnswering(other.name)}
          <button
            type="button"
            onClick={() => {
              stop(other.id);
            }}
          >
            {t.chat.stopOther(other.name)}
          </button>
        </p>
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
            chatStore.setDraft(id, target.value);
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
        {asking || answering ? (
          <button
            type="button"
            aria-label={t.chat.stop}
            title={t.chat.stop}
            onClick={() => {
              stop(id);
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
