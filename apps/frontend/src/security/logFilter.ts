import {
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  type AuditCategory,
  type AuditOutcome,
} from '@office/shared';
import type { LogQuery } from '../services/security.ts';

/** As in the form. An empty text is no filter. */
export interface LogFilter {
  agentId: string;
  category: AuditCategory | '';
  outcome: AuditOutcome | '';
  /** Days of the computer's calendar, such as 2027-01-31. */
  from: string;
  to: string;
}

export const NO_FILTER: LogFilter = {
  agentId: '',
  category: '',
  outcome: '',
  from: '',
  to: '',
};

export const toCategory = (text: string) =>
  AUDIT_CATEGORIES.find((one) => one === text) ?? '';
export const toOutcome = (text: string) =>
  AUDIT_OUTCOMES.find((one) => one === text) ?? '';

/** The first moment of this day, or of one after it. */
function startOfDay(text: string, later = 0): number | undefined {
  const [year, month, day] = text.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  const date = new Date(2000, 0, 1);
  // Not in the constructor, which takes years below 100 for another century.
  date.setFullYear(year, month - 1, day + later);
  const time = date.getTime();
  return time >= 0 ? time : undefined;
}

/** Undefined if the days are in the wrong order. Both belong to the range. */
export function queryOf(filter: LogFilter): LogQuery | undefined {
  const { agentId, category, outcome } = filter;
  const from = startOfDay(filter.from);
  const to = startOfDay(filter.to, 1);
  if (from !== undefined && to !== undefined && from >= to) return undefined;
  return {
    ...(agentId && { agentId }),
    ...(category && { category }),
    ...(outcome && { outcome }),
    ...(from !== undefined && { from }),
    ...(to !== undefined && { to }),
  };
}
