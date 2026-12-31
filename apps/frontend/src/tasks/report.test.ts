import type { LeftOut, Report, Task } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enGB } from '../i18n/en-GB.ts';
import { combineResults } from '../services/tasks.ts';
import { ReportBasis, ReportReview } from './FinalReport.tsx';
import { taskProblemText } from './TaskParts.tsx';

const task = (change: Partial<Task> = {}): Task => ({
  id: 'one',
  title: 'Trip',
  description: '',
  assigneeId: 'agent-01',
  priority: 'medium',
  dueAt: null,
  state: 'waiting_input',
  coordinate: true,
  plan: 'accepted',
  version: 4,
  createdAt: 1,
  updatedAt: 1,
  ...change,
});
const { report: words } = enGB.tasks;
const review = (
  kind: 'complete' | 'partial',
  paused = false,
  leftOut: readonly LeftOut[] = [],
  unfinished: readonly Task[] = [],
) =>
  renderToStaticMarkup(
    createElement(ReportReview, {
      task: task(),
      kind,
      parts: [
        task({ id: 'a', title: 'Budget', state: 'completed' }),
        ...(kind === 'partial'
          ? [
              task({ id: 'b', title: 'Phrases <b>', state: 'failed' }),
              task({ id: 'c', state: 'completed', partial: true }),
            ]
          : []),
      ],
      leftOut,
      unfinished,
      busy: false,
      paused,
      onCombine: () => {},
    }),
  );
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the question for a final report', () => {
  it('names everything that is missing before the CEO agrees', () => {
    const html = review('partial');
    expect(html).toContain('Phrases &lt;b&gt; (Failed)');
    expect(html).toContain(`(${words.partial})`);
    expect(html).not.toContain('Budget');
    expect(html).toContain(words.gapsHelp);
    expect(html).toContain(words.writeAnyway);
  });

  it('names a finished text that can’t be used, and why', () => {
    const problem = 'not_allowed';
    const html = review('partial', false, [{ taskId: 'a', problem }]);
    expect(html).toContain(`Budget (${words.problems.not_allowed}`);
    // Nothing would be left.
    const only = review('complete', false, [{ taskId: 'a', problem }]);
    expect(only).toMatch(/disabled=""/);
  });

  it('needs a confirmation of its own before it cancels something', () => {
    const open = task({ id: 'd', title: 'Deep part' });
    const html = review('partial', false, [], [open]);
    expect(html).toContain(words.cancels);
    expect(html).toContain('Sophie: Deep part (Waiting for you)');
    expect(html).toContain(words.confirmCancel);
    expect(html).toMatch(/disabled=""/);
    expect(review('partial')).not.toContain(words.confirmCancel);
  });

  it('is simple if nothing is missing, and waits for the pause', () => {
    expect(review('complete')).toContain(words.ready('Sophie'));
    expect(review('complete')).not.toContain(words.gapsHelp);
    expect(review('complete', true)).toMatch(/disabled=""/);
  });
});

describe('what a report is based on', () => {
  const report: Report = {
    partial: true,
    approvedAt: 1,
    parts: [
      {
        taskId: 'a',
        agentId: 'agent-02',
        title: 'Budget',
        state: 'completed',
        used: true,
      },
      {
        taskId: 'b',
        agentId: 'agent-03',
        title: 'Phrases',
        state: 'cancelled',
        used: false,
        problem: 'cancelled',
      },
      {
        taskId: 'c',
        agentId: 'agent-05',
        title: 'Options',
        state: 'completed',
        used: false,
        problem: 'not_shared',
      },
    ],
  };

  it('shows used, stopped and left-out parts, with their authors', () => {
    const html = renderToStaticMarkup(createElement(ReportBasis, { report }));
    expect(html).toContain('Will: Budget');
    expect(html).toContain(`>${words.used}<`);
    expect(html).toContain(`${words.missing}: Cancelled`);
    expect(html).toContain(words.problems.not_shared);
    expect(html).toContain(words.basisPartial);
    expect(html).toContain(words.check);
  });

  it('gives advice that helps for a divided task', () => {
    const problem = 'too_long';
    expect(taskProblemText(enGB, task({ problem }))).toBe(
      words.problems.too_long,
    );
    expect(taskProblemText(enGB, { state: 'failed', problem })).toBe(
      enGB.tasks.problems.too_long,
    );
  });
});

describe('the request', () => {
  it('says exactly what was seen and agreed to', async () => {
    const fetched = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify(task({ state: 'queued' })))),
    );
    vi.stubGlobal('fetch', fetched);
    await combineResults(
      'one',
      { version: 4, partial: true, without: ['a'], cancels: ['b'] },
      'token',
    );
    expect(fetched).toHaveBeenCalledWith(
      '/api/tasks/one/report',
      expect.objectContaining({
        body: '{"version":4,"partial":true,"without":["a"],"cancels":["b"]}',
      }),
    );
  });

  it.each([
    ['needs_approval', 'incomplete'],
    ['mission_closed', 'closed'],
  ])('explains %s', async (error, failure) => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response(JSON.stringify({ error }), { status: 409 })),
    );
    expect(
      await combineResults(
        'one',
        { version: 4, partial: false, without: [], cancels: [] },
        'token',
      ),
    ).toBe(failure);
  });
});
