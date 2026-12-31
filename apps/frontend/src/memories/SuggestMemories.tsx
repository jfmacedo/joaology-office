import type { SuggestionResult, SuggestionSource } from '@office/shared';
import { use, useEffect, useRef, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useControl, useQueue, workOf } from '../live/liveStore.ts';
import { suggestMemories, type MemoryFailure } from '../services/memories.ts';
import { memoryStore, openMemories } from './memoryStore.ts';

interface SuggestMemoriesProps {
  agentId: string;
  name: string;
  source: SuggestionSource;
  /** Before another page opens. */
  onLeave?: () => void;
}

/**
 * Asks an employee what is worth remembering. Nothing is saved by it: the
 * CEO decides about every suggestion.
 */
export function SuggestMemories({
  agentId,
  name,
  source,
  onLeave,
}: SuggestMemoriesProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const work = workOf(useQueue(), agentId);
  const paused = useControl()?.paused === true;
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<SuggestionResult | MemoryFailure>();
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  /** Also if it was asked for before this was opened. */
  const looking = asking || work?.memory === true;

  const suggest = async () => {
    setAsking(true);
    setAnswer(undefined);
    const result = await suggestMemories(
      { agentId, source, language: locale },
      csrfToken,
    );
    void memoryStore.load();
    if (!shown.current) return;
    setAsking(false);
    setAnswer(result);
    if (result === 'signed_out') await refresh();
  };

  const text = () => {
    if (looking) return t.memories.looking(name);
    if (!answer) return undefined;
    if (typeof answer === 'string') return t.memories.failures[answer];
    const { count, withheld, problem } = answer;
    if (problem) {
      return problem === 'unavailable'
        ? t.queue.unavailable
        : t.chat.problems[problem];
    }
    return [
      count > 0
        ? t.memories.found(format.number(count), count === 1)
        : t.memories.nothingFound,
      ...(withheld ? [t.memories.withheld] : []),
    ].join(' ');
  };

  return (
    <div className="suggest-memories">
      <button
        type="button"
        disabled={looking || work !== undefined || paused}
        title={t.memories.suggestHelp}
        onClick={() => {
          void suggest();
        }}
      >
        <Icon name="bookmark" />
        {t.memories.suggest}
      </button>
      <span role="status" className="secondary">
        {text()}
      </span>
      {typeof answer === 'object' && answer.count > 0 && (
        <button
          type="button"
          className="task-title"
          onClick={() => {
            onLeave?.();
            openMemories();
          }}
        >
          {t.memories.reviewNow}
        </button>
      )}
    </div>
  );
}
