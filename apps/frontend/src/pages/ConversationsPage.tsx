import { SEARCH_LENGTH, type ConversationSummary } from '@office/shared';
import { useRef, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { canSearch, useSearch } from '../app/useSearch.ts';
import { ChatPanel } from '../chat/ChatPanel.tsx';
import { chatStore, useChatState } from '../chat/chatStore.ts';
import { useChat } from '../chat/useChat.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from '../people/Portrait.tsx';
import { findPerson, GROUPS, type Person } from '../people/roster.ts';
import type { ChatFailure } from '../services/chat.ts';
import { ConfirmDialog } from '../supervision/ConfirmDialog.tsx';

/** All saved conversations, and the one that is open. */
export function ConversationsPage() {
  const { t, locale, format } = useI18n();
  const { list, shownAgent } = useChatState();
  const [text, setText] = useState('');
  const [agentId, setAgentId] = useState('');
  const [archived, setArchived] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ChatFailure>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const found = useSearch(text, 'conversations', list);
  const searching = canSearch(text);

  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);
  const all = list ?? [];
  const hits = typeof found === 'object' ? found.hits : [];
  const excerptOf = (id: string) => hits.find((hit) => hit.id === id)?.excerpt;
  const shown = all.filter(
    (one) =>
      (archived ? one.archivedAt !== null : one.archivedAt === null) &&
      (!agentId || one.agentId === agentId) &&
      (!searching || hits.some(({ id }) => id === one.id)),
  );
  /** At first the one with the latest message. */
  const open =
    shownAgent ?? all.find(({ archivedAt }) => archivedAt === null)?.agentId;
  const person = findPerson(open ?? employees[0]?.id ?? null, locale);
  const chat = useChat(person?.id);

  const removeAll = async () => {
    setBusy(true);
    const failed = await chat.report(
      chatStore.remove(undefined, chat.csrfToken),
    );
    setBusy(false);
    setFailure(failed);
    if (!failed) setDeleting(false);
  };

  return (
    <div className="page-content tasks-page conversations-page">
      <div className="task-controls">
        <label>
          {t.conversations.search}{' '}
          <input
            type="search"
            maxLength={SEARCH_LENGTH.max}
            value={text}
            onChange={({ target }) => {
              setText(target.value);
            }}
          />
        </label>
        <label>
          {t.tasks.employee}{' '}
          <select
            value={agentId}
            onChange={({ target }) => {
              setAgentId(target.value);
            }}
          >
            <option value="">{t.tasks.everyone}</option>
            {employees.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={archived}
            onChange={({ target }) => {
              setArchived(target.checked);
            }}
          />{' '}
          {t.conversations.archived}
        </label>
        <button
          type="button"
          onClick={() => {
            const chosen = agentId || person?.id;
            if (chosen === undefined) return;
            chatStore.select(chosen);
            chatStore.show(chosen);
            inputRef.current?.focus();
          }}
        >
          {t.conversations.create}
        </button>
        {all.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setFailure(undefined);
              setDeleting(true);
            }}
          >
            {t.conversations.removeAll}
          </button>
        )}
      </div>
      <div className="conversations">
        <section aria-label={t.conversations.title}>
          <ul className="conversation-list">
            {shown.map((one) => (
              <Entry
                key={one.id}
                conversation={one}
                person={findPerson(one.agentId, locale)}
                excerpt={searching ? excerptOf(one.id) : undefined}
                current={one.id === chat.chatId}
              />
            ))}
          </ul>
          <p className="secondary" role="status">
            {searching && found === undefined
              ? t.search.searching
              : searching && found === 'unreachable'
                ? t.search.failed
                : shown.length > 0
                  ? t.conversations.shown(
                      format.number(shown.length),
                      format.number(all.length),
                    )
                  : searching
                    ? t.search.nothing
                    : list &&
                      (archived
                        ? t.conversations.noneArchived
                        : t.conversations.none)}
          </p>
        </section>
        {person && (
          <article className="card profile-chat" aria-label={person.name}>
            <ChatPanel
              key={person.id}
              person={person}
              inputRef={inputRef}
              {...chat}
            />
          </article>
        )}
      </div>
      {deleting && (
        <ConfirmDialog
          title={t.conversations.removeAllTitle}
          confirm={t.conversations.confirmRemoveAll}
          busy={busy}
          problem={failure && t.conversations.failures[failure]}
          onConfirm={() => {
            void removeAll();
          }}
          onClose={() => {
            setDeleting(false);
          }}
        >
          <p>{t.conversations.removeAllHelp(format.number(all.length))}</p>
          <p className="secondary">{t.conversations.backupHelp}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

interface EntryProps {
  conversation: ConversationSummary;
  person: Person | undefined;
  excerpt: string | undefined;
  current: boolean;
}

function Entry({ conversation, person, excerpt, current }: EntryProps) {
  const { t, format } = useI18n();
  const { id, agentId, title, hasContext, updatedAt } = conversation;
  return (
    <li>
      <button
        type="button"
        aria-current={current ? 'true' : undefined}
        onClick={() => {
          chatStore.show(agentId, id);
        }}
      >
        {person && <Portrait avatarId={person.avatarId} size="small" />}
        <span>
          <strong>{title || t.conversations.untitled}</strong>
          <span className="secondary">
            {person?.name ?? agentId}
            {' · '}
            <time dateTime={new Date(updatedAt).toISOString()}>
              {format.shortDateTime(new Date(updatedAt))}
            </time>
            {hasContext && (
              <>
                {' '}
                <Icon name="folder" />
                <span className="visually-hidden">
                  {t.conversations.hasContext}
                </span>
              </>
            )}
          </span>
          {excerpt && <span className="secondary">{excerpt}</span>}
        </span>
      </button>
    </li>
  );
}
