import { randomUUID } from 'node:crypto';
import {
  FIGURE_KEYS,
  type EmployeeFigures,
  type FigureKey,
  type Figures,
} from '@office/shared';
import type { Roster } from '../agents/roster.ts';
import type { Ai, AiJob } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import type { Storage } from '../storage/database.ts';

interface FiguresOptions {
  storage: Pick<Storage, 'database'>;
  roster: Pick<Roster, 'team'>;
  /** The AI has been asked, or has finished. */
  onChange: () => void;
  now?: (() => number) | undefined;
  onProblem?: ((problem: string) => void) | undefined;
}

type Ending = 'completed' | 'failed' | 'cancelled';

function endingOf(error: unknown): Ending {
  const problem = error instanceof AiError ? error.problem : 'failed';
  return problem === 'cancelled' ||
    problem === 'paused' ||
    problem === 'access_revoked'
    ? 'cancelled'
    : 'failed';
}

/**
 * What the employees have really done, counted from the stored tasks and
 * requests to the AI. What the 3D office shows never counts.
 */
export function createFigures({
  storage: { database },
  roster,
  onChange,
  now = Date.now,
  onProblem = () => {},
}: FiguresOptions) {
  const begin = database.prepare(
    `INSERT INTO ai_requests (id, agent_id, purpose, status, started_at,
       provider, model, simulated)
     VALUES (?, ?, ?, 'running', ?, ?, ?, ?)`,
  );
  const finish = database.prepare(
    `UPDATE ai_requests SET status = ?, ended_at = max(started_at, ?),
       characters = ?, simulated = coalesce(?, simulated)
     WHERE id = ? AND status = 'running'`,
  );
  const interrupt = database.prepare(
    `UPDATE ai_requests SET status = 'interrupted' WHERE status = 'running'`,
  );
  // A task that failed counts for whoever worked on it, also if the CEO has
  // given it to somebody else since.
  const countTasks = database.prepare(
    `SELECT agent_id, sum(status = 'completed') AS completed,
       sum(status = 'failed') AS failed, sum(status = 'cancelled') AS cancelled
     FROM (
       SELECT tasks.status, CASE WHEN last.status = tasks.status
         THEN last.agent_id ELSE tasks.assigned_agent_id END AS agent_id
       FROM tasks LEFT JOIN task_executions AS last
         ON last.task_id = tasks.id AND last.attempt =
           (SELECT max(attempt) FROM task_executions WHERE task_id = tasks.id)
       WHERE tasks.status IN ('completed', 'failed', 'cancelled')
         AND tasks.ended_at >= ?
     ) GROUP BY agent_id`,
  );
  const countRequests = database.prepare(
    `SELECT agent_id, sum(purpose = 'task') AS taskRequests,
       sum(purpose = 'conversation') AS chatRequests,
       sum(purpose = 'memory') AS memoryRequests,
       sum(purpose = 'meeting') AS meetingRequests,
       sum(status NOT IN ('running', 'completed')) AS unanswered,
       coalesce(sum(ended_at - started_at), 0) AS workingMs,
       coalesce(sum(characters), 0) AS characters,
       sum(status <> 'running' AND (ended_at IS NULL OR characters IS NULL))
         AS unknown,
       coalesce(sum(simulated), 0) AS simulated
     FROM ai_requests WHERE started_at >= ? GROUP BY agent_id`,
  );
  let open = true;

  /** Counting must never stop the work that is counted. */
  function attempt(change: () => void): void {
    if (!open) return;
    try {
      change();
      onChange();
    } catch {
      onProblem('A request to the AI could not be counted');
    }
  }

  return {
    /** The same function, which also records who asked and how it ended. */
    measure:
      (generate: Ai['generate']): Ai['generate'] =>
      async (job: AiJob) => {
        const id = randomUUID();
        let characters = 0;
        const end = (ending: Ending, simulated?: boolean) => {
          attempt(() => {
            finish.run(
              ending,
              now(),
              characters,
              simulated === undefined ? null : Number(simulated),
              id,
            );
          });
        };
        try {
          const result = await generate({
            ...job,
            onStart: (origin) => {
              const messages = job.onStart?.(origin);
              // Withdrawn at the last moment, so nothing is asked.
              if (job.signal?.aborted) return messages;
              attempt(() => {
                const purpose =
                  job.activity === 'plan' || job.activity === 'report'
                    ? 'task'
                    : job.activity;
                begin.run(
                  id,
                  job.agentId,
                  purpose,
                  now(),
                  origin.provider,
                  origin.model,
                  Number(origin.simulated),
                );
              });
              return messages;
            },
            onText: (text) => {
              characters += text.length;
              job.onText?.(text);
            },
          });
          end(result.complete ? 'completed' : 'failed', result.simulated);
          return result;
        } catch (error) {
          end(endingOf(error));
          throw error;
        }
      },

    /** Tasks that ended, and requests that began, at this time or later. */
    since(since: number): Figures {
      const counted = new Map<string, Partial<Record<FigureKey, number>>>();
      for (const row of [
        ...countTasks.all(since),
        ...countRequests.all(since),
      ]) {
        const agentId = String(row.agent_id);
        counted.set(agentId, { ...counted.get(agentId), ...row });
      }
      return {
        since,
        employees: roster.team().employees.map(({ id }) => ({
          agentId: id,
          ...(Object.fromEntries(
            FIGURE_KEYS.map((key) => [key, counted.get(id)?.[key] ?? 0]),
          ) as Omit<EmployeeFigures, 'agentId'>),
        })),
      };
    },

    /**
     * Whatever still runs was left by the last end. Only once this is
     * certainly the only backend.
     */
    start() {
      attempt(() => {
        interrupt.run();
      });
    },

    /** What runs now is found by `start`, like an interrupted task. */
    stop() {
      open = false;
    },
  };
}

export type FigureCounter = ReturnType<typeof createFigures>;
