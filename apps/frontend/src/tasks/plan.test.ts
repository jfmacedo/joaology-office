import type { Plan, Task } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enGB } from '../i18n/en-GB.ts';
import { acceptPlan, loadDelegates, rejectPlan } from '../services/tasks.ts';
import {
  choose,
  Contributions,
  PartList,
  PartOf,
  PlanReview,
} from './PlanParts.tsx';
import { TaskBoard } from './TaskBoard.tsx';
import { planNote, taskProblemText } from './TaskParts.tsx';
import { taskStore } from './taskStore.ts';

const task = (change: Partial<Task> = {}): Task => ({
  id: 'one',
  title: 'Plan <the> trip',
  description: '',
  assigneeId: 'agent-01',
  priority: 'medium',
  dueAt: null,
  state: 'waiting_input',
  coordinate: true,
  plan: 'proposed',
  version: 1,
  createdAt: 1,
  updatedAt: 1,
  ...change,
});
const part = (change: Partial<Task> = {}) =>
  task({
    id: 'two',
    title: 'Budget',
    assigneeId: 'agent-02',
    state: 'running',
    coordinate: false,
    plan: undefined as never,
    part: { parentId: 'one', missionId: 'one', depth: 1 },
    ...change,
  });
const plan: Plan = {
  id: 'plan',
  state: 'proposed',
  parts: [
    {
      position: 0,
      assigneeId: 'agent-02',
      title: 'Budget',
      description: '<b>900</b> euros',
    },
  ],
  questions: ['Which month?'],
  createdAt: 1,
};
const { plan: words } = enGB.tasks;

const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
afterEach(() => {
  vi.unstubAllGlobals();
  taskStore.reset();
});

const review = (change: object = {}) =>
  renderToStaticMarkup(
    createElement(PlanReview, {
      plan,
      busy: false,
      paused: false,
      onAccept: () => {},
      onReject: () => {},
      ...change,
    }),
  );

describe('a suggested plan', () => {
  it('shows every part as text, with the open questions', () => {
    const html = review();
    expect(html).toContain('Will: Budget');
    expect(html).toContain('&lt;b&gt;900&lt;/b&gt; euros');
    expect(html).toContain('Which month?');
    expect(html).toContain(words.accept);
    expect(html).toContain(enGB.chat.disclaimer);
  });

  it('can only be rejected if it has no parts, and not accepted in a pause', () => {
    const html = review({ plan: { ...plan, parts: [] } });
    expect(html).not.toContain(words.accept);
    expect(html).toContain(words.reject);
    expect(review({ paused: true })).toMatch(
      new RegExp(`disabled=""[^>]*>${words.accept}`),
    );
  });

  it('says on the card what the CEO has to do', () => {
    expect(planNote(enGB, task())).toBe(words.waits);
    expect(planNote(enGB, task({ plan: 'incomplete' }))).toBe(words.unclear);
    expect(planNote(enGB, task({ plan: 'accepted' }))).toBe(words.ended);
    expect(planNote(enGB, task({ plan: 'accepted', state: 'running' }))).toBe(
      enGB.tasks.report.isWritten,
    );
    expect(
      planNote(
        enGB,
        task({ plan: 'accepted', state: 'completed', partial: true }),
      ),
    ).toBe(enGB.tasks.report.isPartial);
    expect(planNote(enGB, task({ plan: 'rejected' }))).toBeUndefined();
    expect(planNote(enGB, task({ state: 'queued' }))).toBeUndefined();
    expect(planNote(enGB, task({ state: 'awaiting_approval' }))).toBe(
      enGB.tasks.asksApproval,
    );
    expect(planNote(enGB, task({ problem: 'paused' }))).toBeUndefined();
    expect(
      taskProblemText(enGB, { state: 'failed', problem: 'invalid_plan' }),
    ).toBe(enGB.tasks.problems.invalid_plan);
  });
});

