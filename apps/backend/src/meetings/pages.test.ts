// Ended meetings beyond the ones that are listed at once. Synthetic data only.
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { openOffice, SOPHIE, WILL } from '../testMission.ts';

it('every ended meeting can be reached, page by page', () => {
  const { storage, meetings } = openOffice();
  const made = Array.from({ length: 5 }, () => {
    const meeting = meetings.add({
      id: randomUUID(),
      title: 'Synthetic meeting',
      purpose: '',
      agenda: ['Synthetic point'],
      participants: [SOPHIE, WILL],
      taskId: null,
      language: 'en-GB',
    });
    if (typeof meeting === 'string') throw new Error(meeting);
    return meeting.id;
  });
  const open = made.pop();
  for (const id of made) meetings.cancel(id);
  const { database } = storage;
  // The same time for all, so only the order in the database tells them apart.
  database.exec('UPDATE meetings SET ended_at = 400 WHERE ended_at > 0');
  // Their texts can't be read, and still no page is the last one too early.
  database.exec(
    `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n
       WHERE i < 396)
     INSERT INTO meetings (id, created_by, title, purpose, agenda, language,
       status, turns, closing, version, created_at, updated_at, ended_at)
     SELECT printf('00000000-0000-4000-8000-%012d', i), created_by, title,
       purpose, agenda, language, 'cancelled', 0, 0, 1, i, i, i
     FROM n, (SELECT * FROM meetings LIMIT 1)`,
  );
  const first = meetings.list();
  expect(first.meetings.map(({ id }) => id)).toEqual([
    open,
    ...made.toReversed(),
  ]);
  expect(first.next).toBe('00000000-0000-4000-8000-000000000201');
  const second = meetings.list(first.next!);
  expect([second.meetings, second.next]).toEqual([[], null]);
  expect(meetings.list('unknown')).toMatchObject({ meetings: [], next: null });
  expect(meetings.list(made[2]).meetings.map(({ id }) => id)).toEqual([
    made[1],
    made[0],
  ]);
});
