import type { Report, ReportPart, TaskProblem } from '@office/shared';
import type { Storage } from '../storage/database.ts';

/** A part of a final report, with the attempt whose text goes into it. */
export type RecordedPart = Omit<ReportPart, 'title' | 'used'> & {
  sourceId?: string;
};

/** What a final report is based on, before it is started. */
export interface ReportBasis {
  partial: boolean;
  parts: readonly RecordedPart[];
}

type Row = Record<string, unknown>;

/**
 * What every final report is based on. Only for `taskStore.ts`, which saves it
 * together with the start of the attempt in one transaction.
 */
export function createReports({ database }: Pick<Storage, 'database'>) {
  const insert = database.prepare(
    `INSERT INTO task_reports (execution_id, partial, approved_by, approved_at)
     VALUES (?, ?, ?, ?)`,
  );
  const insertPart = database.prepare(
    `INSERT INTO task_report_parts (execution_id, task_id, agent_id, status,
       source_id, partial, problem)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const select = database.prepare(
    'SELECT * FROM task_reports WHERE execution_id = ?',
  );
  const selectParts = database.prepare(
    `SELECT task_report_parts.*, plan_position FROM task_report_parts
       JOIN tasks ON tasks.id = task_id
     WHERE execution_id = ? ORDER BY plan_position`,
  );

  return {
    add(
      executionId: string,
      { partial, parts }: ReportBasis,
      approval: { by: string; at: number } | undefined,
    ): void {
      const approved = partial ? approval : undefined;
      // The database refuses a partial one without an approval.
      insert.run(
        executionId,
        Number(partial),
        approved?.by ?? null,
        approved?.at ?? null,
      );
      for (const part of parts) {
        insertPart.run(
          executionId,
          part.taskId,
          part.agentId,
          part.state,
          part.sourceId ?? null,
          Number(part.partial === true),
          part.problem ?? null,
        );
      }
    },

    /** `titleOf` reads the encrypted title. */
    find(
      executionId: string,
      titleOf: (taskId: string) => string,
    ): Report | undefined {
      const row = select.get(executionId);
      if (!row) return undefined;
      return {
        partial: row.partial === 1,
        ...(row.approved_at !== null && {
          approvedAt: Number(row.approved_at),
        }),
        parts: selectParts.all(executionId).map((part: Row) => ({
          taskId: String(part.task_id),
          agentId: String(part.agent_id),
          title: titleOf(String(part.task_id)),
          state: part.status as ReportPart['state'],
          used: part.source_id !== null,
          ...(part.partial === 1 && { partial: true }),
          ...(part.problem !== null && {
            problem: part.problem as TaskProblem,
          }),
        })),
      };
    },
  };
}
