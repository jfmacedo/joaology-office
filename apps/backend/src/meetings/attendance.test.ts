// The CEO in a meeting, with answers that the test gives. Synthetic data only.
import type { Meeting, NewMeeting, NewRemark } from '@office/shared';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ALEX,
  JULIA,
  openOffice,
  settle,
  SOPHIE,
  WILL,
} from '../testMission.ts';
import { openTestStorage } from '../testing.ts';
import { fitted, minutesMessages, type Said } from './prompts.ts';
import { MEETING_RULES } from './rules.ts';

type Office = ReturnType<typeof openOffice>;

function ok<Result>(result: Result | string): Result {
  if (typeof result === 'string') throw new Error(result);
  return result;
}
const now = ({ meetings }: Office, { id }: Pick<Meeting, 'id'>) =>
  meetings.details(id)!;
const go = (office: Office, { id }: Pick<Meeting, 'id'>) =>
  ok(office.meetings.begin(id, now(office, { id }).meeting.version));
const started = async (
  office: Office,
  mode: 'attend' | 'observe' = 'attend',
  change: Partial<NewMeeting> = {},
) => {
  const { id } = ok(
    office.meetings.add({
      id: randomUUID(),
      title: 'A trip to Lisbon',
      purpose: 'Agree on a budget.',
      agenda: ['Costs'],
      participants: [SOPHIE, WILL],
      taskId: null,
      language: 'en-GB',
      ...change,
    }),
  );
  ok(office.meetings.attend(id, mode));
  const meeting = go(office, { id });
  await settle();
  return meeting;
};
const say = (
  office: Office,
  { id }: Pick<Meeting, 'id'>,
  text: string,
  change: Partial<NewRemark> = {},
) =>
  office.meetings.remark(id, {
    id: randomUUID(),
    to: null,
    text,
    answer: true,
    ...change,
  });
const discuss = async (office: Office, count: number) => {
  for (let i = 0; i < count; i++) await office.answer(`Idea ${String(i)}`);
};
const last = ({ requests }: Office) => requests.at(-1)!.job;
const lastText = (office: Office) =>
  last(office)
    .messages.map(({ content }) => content)
    .join('\n');
const MINUTES = (from: number[]) =>
  JSON.stringify({
    summary: 'Done.',
    decisions: [{ text: 'At most 900 euros.', from }],
    open_questions: [],
    action_items: [],
  });

