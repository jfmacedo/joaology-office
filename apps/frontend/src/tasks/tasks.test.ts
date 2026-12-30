import { INITIAL_TEAM, TASK_STATES } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { enGB } from '../i18n/en-GB.ts';
import { arrangeTasks, COLUMNS } from './board.ts';
import { demoTasks } from './demoTasks.ts';
import { TaskBoard } from './TaskBoard.tsx';

const DEMO_TASKS = demoTasks(enGB);

describe('board', () => {
  it('has exactly one column for every task state', () => {
    const states = COLUMNS.flatMap(({ states }) => states);
    expect(states.toSorted()).toEqual(TASK_STATES.toSorted());
  });

  it('shows only completed tasks as completed', () => {
    const column = COLUMNS.find(({ id }) => id === 'completed');
    expect(column?.states).toEqual(['completed']);
  });

  it('puts every task in one column, the most important first', () => {
    const columns = arrangeTasks(DEMO_TASKS);
    expect(columns.flatMap(({ tasks }) => tasks)).toHaveLength(
      DEMO_TASKS.length,
    );
    expect(columns[0]?.tasks.map(({ priority }) => priority)).toEqual([
      'high',
      'medium',
      'low',
    ]);
  });

  it('filters by employee', () => {
    const ids = arrangeTasks(DEMO_TASKS, 'agent-07').flatMap(({ tasks }) =>
      tasks.map(({ assigneeId }) => assigneeId),
    );
    expect(ids).toEqual(['agent-07', 'agent-07']);
  });

  it('says so when a column is empty', () => {
    const markup = renderToStaticMarkup(
      createElement(TaskBoard, { tasks: [], demo: false }),
    );
    for (const { id } of COLUMNS) {
      const { title, empty } = enGB.tasks.columns[id];
      expect(markup).toContain(title);
      expect(markup).toContain(empty);
    }
    expect(markup).not.toContain('<article');
  });
});

describe('demo tasks', () => {
  it('are all labelled', () => {
    const markup = renderToStaticMarkup(
      createElement(TaskBoard, { tasks: DEMO_TASKS, demo: true }),
    );
    expect(markup.match(/<article/g)).toHaveLength(DEMO_TASKS.length);
    expect(markup.match(/>Demo</g)).toHaveLength(DEMO_TASKS.length);
  });

  it('cover every state and belong to real employees, never to the CEO', () => {
    expect(new Set(DEMO_TASKS.map(({ state }) => state)).size).toBe(
      TASK_STATES.length,
    );
    const employees = INITIAL_TEAM.employees.map(({ id }) => id);
    for (const { assigneeId } of DEMO_TASKS) {
      expect(employees).toContain(assigneeId);
    }
  });
});
