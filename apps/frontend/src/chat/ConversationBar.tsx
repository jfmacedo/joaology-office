import {
  LONGEST_CONTEXT,
  LONGEST_CONVERSATION_TITLE,
  type Conversation,
} from '@office/shared';
import { useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { Icon } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import type { ChatFailure } from '../services/chat.ts';
import { chatStore, isNew, useChatState } from './chatStore.ts';
import type { useChat } from './useChat.ts';

type Reporting = Pick<ReturnType<typeof useChat>, 'csrfToken' | 'report'>;

interface DetailsProps extends Reporting {
  conversation: Conversation;
  answering: boolean;
  onClose: () => void;
}

/** The title and the project of one conversation. Also puts it aside. */
function DetailsDialog({
  conversation,
  answering,
  csrfToken,
  report,
  onClose,
}: DetailsProps) {
  const { t, format } = useI18n();
  const [title, setTitle] = useState(conversation.title);
  const [context, setContext] = useState(conversation.context);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ChatFailure>();
  const act = async (request: Promise<ChatFailure | undefined>) => {
    if (busy) return;
    setBusy(true);
    const failed = await report(request);
    setBusy(false);
    setFailure(failed);
    if (!failed) onClose();
  };
  const archived = conversation.archivedAt !== null;
  return (
    <Dialog
      title={t.conversations.details}
      className="task-dialog"
      onClose={onClose}
    >
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          void act(
            chatStore.edit(conversation.id, { title, context }, csrfToken),
          );
        }}
      >
        <label>
          {t.conversations.name}
          <input
            name="title"
            autoFocus
            maxLength={LONGEST_CONVERSATION_TITLE}
            placeholder={t.conversations.nameHint}
            value={title}
            onChange={({ target }) => {
              setTitle(target.value);
            }}
          />
        </label>
        <label>
          {t.conversations.context}
          <textarea
            name="context"
            rows={6}
            maxLength={LONGEST_CONTEXT}
            aria-describedby="context-help"
            value={context}
            onChange={({ target }) => {
              setContext(target.value);
            }}
          />
        </label>
        <p id="context-help" className="secondary">
          {t.conversations.contextHelp(format.number(LONGEST_CONTEXT))}
        </p>
        <div role="alert" className="problem">
          {failure && t.conversations.failures[failure]}
        </div>
        <div className="confirm-actions">
          {!isNew(conversation.id) && (
            <button
              type="button"
              disabled={busy || answering}
              title={t.conversations.archiveHelp}
              onClick={() => {
                void act(chatStore.archive(conversation, !archived, csrfToken));
              }}
            >
              {archived ? t.conversations.unarchive : t.conversations.archive}
            </button>
          )}
          <button type="button" onClick={onClose}>
            {t.settings.cancel}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {t.conversations.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface ConversationBarProps extends Reporting {
  agentId: string;
  chatId: string;
  conversation: Conversation | undefined;
  answering: boolean;
  onNew: () => void;
}

/** Which conversation with this employee is open, and its details. */
export function ConversationBar({
  agentId,
  chatId,
  conversation,
  answering,
  csrfToken,
  report,
  onNew,
}: ConversationBarProps) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const own = (useChatState().list ?? []).filter(
    (one) =>
      one.agentId === agentId && (one.archivedAt === null || one.id === chatId),
  );
  return (
    <div className="conversation-bar">
      <select
        aria-label={t.conversations.choose}
        value={chatId}
        onChange={({ target }) => {
          chatStore.select(agentId, target.value);
        }}
      >
        {isNew(chatId) && (
          <option value={chatId}>{t.conversations.create}</option>
        )}
        {own.map(({ id, title, archivedAt }) => (
          <option key={id} value={id}>
            {title || t.conversations.untitled}
            {archivedAt !== null && ` (${t.conversations.archivedShort})`}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="icon-button"
        aria-label={t.conversations.create}
        title={t.conversations.create}
        disabled={isNew(chatId)}
        onClick={() => {
          chatStore.select(agentId);
          onNew();
        }}
      >
        <Icon name="plus" />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t.conversations.details}
        title={t.conversations.details}
        disabled={!conversation}
        onClick={() => {
          setEditing(true);
        }}
      >
        <Icon name="pencil" />
      </button>
      {conversation?.hasContext && (
        <p className="secondary" title={conversation.context}>
          <Icon name="folder" />
          <span>{conversation.context}</span>
        </p>
      )}
      {editing && conversation && (
        <DetailsDialog
          conversation={conversation}
          answering={answering}
          csrfToken={csrfToken}
          report={report}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