describe('an attending CEO', () => {
  it('gets an answer before the next contribution, and nobody is cut off', async () => {
    const office = openOffice();
    const meeting = await started(office);
    ok(say(office, meeting, 'What about the train?', { to: WILL }));
    await settle();
    // Sophie goes on.
    expect(office.requests).toHaveLength(1);
    await office.answer('Idea 1');
    expect(last(office).agentId).toBe(WILL);
    expect(last(office).maxTokens).toBe(MEETING_RULES.answerTokens);
    expect(lastText(office)).toContain('The CEO says this to you:');
    expect(lastText(office)).toContain('> What about the train?');
    await office.answer('It takes three hours.');
    // The turn of Will is still his.
    expect(last(office)).toMatchObject({ agentId: WILL });
    expect(lastText(office)).toContain('contribution 2 of 6');
    const { contributions, remarks, meeting: after } = now(office, meeting);
    expect(after).toMatchObject({
      spoken: 1,
      remarks: 1,
      answers: 1,
      asked: [],
    });
    expect(remarks).toMatchObject([
      { number: 1, to: WILL, asked: [{ agentId: WILL, state: 'answered' }] },
    ]);
    expect(
      contributions.map(({ number, answers }) => [number, answers]),
    ).toEqual([
      [2, undefined],
      [3, 1],
    ]);
  });

  it('is answered by the leader for everyone, and by one more if wanted', async () => {
    const office = openOffice();
    const meeting = await started(office);
    const remarkId = randomUUID();
    ok(say(office, meeting, 'Is May fine?', { id: remarkId }));
    ok(office.meetings.askAnother(meeting.id, { remarkId, agentId: WILL }));
    ok(office.meetings.askAnother(meeting.id, { remarkId, agentId: WILL }));
    expect(now(office, meeting).meeting.answers).toBe(2);
    await office.answer('Idea');
    expect(last(office).agentId).toBe(SOPHIE);
    expect(lastText(office)).toContain('you answer for the team');
    await office.answer('Yes');
    expect(last(office).agentId).toBe(WILL);
    expect(
      office.meetings.askAnother(meeting.id, { remarkId, agentId: ALEX }),
    ).toBe('not_available');
  });

  it('gets each answer to the right remark', async () => {
    const office = openOffice();
    const meeting = await started(office);
    const first = randomUUID();
    ok(say(office, meeting, 'First', { id: first, to: SOPHIE }));
    ok(say(office, meeting, 'Second', { to: WILL }));
    ok(
      office.meetings.askAnother(meeting.id, {
        remarkId: first,
        agentId: WILL,
      }),
    );
    await office.answer('Idea');
    await office.answer('One');
    expect(lastText(office)).toMatch(/says this to you:\n> Second/);
    await office.answer('Two');
    expect(lastText(office)).toMatch(/says this to you:\n> First/);
  });

  it('decides when the minutes are written', async () => {
    const office = openOffice();
    const meeting = await started(office);
    await discuss(office, 6);
    expect(now(office, meeting).meeting).toMatchObject({
      state: 'waiting',
      problem: 'your_turn',
      closing: false,
    });
    expect(office.happened()).toContain('meeting-your-turn');
    expect(office.requests).toHaveLength(6);
    // A question lets it go on, and a comment alone doesn't.
    ok(say(office, meeting, 'Thank you.', { answer: false }));
    await settle();
    expect(office.requests).toHaveLength(6);
    ok(say(office, meeting, 'And the hotel?'));
    await office.answer('Near the river.');
    expect(now(office, meeting).meeting.problem).toBe('your_turn');
    ok(office.meetings.finish(meeting.id));
    await settle();
    expect(lastText(office)).toContain(
      '[7] The CEO to everyone:\n> Thank you.',
    );
    await office.answer(MINUTES([8, 9]));
    expect(now(office, meeting)).toMatchObject({
      meeting: { state: 'completed', spoken: 6 },
      minutes: { decisions: [{ from: [8, 9] }] },
    });
  });

  it('is read by the next speakers, also without an answer', async () => {
    const office = openOffice();
    const meeting = await started(office);
    ok(say(office, meeting, 'Not by plane.', { answer: false }));
    await office.answer('Idea');
    expect(last(office).agentId).toBe(WILL);
    expect(lastText(office)).toContain('> Not by plane.');
    expect(last(office).messages[0]?.content).not.toContain('plane');
  });

  it('is heard by a speaker who still waits for the model', async () => {
    const office = openOffice();
    office.add({ coordinate: false, assigneeId: JULIA });
    await settle();
    const meeting = await started(office);
    ok(say(office, meeting, 'Not by plane.', { answer: false }));
    await settle();
    await office.answer('A result of Julia');
    expect(last(office).meetingId).toBe(meeting.id);
    expect(lastText(office)).toContain('> Not by plane.');
  });
});

describe('the limits of the CEO', () => {
  it('are counted apart from the contributions and from each other', async () => {
    const office = openOffice({
      meetingRules: { ...MEETING_RULES, mostRemarks: 3, mostAnswers: 1 },
    });
    const meeting = await started(office);
    ok(say(office, meeting, 'One'));
    ok(say(office, meeting, 'Two'));
    ok(say(office, meeting, 'Three'));
    expect(say(office, meeting, 'Four')).toBe('not_available');
    expect(now(office, meeting).meeting).toMatchObject({
      remarks: 3,
      answers: 1,
      turns: 6,
    });
    expect(office.meetings.list().limits).toMatchObject({
      mostRemarks: 3,
      mostAnswers: 1,
      mostTurns: 6,
    });
    await discuss(office, 7);
    expect(office.requests).toHaveLength(7);
    // Nothing that was said is lost.
    ok(office.meetings.finish(meeting.id));
    await settle();
    for (const text of ['One', 'Two', 'Three']) {
      expect(lastText(office)).toContain(`> ${text}`);
    }
  });

  it('refuse an observer, strangers, secrets and long remarks', async () => {
    const office = openOffice();
    const observed = await started(office, 'observe');
    expect(say(office, observed, 'Hello')).toBe('outdated');
    ok(office.meetings.attend(observed.id, 'attend'));
    expect(say(office, observed, 'Hello', { to: ALEX })).toBe('not_available');
    expect(say(office, observed, 'x'.repeat(301))).toBe('not_available');
    const secret = `password: ${['Kx9', 'vT2', 'mQ7z'].join('')}`;
    expect(say(office, observed, secret)).toBe('contains_secret');
    expect(now(office, observed).remarks).toEqual([]);
  });

  it('save a remark once, however often it is sent', async () => {
    const office = openOffice();
    const meeting = await started(office);
    const id = randomUUID();
    const { version } = ok(say(office, meeting, 'Once', { id }));
    expect(ok(say(office, meeting, 'Once', { id })).version).toBe(version);
    expect(say(office, meeting, 'Changed', { id })).toBe('outdated');
    expect(now(office, meeting).remarks).toHaveLength(1);
    const other = randomUUID();
    ok(office.meetings.pauseOne(meeting.id));
    const second = await started(office);
    expect(say(office, second, 'Once', { id })).toBe('outdated');
    expect(say(office, { id: other }, 'Lost')).toBe('not_found');
  });
});

