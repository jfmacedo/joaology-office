/** `GET` with `?since=`, in milliseconds since 1970. Needs a session. */
export const FIGURES_PATH = '/api/figures';

/** All counted from stored records. Nothing is estimated, and nobody is rated. */
export const FIGURE_KEYS = [
  /** Tasks that ended in this way, and are still in that state. */
  'completed',
  'failed',
  'cancelled',
  /** Times the AI was asked, also if it still answers. */
  'taskRequests',
  'chatRequests',
  /** For suggestions of memories. */
  'memoryRequests',
  /** For what is said in meetings, their minutes, and proposals for them. */
  'meetingRequests',
  /** Those of them that ended without a complete answer. */
  'unanswered',
  /** Milliseconds during which the AI worked, for requests that have ended. */
  'workingMs',
  /** Characters of the texts it has written. */
  'characters',
  /** Requests whose time or text is not known, so the two sums lack them. */
  'unknown',
  /** Requests with invented test answers. Must always be labelled. */
  'simulated',
] as const;
export type FigureKey = (typeof FIGURE_KEYS)[number];

export type Totals = Readonly<Record<FigureKey, number>>;
export type EmployeeFigures = Totals & { readonly agentId: string };

export interface Figures {
  since: number;
  /** Everyone, also with nothing but zeros. */
  employees: readonly EmployeeFigures[];
}

export function totalOf(employees: readonly Totals[]): Totals {
  return Object.fromEntries(
    FIGURE_KEYS.map((key) => [
      key,
      employees.reduce((sum, one) => sum + one[key], 0),
    ]),
  ) as Record<FigureKey, number>;
}

/** Validates an untrusted response body before it is used. */
export function isFigures(value: unknown): value is Figures {
  if (typeof value !== 'object' || value === null) return false;
  const { since, employees } = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(since) &&
    Array.isArray(employees) &&
    employees.every((one: unknown) => {
      if (typeof one !== 'object' || one === null) return false;
      const figures = one as Record<string, unknown>;
      return (
        typeof figures.agentId === 'string' &&
        FIGURE_KEYS.every(
          (key) =>
            Number.isSafeInteger(figures[key]) && Number(figures[key]) >= 0,
        )
      );
    })
  );
}
