// The task engine with a queue that a test answers. Synthetic data only.
import {
  INITIAL_TEAM,
  type LiveEvent,
  type NewTask,
  type Task,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { afterEach } from 'vitest';
import { createRoster } from './agents/roster.ts';
import type { AiJob, AiResult } from './ai/ai.ts';
import type { AiError } from './ai/provider.ts';
import { createQueue } from './ai/queue.ts';
import { createMeetings } from './meetings/meetings.ts';
import { MEETING_RULES } from './meetings/rules.ts';
import { createMemories } from './memories/memories.ts';
import { createGateway } from './security/gateway.ts';
import { createTasks } from './tasks/tasks.ts';
import { TEST_ORIGIN, openTestStorage } from './testing.ts';
import { DELEGATION_RULES } from './missions/rules.ts';

export const [SOPHIE, WILL, JULIA, ALEX, PAUL] = INITIAL_TEAM.employees.map(
  ({ id }) => id,
) as [string, string, string, string, string];
export const nameOf = (id: string) =>
  INITIAL_TEAM.employees.find((one) => one.id === id)!.displayName;

/** Who, what, and the numbers of the parts that it needs, from 1. */
export type PartOf = [string, string, number[]?];

interface Request {
  job: AiJob;
  answer: (text: string, complete?: boolean) => void;
}

export const settle = async () => {
  for (let turn = 0; turn < 8; turn++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

const opened: { stop: () => void }[] = [];
afterEach(() => {
  for (const tasks of opened.splice(0)) tasks.stop();
});

/** A backend. With the storage of another one, it is the next start. */
export function openOffice({
  storage = openTestStorage(),
  rules = DELEGATION_RULES,
  meetingRules = MEETING_RULES,
  paused = false,
} = {}) {
  const queue = createQueue({ stopMs: 20 });
  const requests: Request[] = [];
  const ai = {
    queue: queue.entries,
    onQueueChange: queue.onChange,
    generate: (job: AiJob) =>
      queue.run(
        {
          ...job,
          lane: { id: 'test', limit: 1 },
          onStart: () => {
            job.onStart?.(TEST_ORIGIN);
          },
        },
        (_onWriting, signal) =>
          new Promise<AiResult>((resolve, reject) => {
            // Like the real one, which then never asks a provider.
            signal.throwIfAborted();
            signal.addEventListener('abort', () => {
              reject(signal.reason as AiError);
            });
            requests.push({
              job,
              answer: (text, complete = true) => {
                resolve({
                  text,
                  complete,
                  ...TEST_ORIGIN,
                } as AiResult);
              },
            });
          }),
      ),
  };
  const control = { paused };
  const events: LiveEvent[] = [];
  const problems: string[] = [];
  const roster = createRoster(storage);
  const live = {
    publish: (event: LiveEvent) => events.push(event),
    add: (activity: object) => {
      events.push({ type: 'activity', activity } as LiveEvent);
    },
  };
  const memories = createMemories({
    storage,
    roster,
    ai,
    live,
    wordsOf: () => undefined,
  });
  const gateway = createGateway({
    team: roster.team,
    policy: { get: roster.grantsOf },
  });
  const tasks = createTasks({
    storage,
    ai,
    roster,
    gateway,
    rules,
    live,
    memories,
    isPaused: () => control.paused,
    onProblem: (problem) => problems.push(problem),
  });
  const meetings = createMeetings({
    storage,
    ai,
    roster,
    gateway,
    rules: meetingRules,
    live,
    memories,
    tasks,
    isPaused: () => control.paused,
    onProblem: (problem) => problems.push(problem),
  });
  opened.push(tasks, meetings);
  tasks.start();
  meetings.start();

  const add = (change: Partial<NewTask> = {}): Task => {
    const task = tasks.add({
      id: randomUUID(),
      title: 'Plan a trip to Lisbon',
      description: 'In May, with 900 euros.',
      assigneeId: SOPHIE,
      priority: 'high',
      dueAt: 5_000,
      language: 'en-GB',
      start: true,
      coordinate: true,
      ...change,
    });
    if (typeof task === 'string') throw new Error(task);
    return task;
  };
  const of = (id: string) => tasks.details(id)!;
  /** Answers the request that runs now. */
  const answer = async (text: string, complete?: boolean) => {
    await settle();
    requests.at(-1)!.answer(text, complete);
    await settle();
  };
  const planFor = (id: string, parts: PartOf[]) =>
    answer(
      JSON.stringify({
        questions: [],
        parts: parts.map(([agentId, title, needs = []], index) => ({
          number: index + 1,
          employee: nameOf(agentId),
          title,
          description: `Write about ${title}.`,
          uses_results_of: needs,
        })),
      }),
    ).then(() => of(id).plan!);
  return {
    storage,
    roster,
    memories,
    tasks,
    meetings,
    requests,
    ai,
    events,
    problems,
    control,
    add,
    of,
    answer,
    planFor,
    /** A mission whose parts wait or run. */
    async divided(
      parts: PartOf[] = [
        [WILL, 'Budget'],
        [JULIA, 'Phrases'],
      ],
    ) {
      const { id } = add();
      const plan = await planFor(id, parts);
      const accepted = tasks.acceptPlan(id, {
        planId: plan.id,
        parts: plan.parts.map(({ position }) => position),
      });
      if (typeof accepted === 'string') throw new Error(accepted);
      return { id, plan, parts: of(id).parts! };
    },
    happened: () =>
      events.flatMap((event) =>
        event.type === 'activity' ? [event.activity.event] : [],
      ),
    pause: () => {
      control.paused = true;
      queue.pause();
      tasks.hold();
      meetings.hold();
    },
    resume: () => {
      control.paused = false;
      queue.resume();
    },
    count: () =>
      Number(
        storage.database.prepare('SELECT count(*) AS count FROM tasks').get()
          ?.count,
      ),
  };
}

export const states = (tasks: readonly Task[] = []) =>
  tasks.map(({ state }) => state);