describe('an observing CEO', () => {
  it('changes nothing about how a meeting ends', async () => {
    const office = openOffice();
    const meeting = await started(office, 'observe');
    await discuss(office, 6);
    await office.answer(MINUTES([1]));
    expect(now(office, meeting).meeting.state).toBe('completed');
  });

  it('is what every meeting begins with', async () => {
    const office = openOffice();
    const meeting = await started(office, 'observe');
    expect(meeting.ceoMode).toBe('observe');
    ok(office.meetings.attend(meeting.id, 'attend'));
    ok(office.meetings.attend(meeting.id, 'observe'));
    await discuss(office, 6);
    expect(now(office, meeting).meeting.closing).toBe(true);
    expect(office.meetings.attend(meeting.id, 'attend')).toBe('outdated');
  });
});

describe('stopping with a question that is open', () => {
  it('keeps the question over a pause, and answers it afterwards', async () => {
    const office = openOffice();
    const meeting = await started(office);
    ok(say(office, meeting, 'Which week?', { to: WILL }));
    ok(office.meetings.pauseOne(meeting.id));
    ok(say(office, meeting, 'Maybe May.', { answer: false }));
    await settle();
    expect(office.requests).toHaveLength(1);
    go(office, meeting);
    await settle();
    expect(last(office).agentId).toBe(WILL);
    expect(lastText(office)).toContain('> Maybe May.');
  });

  it('refuses remarks in the emergency pause, and loses none', async () => {
    const office = openOffice();
    const meeting = await started(office);
    ok(say(office, meeting, 'Which week?'));
    office.pause();
    await settle();
    expect(say(office, meeting, 'Hello?')).toBe('office_paused');
    office.resume();
    await settle();
    expect(office.requests).toHaveLength(1);
    expect(now(office, meeting).meeting).toMatchObject({
      state: 'waiting',
      problem: 'paused',
      asked: [{ agentId: SOPHIE }],
    });
  });

  it('survives a restart', async () => {
    const storage = openTestStorage();
    const before = openOffice({ storage });
    const meeting = await started(before);
    ok(say(before, meeting, 'Which week?', { to: WILL }));
    before.meetings.stop();
    before.tasks.stop();
    const after = openOffice({ storage });
    await settle();
    expect(after.requests).toHaveLength(0);
    go(after, meeting);
    await settle();
    expect(last(after).agentId).toBe(WILL);
    expect(lastText(after)).toContain('> Which week?');
  });

  it('can go on without an answer that does not work', async () => {
    const office = openOffice();
    const meeting = await started(office);
    ok(say(office, meeting, 'Which week?', { to: WILL }));
    await office.answer('Idea');
    await office.answer('');
    const { meeting: held } = now(office, meeting);
    expect(held).toMatchObject({ state: 'waiting', problem: 'failed' });
    expect(office.meetings.skipAnswer(held.id, held.version - 1)).toBe(
      'outdated',
    );
    const skipped = ok(office.meetings.skipAnswer(held.id, held.version));
    expect(skipped).toMatchObject({ state: 'running', answers: 0, asked: [] });
    await settle();
    expect(lastText(office)).toContain('contribution 2 of 6');
    expect(now(office, meeting).remarks[0]?.asked[0]?.state).toBe('skipped');
  });

  it('is dropped by the end, and by cancelling, but the words stay', async () => {
    for (const end of ['finish', 'cancel'] as const) {
      const office = openOffice();
      const meeting = await started(office);
      await office.answer('Idea');
      ok(say(office, meeting, 'Which week?'));
      ok(office.meetings[end](meeting.id));
      expect(now(office, meeting).remarks).toMatchObject([
        { text: 'Which week?', asked: [{ state: 'skipped' }] },
      ]);
      expect(say(office, meeting, 'Late')).toBe('outdated');
    }
  });
});

