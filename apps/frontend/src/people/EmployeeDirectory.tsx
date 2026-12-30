import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { WorkStatus } from '../live/WorkStatus.tsx';
import { Portrait } from './Portrait.tsx';
import { GROUPS, searchGroups } from './roster.ts';

export interface SelectionProps {
  selectedId: string | null;
  onSelect: (personId: string | null) => void;
}

/** Everyone by department. Also selects people without a mouse or 3D. */
export function EmployeeDirectory({ selectedId, onSelect }: SelectionProps) {
  const { t, locale, format } = useI18n();
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const searching = query.trim() !== '';
  const groups = searchGroups(GROUPS[locale], query);
  const found = groups.reduce((sum, { people }) => sum + people.length, 0);
  const toggle = (id: string) => {
    const next = new Set(closed);
    if (!next.delete(id)) next.add(id);
    setClosed(next);
  };
  return (
    <div className="directory">
      <label className="search">
        <Icon name="search" />
        <span className="visually-hidden">{t.people.search}</span>
        <input
          type="search"
          value={query}
          placeholder={t.people.searchHint}
          onChange={({ target }) => {
            setQuery(target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !query) return;
            // The first press only clears the search.
            event.preventDefault();
            setQuery('');
          }}
        />
      </label>
      <p className="visually-hidden" role="status">
        {searching && t.people.found(format.number(found))}
      </p>
      {found === 0 && <p className="secondary">{t.people.nobodyFound}</p>}
      {groups.map(({ id, name, people }) => {
        // A search always shows what it found.
        const open = searching || !closed.has(id);
        return (
          <section key={id} aria-labelledby={`group-${id}`}>
            <h3>
              <button
                type="button"
                id={`group-${id}`}
                className="group-toggle"
                aria-expanded={open}
                aria-disabled={searching || undefined}
                onClick={() => {
                  if (!searching) toggle(id);
                }}
              >
                {name}
                <Icon name={open ? 'chevron-down' : 'chevron-right'} />
              </button>
            </h3>
            {open && (
              <ul>
                {people.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      className="person"
                      aria-pressed={person.id === selectedId}
                      onClick={() => {
                        onSelect(person.id === selectedId ? null : person.id);
                      }}
                    >
                      <Portrait avatarId={person.avatarId} size="small" />
                      <span>
                        <strong>{person.name}</strong>
                        <span className="job-title">{person.role}</span>
                      </span>
                      <WorkStatus personId={person.id} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
