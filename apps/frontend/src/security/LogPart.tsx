import { AUDIT_CATEGORIES, AUDIT_OUTCOMES } from '@office/shared';
import { useCallback, useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { GROUPS } from '../people/roster.ts';
import { loadLog, type LogQuery } from '../services/security.ts';
import {
  NO_FILTER,
  queryOf,
  toCategory,
  toOutcome,
  type LogFilter,
} from './logFilter.ts';
import { EventTable, Pager } from './SecurityParts.tsx';
import { usePages } from './usePages.ts';

function LogPages({ query, revision }: { query: LogQuery; revision: number }) {
  const { t } = useI18n();
  const load = useCallback(
    (before?: number) => loadLog(query, before),
    [query],
  );
  const pages = usePages(load, revision);
  const { page, failure } = pages;
  return (
    <>
      {failure && (
        <p role="alert" className="problem">
          {t.security.failures[failure]}
        </p>
      )}
      {!page ? (
        !failure && <p className="empty">{t.security.loading}</p>
      ) : page.entries.length === 0 ? (
        <p className="empty">{t.security.log.none}</p>
      ) : (
        <EventTable labelledBy="security-log" events={page.entries} />
      )}
      <Pager {...pages} />
    </>
  );
}

export function LogPart({ revision }: { revision: number }) {
  const { t, locale } = useI18n();
  const words = t.security.log;
  const [filter, setFilter] = useState(NO_FILTER);
  const [query, setQuery] = useState<LogQuery | undefined>({});
  const change = (next: Partial<LogFilter>) => {
    const changed = { ...filter, ...next };
    setFilter(changed);
    setQuery(queryOf(changed));
  };
  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);
  return (
    <section aria-labelledby="security-log" className="dashboard-part">
      <h2 id="security-log">{t.security.views.log}</h2>
      <p className="secondary">{words.help}</p>
      <div className="task-controls" role="group" aria-label={words.filters}>
        <label>
          {words.employee}{' '}
          <select
            value={filter.agentId}
            onChange={({ target }) => {
              change({ agentId: target.value });
            }}
          >
            <option value="">{words.everyone}</option>
            {employees.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {words.category}{' '}
          <select
            value={filter.category}
            onChange={({ target }) => {
              change({ category: toCategory(target.value) });
            }}
          >
            <option value="">{words.allCategories}</option>
            {AUDIT_CATEGORIES.map((one) => (
              <option key={one} value={one}>
                {t.security.categories[one]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {words.outcome}{' '}
          <select
            value={filter.outcome}
            onChange={({ target }) => {
              change({ outcome: toOutcome(target.value) });
            }}
          >
            <option value="">{words.allOutcomes}</option>
            {AUDIT_OUTCOMES.map((one) => (
              <option key={one} value={one}>
                {t.security.outcomes[one]}
              </option>
            ))}
          </select>
        </label>
        {(['from', 'to'] as const).map((name) => (
          <label key={name}>
            {words[name]}{' '}
            <input
              type="date"
              value={filter[name]}
              aria-invalid={!query}
              onChange={({ target }) => {
                change({ [name]: target.value });
              }}
            />
          </label>
        ))}
        <button
          type="button"
          onClick={() => {
            change(NO_FILTER);
          }}
        >
          {words.clear}
        </button>
      </div>
      {query ? (
        // Other filters begin again with the newest page.
        <LogPages
          key={JSON.stringify(query)}
          query={query}
          revision={revision}
        />
      ) : (
        <p role="alert" className="problem">
          {words.wrongDates}
        </p>
      )}
    </section>
  );
}