describe('parts', () => {
  it('are shown with their newest state and the way back', () => {
    taskStore.apply(task());
    taskStore.apply(part({ version: 2, state: 'completed' }));
    const list = renderToStaticMarkup(
      createElement(PartList, { parts: [part()] }),
    );
    expect(list).toContain('Will: Budget');
    expect(list).toContain(enGB.tasks.states.completed);
    const back = renderToStaticMarkup(
      createElement(PartOf, { parentId: 'one' }),
    );
    expect(back).toContain('Part of “Plan &lt;the&gt; trip”');
    const board = renderToStaticMarkup(
      createElement(TaskBoard, { tasks: [task(), part()], demo: false }),
    );
    expect(board).toContain('Part of “Plan &lt;the&gt; trip”');
    expect(board).toContain(words.waits);
  });
});

describe('parts that need each other', () => {
  const chain = [undefined, [0], [1], undefined].map((needs, position) => ({
    position,
    assigneeId: 'agent-02',
    title: `Part ${position}`,
    description: 'x',
    ...(needs && { needs }),
  }));
  const all = new Set([0, 1, 2, 3]);

  it('are only chosen together with what they need', () => {
    const left = choose(chain, all, 0, false);
    expect([...left]).toEqual([3]);
    expect([...choose(chain, left, 2, true)].toSorted()).toEqual([0, 1, 2, 3]);
    expect([...choose(chain, all, 2, false)]).toEqual([0, 1, 3]);
    expect([...choose(chain, new Set(), 1, true)].toSorted()).toEqual([0, 1]);
  });

  it('say so before and after the plan is accepted', () => {
    expect(review({ plan: { ...plan, parts: chain } })).toContain(
      words.needs('Part 0'),
    );
    expect(review()).not.toContain(words.helpLinked);
    const second = part({
      id: 'three',
      title: 'Summary',
      state: 'waiting_dependency',
      part: { parentId: 'one', missionId: 'one', depth: 1, needs: ['two'] },
    });
    const list = renderToStaticMarkup(
      createElement(PartList, { parts: [part(), second] }),
    );
    expect(list).toContain(words.needs('Budget'));
  });

  it('show what was passed on, as text', () => {
    const html = renderToStaticMarkup(
      createElement(Contributions, {
        messages: [
          {
            fromTaskId: 'two',
            fromAgentId: 'agent-02',
            text: '<img src=x>',
            shortened: true,
            at: 1,
          },
        ],
      }),
    );
    expect(html).toContain(words.from('Will'));
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).toContain(words.shortened);
    expect(html).toContain(`${words.contributions} (${words.incomplete})`);
  });

  it('show in the list which one has stopped, and why', () => {
    const stopped = part({
      state: 'waiting_input',
      problem: 'memory_revoked',
    });
    const next = part({
      id: 'three',
      state: 'waiting_input',
      problem: 'dependency',
    });
    const list = renderToStaticMarkup(
      createElement(PartList, { parts: [stopped, next] }),
    );
    expect(list).toContain(enGB.tasks.problems.memory_revoked);
    expect(list).toContain(enGB.tasks.problems.dependency);
  });

  it.each([
    'dependency',
    'not_allowed',
    'memory_revoked',
    'not_shared',
    'unreadable',
  ] as const)('explain why they stop: %s', (problem) => {
    expect(taskProblemText(enGB, { state: 'waiting_input', problem })).toBe(
      enGB.tasks.problems[problem],
    );
  });
});

describe('plan requests', () => {
  it('send exactly what was chosen, with the token', async () => {
    const fetched = reply(task({ plan: 'accepted' }));
    await acceptPlan('one', { planId: 'plan', parts: [0] }, 'token');
    expect(fetched).toHaveBeenCalledWith(
      '/api/tasks/one/plan/accept',
      expect.objectContaining({
        method: 'POST',
        body: '{"planId":"plan","parts":[0]}',
        headers: expect.objectContaining({ 'x-csrf-token': 'token' }) as object,
      }),
    );
    reply({ error: 'not_available' }, 409);
    expect(await rejectPlan('one', 'plan', 'token')).toBe('not_allowed');
    reply({ error: 'dependency_open' }, 409);
    expect(await rejectPlan('one', 'plan', 'token')).toBe('blocked');
  });

  it('know who can plan only from a valid answer', async () => {
    reply({ delegates: [{ agentId: 'agent-01', to: ['agent-02'] }] });
    expect(await loadDelegates()).toHaveLength(1);
    reply({ delegates: [{ agentId: 'agent-01' }] });
    expect(await loadDelegates()).toBeUndefined();
  });
});
