import type { Totals } from '@office/shared';
import { useI18n } from '../i18n/I18n.ts';
import { figureStore, useFigureState } from './figureStore.ts';
import { isPeriod, PERIODS } from './periods.ts';

export function PeriodSelect() {
  const { t } = useI18n();
  const { period } = useFigureState();
  return (
    <label>
      {t.figures.period}{' '}
      <select
        value={period}
        onChange={({ target }) => {
          if (isPeriod(target.value)) figureStore.choose(target.value);
        }}
      >
        {PERIODS.map((one) => (
          <option key={one} value={one}>
            {t.figures.periods[one]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** What the figures mean, and what they lack. */
export function FigureNotes({ totals }: { totals: Totals }) {
  const { t, format } = useI18n();
  return (
    <div className="figure-notes secondary">
      <p>{t.figures.meaning}</p>
      {totals.memoryRequests > 0 && (
        <p>{t.figures.memoryRequests(format.number(totals.memoryRequests))}</p>
      )}
      {totals.meetingRequests > 0 && (
        <p>
          {t.figures.meetingRequests(format.number(totals.meetingRequests))}
        </p>
      )}
      {totals.unanswered > 0 && (
        <p>{t.figures.unanswered(format.number(totals.unanswered))}</p>
      )}
      {totals.unknown > 0 && (
        <p>{t.figures.unknown(format.number(totals.unknown))}</p>
      )}
      {totals.simulated > 0 && (
        <p>
          <strong>
            {t.figures.simulated(format.number(totals.simulated))}
          </strong>
        </p>
      )}
    </div>
  );
}
