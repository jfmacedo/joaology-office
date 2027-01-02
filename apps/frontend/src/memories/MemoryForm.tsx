import {
  isMemoryKind,
  LONGEST_MEMORY,
  MEMORY_KINDS,
  type Audience,
  type Memory,
  type MemoryKind,
  type MemorySuggestion,
} from '@office/shared';
import { use, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { GROUPS } from '../people/roster.ts';
import {
  addMemory,
  changeMemory,
  deleteMemory,
  refuseSuggestion,
  type MemoryFailure,
} from '../services/memories.ts';
import { MemoryOriginText } from './MemoryParts.tsx';
import { memoryStore } from './memoryStore.ts';

const AUDIENCES = ['private', 'selected', 'everyone'] as const;
type AudienceType = (typeof AUDIENCES)[number];

function Choice({
  legend,
  options,
  chosen,
  onChange,
}: {
  legend: string;
  options: readonly { id: string; name: string }[];
  chosen: readonly string[];
  onChange: (ids: readonly string[]) => void;
}) {
  return (
    <fieldset className="file-tasks">
      <legend>{legend}</legend>
      {options.map(({ id, name }) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={chosen.includes(id)}
            onChange={({ target }) => {
              onChange(
                target.checked
                  ? [...chosen, id]
                  : chosen.filter((one) => one !== id),
              );
            }}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

interface MemoryFormProps {
  /** Missing for a new one. */
  memory?: Memory | undefined;
  /** What an employee has suggested, and the CEO decides about here. */
  suggestion?: MemorySuggestion | undefined;
  /** Chosen at first for a new one. */
  agentId?: string | undefined;
  onClose: () => void;
}

/** Shows, adds, corrects, confirms and deletes one memory. */
export function MemoryForm({
  memory,
  suggestion,
  agentId = '',
  onClose,
}: MemoryFormProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  /** Stays the same when sending again, so that it is added once. */
  const [id] = useState(() => memory?.id ?? crypto.randomUUID());
  /** What this form is based on, also if it changes meanwhile. */
  const [version] = useState(memory?.version ?? 0);
  const [kind, setKind] = useState<MemoryKind>(
    memory?.kind ?? suggestion?.kind ?? 'preference',
  );
  const [text, setText] = useState(memory?.text ?? suggestion?.text ?? '');
  const before = memory?.audience;
  const [type, setType] = useState<AudienceType>(before?.type ?? 'private');
  const [owner, setOwner] = useState(
    before?.type === 'private'
      ? before.agentId
      : (suggestion?.agentId ?? agentId),
  );
  const [agentIds, setAgentIds] = useState<readonly string[]>(
    before?.type === 'selected' ? before.agentIds : [],
  );
  const [departmentIds, setDepartmentIds] = useState<readonly string[]>(
    before?.type === 'selected' ? before.departmentIds : [],
  );
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<MemoryFailure>();

  const groups = GROUPS[locale]
    .map((group) => ({
      ...group,
      people: group.people.filter(({ isCeo }) => !isCeo),
    }))
    .filter(({ people }) => people.length > 0);
  const people = groups.flatMap((group) => group.people);
  const audience: Audience =
    type === 'private'
      ? { type, agentId: owner }
      : type === 'selected'
        ? { type, agentIds, departmentIds }
        : { type };
  const isComplete =
    text.trim() !== '' &&
    (type === 'everyone' ||
      (type === 'private'
        ? owner !== ''
        : agentIds.length + departmentIds.length > 0));

  const act = async (request: Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    const answer = await request;
    setBusy(false);
    if (typeof answer === 'string') {
      setFailure(answer as MemoryFailure);
      if (answer === 'signed_out') await refresh();
      return;
    }
    onClose();
    await memoryStore.load();
  };

  const save = () => {
    const content = { kind, text, audience };
    return memory
      ? changeMemory(id, { version, ...content }, csrfToken)
      : addMemory(
          {
            id,
            ...content,
            ...(suggestion && { suggestionId: suggestion.id }),
          },
          csrfToken,
        );
  };

  const origin = memory?.suggested ?? suggestion;
  return (
    <Dialog
      title={
        memory
          ? t.memories.edit
          : suggestion
            ? t.memories.review
            : t.memories.create
      }
      className="task-dialog"
      onClose={onClose}
    >
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (isComplete) void act(save());
        }}
      >
        {suggestion && <p>{t.memories.reviewHelp}</p>}
        <label>
          {t.memories.text}
          <textarea
            name="text"
            rows={4}
            required
            autoFocus
            maxLength={LONGEST_MEMORY}
            aria-describedby="memory-help"
            value={text}
            onChange={({ target }) => {
              setText(target.value);
            }}
          />
        </label>
        <p id="memory-help" className="secondary">
          {t.memories.textHelp(format.number(LONGEST_MEMORY))}
        </p>
        <div className="task-fields">
          <label>
            {t.memories.kind}
            <select
              name="kind"
              value={kind}
              onChange={({ target }) => {
                if (isMemoryKind(target.value)) setKind(target.value);
              }}
            >
              {MEMORY_KINDS.map((one) => (
                <option key={one} value={one}>
                  {t.memories.kinds[one]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.memories.audience}
            <select
              name="audience"
              value={type}
              onChange={({ target }) => {
                const chosen = AUDIENCES.find((one) => one === target.value);
                if (chosen) setType(chosen);
              }}
            >
              {AUDIENCES.map((one) => (
                <option key={one} value={one}>
                  {t.memories.audiences[one]}
                </option>
              ))}
            </select>
          </label>
          {type === 'private' && (
            <label>
              {t.tasks.employee}
              <select
                name="agent"
                required
                value={owner}
                onChange={({ target }) => {
                  setOwner(target.value);
                }}
              >
                <option value="">{t.tasks.choose}</option>
                {people.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {type === 'selected' && (
          <>
            <Choice
              legend={t.memories.departments}
              options={groups}
              chosen={departmentIds}
              onChange={setDepartmentIds}
            />
            <Choice
              legend={t.panels.directory.title}
              options={people}
              chosen={agentIds}
              onChange={setAgentIds}
            />
          </>
        )}
        <p className="secondary">{t.memories.audienceHelp[type]}</p>
        {origin && (
          <p className="secondary">
            <MemoryOriginText suggested={origin} />
          </p>
        )}
        {memory && (
          <p className="secondary">
            {t.memories.changedAt}:{' '}
            <time dateTime={new Date(memory.updatedAt).toISOString()}>
              {format.shortDateTime(new Date(memory.updatedAt))}
            </time>
          </p>
        )}
        {confirming && <p role="status">{t.memories.removeHelp}</p>}
        <div role="alert" className="problem">
          {failure && t.memories.failures[failure]}
        </div>
        <div className="confirm-actions">
          <button type="button" onClick={onClose}>
            {t.settings.cancel}
          </button>
          {memory && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirming) void act(deleteMemory(memory.id, csrfToken));
                else setConfirming(true);
              }}
            >
              {confirming ? t.chat.confirmRemove : t.memories.remove}
            </button>
          )}
          {suggestion && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void act(refuseSuggestion(suggestion.id, csrfToken));
              }}
            >
              {t.memories.refuse}
            </button>
          )}
          <button
            type="submit"
            className="primary"
            disabled={busy || !isComplete}
          >
            {suggestion ? t.memories.confirm : t.tasks.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
