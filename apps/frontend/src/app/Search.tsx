import { SEARCH_LENGTH, type SearchHit } from '@office/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { openConversation } from '../chat/chatStore.ts';
import { fileStore, openFiles } from '../files/fileStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson, GROUPS, searchGroups } from '../people/roster.ts';
import { openTasks } from '../tasks/taskStore.ts';
import { Icon, type IconName } from './Icon.tsx';
import { hrefOf } from './navigation.ts';
import { canSearch, useSearch } from './useSearch.ts';

interface Option {
  kind: 'person' | SearchHit['kind'];
  id: string;
  title: string;
  detail?: string | undefined;
  open: () => void;
}

const KINDS = ['person', 'task', 'conversation', 'file'] as const;
const ICONS = {
  person: 'people',
  task: 'check-box',
  conversation: 'chat',
  file: 'document',
} satisfies Record<Option['kind'], IconName>;

/**
 * Finds people, tasks, conversations and files. The backend looks through
 * everything that is stored. The people are found here, because their roles
 * are translated only in the interface.
 */
export function Search({
  onSelectPerson,
}: {
  onSelectPerson: (id: string) => void;
}) {
  const { t, locale } = useI18n();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const result = useSearch(text, 'all');
  const searching = canSearch(text);
  const shown = open && searching;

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

  const nameOf = (agentId: string) =>
    findPerson(agentId, locale)?.name ?? agentId;
  const optionOf = (hit: SearchHit): Option => {
    const { kind, id, title, excerpt } = hit;
    switch (kind) {
      case 'task':
        return {
          kind,
          id,
          title,
          detail: [nameOf(hit.agentId), excerpt].filter(Boolean).join(' · '),
          open: () => {
            openTasks({ dialog: { kind: 'task', id } });
          },
        };
      case 'file':
        return {
          kind,
          id,
          title,
          detail: excerpt,
          open: () => {
            openFiles({});
            fileStore.show({ dialog: { kind: 'file', id } });
          },
        };
      case 'conversation':
        return {
          kind,
          id,
          title: title || t.conversations.untitled,
          detail: [
            nameOf(hit.agentId),
            hit.archived && t.conversations.archivedShort,
            excerpt,
          ]
            .filter(Boolean)
            .join(' · '),
          open: () => {
            openConversation(hit.agentId, id);
          },
        };
    }
  };
  const people = searching
    ? searchGroups(GROUPS[locale], text).flatMap((group) => group.people)
    : [];
  const hits = typeof result === 'object' ? result.hits : [];
  const options: Option[] = [
    ...people.map(({ id, name, role }): Option => ({
      kind: 'person',
      id,
      title: name,
      detail: role,
      open: () => {
        onSelectPerson(id);
        window.location.hash = hrefOf('office');
      },
    })),
    ...hits.map(optionOf),
  ].toSorted(
    (one, other) => KINDS.indexOf(one.kind) - KINDS.indexOf(other.kind),
  );
  const current = Math.min(active, options.length - 1);
  const optionId = (index: number) => `${listId}-${index}`;

  const choose = (option: Option | undefined) => {
    if (!option) return;
    setOpen(false);
    setText('');
    option.open();
  };
  const move = (index: number) => {
    setActive(index);
    document.getElementById(optionId(index))?.scrollIntoView({
      block: 'nearest',
    });
  };

  const status =
    result === undefined
      ? t.search.searching
      : result === 'unreachable'
        ? t.search.failed
        : options.length === 0
          ? t.search.nothing
          : result.more
            ? t.search.more
            : undefined;

  return (
    <div
      ref={rootRef}
      className="search"
      onBlur={({ relatedTarget }) => {
        // Not when the window itself loses the focus.
        if (relatedTarget && !rootRef.current?.contains(relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <Icon name="search" />
      <input
        type="search"
        role="combobox"
        aria-label={t.topBar.search}
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          shown && current >= 0 ? optionId(current) : undefined
        }
        autoComplete="off"
        maxLength={SEARCH_LENGTH.max}
        placeholder={t.topBar.searchHint}
        value={text}
        onFocus={() => {
          setOpen(true);
        }}
        onChange={({ target }) => {
          setText(target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          const last = options.length - 1;
          switch (event.key) {
            case 'ArrowDown':
              if (last >= 0) move(current >= last ? 0 : current + 1);
              setOpen(true);
              break;
            case 'ArrowUp':
              if (last >= 0) move(current <= 0 ? last : current - 1);
              break;
            case 'Enter':
              if (shown) choose(options[current]);
              else setOpen(true);
              break;
            case 'Escape':
              // The first press only closes the list.
              setActive(0);
              if (shown) setOpen(false);
              else setText('');
              break;
            default:
              return;
          }
          event.preventDefault();
        }}
      />
      {shown && (
        <div className="search-results">
          <div id={listId} role="listbox" aria-label={t.search.results}>
            {KINDS.map((kind) => {
              const own = options.filter((one) => one.kind === kind);
              return (
                own.length > 0 && (
                  <div
                    key={kind}
                    role="group"
                    aria-labelledby={`${listId}-${kind}`}
                  >
                    <h2 id={`${listId}-${kind}`}>{t.search.kinds[kind]}</h2>
                    {own.map((option) => {
                      const index = options.indexOf(option);
                      return (
                        <div
                          key={option.id}
                          id={optionId(index)}
                          role="option"
                          aria-selected={index === current}
                          // Keeps the focus in the field.
                          onPointerDown={(event) => {
                            event.preventDefault();
                          }}
                          onClick={() => {
                            choose(option);
                          }}
                        >
                          <Icon name={ICONS[kind]} />
                          <span>
                            <strong>{option.title}</strong>
                            {option.detail && (
                              <span className="secondary">{option.detail}</span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )
              );
            })}
          </div>
          <p role="status" className="secondary">
            {status}
          </p>
        </div>
      )}
    </div>
  );
}