describe('the conference room', () => {
  const room = (office: Office) => office.meetings.inRoom();

  it('is left at the emergency pause, but not at a short pause', async () => {
    const office = openOffice();
    expect(room(office)).toBeUndefined();
    const meeting = await started(office);
    expect(room(office)).toMatchObject({
      id: meeting.id,
      running: true,
      participants: [SOPHIE, WILL],
    });
    ok(office.meetings.pauseOne(meeting.id));
    expect(room(office)).toMatchObject({ running: false });
    office.pause();
    expect(room(office)).toBeUndefined();
    office.resume();
    expect(room(office)).toBeUndefined();
    go(office, meeting);
    expect(room(office)).toMatchObject({ running: true });
    ok(office.meetings.cancel(meeting.id));
    expect(room(office)).toBeUndefined();
  });

  it('is left after a failure, a restart and the minutes', async () => {
    const storage = openTestStorage();
    const office = openOffice({ storage });
    const meeting = await started(office);
    await office.answer('');
    expect(room(office)).toBeUndefined();
    go(office, meeting);
    await settle();
    expect(room(office)).toBeDefined();
    ok(office.meetings.pauseOne(meeting.id));
    office.meetings.stop();
    office.tasks.stop();
    const after = openOffice({ storage });
    expect(room(after)).toBeUndefined();
    go(after, meeting);
    await discuss(after, 6);
    expect(room(after)).toMatchObject({ problem: 'your_turn' });
    ok(after.meetings.finish(meeting.id));
    await after.answer(MINUTES([1]));
    expect(now(after, meeting).meeting.state).toBe('completed');
    expect(room(after)).toBeUndefined();
  });

  it('holds only the meeting that runs', async () => {
    const office = openOffice();
    const first = await started(office);
    ok(office.meetings.pauseOne(first.id));
    const second = await started(office, 'observe', {
      participants: [JULIA, WILL],
    });
    expect(room(office)?.id).toBe(second.id);
  });
});

describe('a discussion that is too long for the model', () => {
  const said: Said[] = [
    { number: 1, agentId: SOPHIE, text: 'old '.repeat(250) },
    { number: 2, to: null, text: 'ceo '.repeat(74) },
    { number: 3, agentId: WILL, text: 'new '.repeat(250) },
  ];
  const write = (texts: readonly Said[]) => [
    {
      role: 'user' as const,
      content: texts.map(({ text }) => text).join('\n'),
    },
  ];
  const fit = (longestRequest: number) =>
    fitted(
      { said, language: 'en' },
      { longestRequest, shortestText: 200 },
      write,
    );

  it('is not touched while it fits', () => {
    expect(fit(5_000)).toEqual({ messages: write(said), condensed: false });
  });

  it('shortens the oldest text first, with a mark', () => {
    const { messages, condensed } = fit(1_900);
    const { content } = messages[0]!;
    expect(condensed).toBe(true);
    expect(content.length).toBeLessThanOrEqual(1_900);
    expect(content).toContain('[shortened]');
    expect(content).toContain(said[2]!.text);
  });

  it('never shortens what the CEO has said', () => {
    const { messages } = fit(1);
    expect(messages[0]!.content).toContain(said[1]!.text);
    expect(messages[0]!.content.match(/\[shortened\]/g)).toHaveLength(2);
  });

  it('holds with every limit reached, and says so in the meeting', async () => {
    const office = openOffice();
    const meeting = await started(office);
    for (let i = 0; i < 10; i++) {
      const text = `Remark ${String(i)} ${'wish '.repeat(57)}`.trim();
      ok(say(office, meeting, text));
    }
    for (let i = 0; i < 12; i++) await office.answer('word '.repeat(300));
    ok(office.meetings.finish(meeting.id));
    await settle();
    const text = lastText(office);
    for (let i = 0; i < 10; i++) {
      expect(text).toContain(
        `Remark ${String(i)} ${'wish '.repeat(57)}`.trim(),
      );
    }
    await office.answer(MINUTES([1]));
    const { minutes, contributions } = now(office, meeting);
    expect(minutes?.condensed).toBe(true);
    expect(contributions[0]?.condensed).toBe(false);
    // The full texts stay.
    expect(contributions[1]!.text.length).toBeGreaterThan(500);
  });

  it('counts the instructions too', () => {
    const office = openOffice();
    const [leader] = office.roster.all();
    const { messages } = fitted(
      { said, language: 'en' },
      { longestRequest: 2_500, shortestText: 200 },
      (shown) =>
        minutesMessages({
          meeting: { title: 'x', purpose: '', agenda: ['y'] },
          participants: office.roster.all(),
          said: shown,
          language: 'en',
          leader: leader!,
          rules: MEETING_RULES,
        }),
    );
    expect(messages).toHaveLength(2);
  });
});
