import {
  isMemoryKind,
  MEMORY_KINDS,
  MEMORY_MODES,
  mayUse,
  type Memory,
  type MemoryKind,
  type MemoryMode,
  type MemorySuggestion,
} from '@office/shared';
import { use, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson, GROUPS } from '../people/roster.ts';
import { chooseMemoryMode, type MemoryFailure } from '../services/memories.ts';
import { plain } from '../files/plain.ts';
import { MemoryForm } from './MemoryForm.tsx';
import { AudienceText } from './MemoryParts.tsx';
import { memoryStore, useMemoryState } from './memoryStore.ts';

const close = () => {
  memoryStore.show({ dialog: undefined });
};

/** Wait for the CEO. Until then nobody uses them. */
function Suggestions({
  suggestions,
}: {
  suggestions: readonly MemorySuggestion[];
}) {
  const { t, locale } = useI18n();
  return (
    <section className="dashboard-part" aria-labelledby="suggested-memories">
      <h2 id="suggested-memories">{t.memories.waiting}</h2>
      <p className="secondary">{t.memories.waitingHelp}</p>
      <ul className="memory-suggestions">
        {suggestions.map(({ id, text, kind, agentId, simulated }) => (
          <li key={id} className="card">
            <div>
              <p>{text}</p>
              <p className="secondary">
                {findPerson(agentId, locale)?.name ?? agentId} ·{' '}
                {t.memories.kinds[kind]}
                {simulated && ` · ${t.chat.simulated}`}
              </p>
            </div>
            <button
              type="button"
              aria-label={`${t.memories.review}: ${text}`}
              onClick={() => {
                memoryStore.show({ dialog: { kind: 'suggestion', id } });
              }}
            >
              {t.memories.decide}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MemoryTable({ memories }: { memories: readonly Memory[] }) {
  const { t, format } = useI18n();
  return (
    <div className="card file-table memory-table">
      <table>
        <thead>
          <tr>
            <th scope="col">{t.memories.text}</th>
            <th scope="col">{t.memories.kind}</th>
            <th scope="col">{t.memories.audience}</th>
            <th scope="col">{t.memories.changedAt}</th>
          </tr>
        </thead>
        <tbody>
          {memories.map(
            ({ id, text, kind, audience, suggested, updatedAt }) => (
              <tr key={id}>
                <th scope="row">
                  <button
                    type="button"
                    className="task-title"
                    onClick={() => {
                      memoryStore.show({ dialog: { kind: 'memory', id } });
                    }}
                  >
                    {text}
                  </button>
                  {suggested && (
                    <>
                      {' '}
                      <span className="badge">{t.files.byAiShort}</span>
                    </>
                  )}
                </th>
                <td>{t.memories.kinds[kind]}</td>
                <td>
                  {audience.type !== 'private' && (
                    <>
                      <Icon name="people" />{' '}
                    </>
                  )}
                  <AudienceText audience={audience} />
                </td>
                <td>
                  <time dateTime={new Date(updatedAt).toISOString()}>
                    {format.shortDateTime(new Date(updatedAt))}
                  </time>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

/** How suggestions are saved. Automatic is prepared, and can't be chosen yet. */
function Mode({
  mode,
  automaticAvailable,
}: {
  mode: MemoryMode;
  automaticAvailable: boolean;
}) {
  const { t } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const [failure, setFailure] = useState<MemoryFailure>();
  const choose = async (chosen: MemoryMode) => {
    const answer = await chooseMemoryMode(chosen, csrfToken);
    setFailure(typeof answer === 'string' ? answer : undefined);
    if (answer === 'signed_out') await refresh();
    else await memoryStore.load();
  };
  return (
    <fieldset className="card memory-mode">
      <legend>{t.memories.mode}</legend>
      {MEMORY_MODES.map((one) => {
        const planned = one === 'automatic' && !automaticAvailable;
        return (
          <label key={one}>
            <input
              type="radio"
              name="memory-mode"
              value={one}
              checked={one === mode}
              disabled={planned}
              onChange={() => {
                void choose(one);
              }}
            />
            <span>
              {t.memories.modes[one]}
              {planned && <span className="planned"> {t.planned}</span>}
              <span className="secondary">{t.memories.modeHelp[one]}</span>
            </span>
          </label>
        );
      })}
      <p role="alert" className="problem">
        {failure && t.memories.failures[failure]}
      </p>
    </fieldset>
  );
}

/** What the employees remember, as a part of the Files page. */
export function MemoriesPart() {
  const { t, locale, format } = useI18n();
  const { list, current, view } = useMemoryState();
  const { agentId, dialog } = view;
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<MemoryKind | ''>('');
  const employees = GROUPS[locale].flatMap((group) =>
    group.people
      .filter(({ isCeo }) => !isCeo)
      .map(({ id, name }) => ({ id, name, departmentId: group.id })),
  );
  const employee = employees.find(({ id }) => id === agentId);
  const memories = list?.memories ?? [];
  const suggestions = list?.suggestions ?? [];
  const shown = memories.filter(
    (memory) =>
      (!kind || memory.kind === kind) &&
      (!employee || mayUse(memory.audience, employee)) &&
      plain(memory.text).includes(plain(search.trim())),
  );
  const waiting = suggestions.filter(
    (one) => !employee || one.agentId === employee.id,
  );
  const memory =
    dialog?.kind === 'memory'
      ? memories.find(({ id }) => id === dialog.id)
      : undefined;
  const suggestion =
    dialog?.kind === 'suggestion'
      ? suggestions.find(({ id }) => id === dialog.id)
      : undefined;
  const notice = !current
    ? ([t.tasks.unknownTitle, t.tasks.unknownText] as const)
    : memories.length === 0 &&
      suggestions.length === 0 &&
      ([t.memories.noneTitle, t.memories.noneText] as const);
  return (
    <>
      {notice && (
        <div className="demo-notice" role="note">
          <p>
            <strong>{notice[0]}</strong> {notice[1]}
          </p>
        </div>
      )}
      <div className="task-controls">
        <label>
          {t.files.search}{' '}
          <input
            type="search"
            value={search}
            onChange={({ target }) => {
              setSearch(target.value);
            }}
          />
        </label>
        <label>
          {t.memories.kind}{' '}
          <select
            name="kind-filter"
            value={kind}
            onChange={({ target }) => {
              setKind(isMemoryKind(target.value) ? target.value : '');
            }}
          >
            <option value="">{t.memories.allKinds}</option>
            {MEMORY_KINDS.map((one) => (
              <option key={one} value={one}>
                {t.memories.kinds[one]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.memories.usableBy}{' '}
          <select
            name="agent-filter"
            value={agentId}
            onChange={({ target }) => {
              memoryStore.show({ agentId: target.value });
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
        <button
          type="button"
          disabled={!list}
          onClick={() => {
            memoryStore.show({ dialog: { kind: 'new', agentId } });
          }}
        >
          {t.memories.create}
        </button>
      </div>
      {waiting.length > 0 && <Suggestions suggestions={waiting} />}
      {shown.length > 0 && <MemoryTable memories={shown} />}
      {memories.length > 0 && (
        <p className="secondary" role="status">
          {t.memories.shown(
            format.number(shown.length),
            format.number(memories.length),
          )}
        </p>
      )}
      {list && (
        <Mode mode={list.mode} automaticAvailable={list.automaticAvailable} />
      )}
      {list && dialog?.kind === 'new' && (
        <MemoryForm agentId={dialog.agentId} onClose={close} />
      )}
      {memory && <MemoryForm key={memory.id} memory={memory} onClose={close} />}
      {suggestion && (
        <MemoryForm
          key={suggestion.id}
          suggestion={suggestion}
          onClose={close}
        />
      )}
    </>
  );
}
