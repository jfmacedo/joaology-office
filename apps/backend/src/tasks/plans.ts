import { randomUUID } from 'node:crypto';
import { isPlan, type Plan, type PlanState } from '@office/shared';
import type { PlanContent } from '../missions/planning.ts';
import type { Autonomy } from '../missions/rules.ts';
import type { Storage } from '../storage/database.ts';
import { planPlace } from '../storage/migrations.ts';

/**
 * What was suggested for a task. Only for `taskStore.ts`, which changes it
 * together with the task in one transaction.
 */
export function createPlans({ database, cipher }: Storage) {
  const insert = database.prepare(
    `INSERT INTO task_plans (id, task_id, execution_id, status, autonomy,
       content, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const selectOne = database.prepare(
    'SELECT * FROM task_plans WHERE id = ? AND task_id = ?',
  );
  const selectLatest = database.prepare(
    `SELECT * FROM task_plans WHERE task_id = ? AND status <> 'replaced'
     ORDER BY rowid DESC LIMIT 1`,
  );
  const update = database.prepare(
    `UPDATE task_plans SET status = ?, decided_by = ?, decided_at = ?
     WHERE id = ? AND status IN ('proposed', 'incomplete')`,
  );
  const replace = database.prepare(
    `UPDATE task_plans SET status = 'replaced'
     WHERE task_id = ? AND status IN ('proposed', 'incomplete')`,
  );

  function read(row: Record<string, unknown> | undefined): Plan | undefined {
    if (!row) return undefined;
    const id = String(row.id);
    const content = JSON.parse(cipher.open(planPlace(id), row.content)) as
      PlanContent | undefined;
    const plan: unknown = {
      id,
      state: row.status,
      parts: content?.parts,
      questions: content?.questions,
      createdAt: row.created_at,
    };
    if (!isPlan(plan)) throw new Error('Stored plan data is invalid');
    return plan;
  }

  return {
    find: (id: string, taskId: string) => read(selectOne.get(id, taskId)),
    latest: (taskId: string) => read(selectLatest.get(taskId)),

    add(
      { taskId, executionId }: { taskId: string; executionId: string },
      content: PlanContent,
      autonomy: Autonomy,
      at: number,
    ): PlanState {
      const id = randomUUID();
      const state = content.parts.length > 0 ? 'proposed' : 'incomplete';
      const sealed = cipher.seal(planPlace(id), JSON.stringify(content));
      insert.run(id, taskId, executionId, state, autonomy, sealed, at);
      return state;
    },

    decide(id: string, state: 'accepted' | 'rejected', by: string, at: number) {
      const { changes } = update.run(state, by, at, id);
      if (Number(changes) !== 1) throw new Error('The plan was decided before');
    },

    /** The task has changed, or is planned once more. */
    replaceOpen(taskId: string) {
      replace.run(taskId);
    },
  };
}
