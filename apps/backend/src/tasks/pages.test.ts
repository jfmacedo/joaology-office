// Finished tasks beyond the ones that are listed at once. Synthetic data only.
import { expect, it } from 'vitest';
import { openOffice } from '../testMission.ts';

it('every finished task can be reached, page by page', () => {
  const { storage, tasks, add } = openOffice();
  const open = add({ start: false });
  const { title, description } = storage.database
    .prepare('SELECT title, description FROM tasks')
    .get()!;
  // The texts belong to another task, so nothing of it may be needed here.
  storage.database
    .prepare(
      `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n
         WHERE i < 1100)
       INSERT INTO tasks (id, created_by, assigned_agent_id, title,
         description, language, priority, status, coordinate, depth, version,
         created_at, updated_at, ended_at)
       SELECT printf('00000000-0000-4000-8000-%012d', i), created_by,
         assigned_agent_id, ?, ?, language, priority, 'completed', 0, 0, 1,
         i / 3, i / 3, i / 3
       FROM n, tasks`,
    )
    .run(title!, description!);
  // All of these are damaged, and still no page is the last one too early.
  const first = tasks.page();
  expect(first.tasks.map(({ id }) => id)).toEqual([open.id]);
  const second = tasks.page(first.next!);
  const third = tasks.page(second.next!);
  expect([first.next, second.next, third.next]).toEqual([
    '00000000-0000-4000-8000-000000000601',
    '00000000-0000-4000-8000-000000000101',
    null,
  ]);
  expect(tasks.page('unknown')).toEqual({ tasks: [], next: null });
});

it('a page continues after the last task of the one before', () => {
  const { storage, tasks, add } = openOffice();
  const made = Array.from({ length: 3 }, () => add({ start: false }).id);
  storage.database.exec(
    `UPDATE tasks SET status = 'completed', updated_at = 5, ended_at = 5`,
  );
  const ids = (before?: string) => tasks.page(before).tasks.map(({ id }) => id);
  expect(ids()).toEqual(made.toReversed());
  expect(ids(made[2])).toEqual([made[1], made[0]]);
});
