import { LONGEST_PART, LONGEST_TITLE } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { openTestStorage } from '../testing.ts';
import { DELEGATION_RULES } from './rules.ts';
import { planMessages, planSchema, planText, readPlan } from './planning.ts';

const team = createRoster(openTestStorage()).all();
const [sophie, will, julia] = team as [
  (typeof team)[0],
  (typeof team)[0],
  (typeof team)[0],
];
const options = {
  candidates: [sophie, will, julia],
  room: 4,
  limits: DELEGATION_RULES,
};
const part = (change: object = {}) => ({
  employee: 'Will',
  title: 'Budget',
  description: 'Write a budget of 900 euros.',
  uses_results_of: [],
  ...change,
});
/** Numbers the parts as a model has to, unless a test says something else. */
const numbered = (value: unknown): unknown => {
  const { parts } = value as { parts?: unknown };
  return Array.isArray(parts)
    ? {
        ...(value as object),
        parts: parts.map((one: object, index) => ({
          number: index + 1,
          ...one,
        })),
      }
    : value;
};
const read = (value: unknown, more: object = {}) =>
  readPlan(JSON.stringify(numbered(value)), { ...options, ...more });

describe('a suggested plan', () => {
  it('is read with stable IDs, in order', () => {
    const plan = read({
      questions: ['  Which month?  ', ''],
      parts: [part(), part({ employee: 'Julia', title: 'Lessons' })],
    });
    expect(plan).toEqual({
      questions: ['Which month?'],
      parts: [
        {
          position: 0,
          assigneeId: will.id,
          title: 'Budget',
          description: 'Write a budget of 900 euros.',
        },
        {
          position: 1,
          assigneeId: julia.id,
          title: 'Lessons',
          description: 'Write a budget of 900 euros.',
        },
      ],
    });
    expect(planText(plan!, () => 'Name')).toContain('1. Name: Budget\nWrite');
  });

  it('can have only questions', () => {
    expect(read({ questions: ['Where to?'], parts: [] })).toEqual({
      questions: ['Where to?'],
      parts: [],
    });
  });

  const secret = ['pass', 'word: ', 'synthetic'].join('');
  it.each<[string, unknown]>([
    ['nothing', { questions: [], parts: [] }],
    ['no object', [part()]],
    ['a missing list', { parts: [part()] }],
    ['another field', { questions: [], parts: [part()], approved: true }],
    [
      'a part with more',
      { questions: [], parts: [part({ permissions: ['*'] })] },
    ],
    [
      'an unknown person',
      { questions: [], parts: [part({ employee: 'Mia' })] },
    ],
    ['an ID', { questions: [], parts: [part({ employee: will.id })] }],
    ['nobody', { questions: [], parts: [part({ employee: null })] }],
    ['no title', { questions: [], parts: [part({ title: ' ' })] }],
    ['two lines as title', { questions: [], parts: [part({ title: 'a\nb' })] }],
    [
      'a long title',
      {
        questions: [],
        parts: [part({ title: 'a'.repeat(LONGEST_TITLE + 1) })],
      },
    ],
    ['no description', { questions: [], parts: [part({ description: '' })] }],
    [
      'a long description',
      {
        questions: [],
        parts: [part({ description: 'a '.repeat(LONGEST_PART) + 'a' })],
      },
    ],
    ['hidden text', { questions: [], parts: [part({ title: 'a\u202eb' })] }],
    ['a secret', { questions: [], parts: [part({ description: secret })] }],
    ['a wrong number', { questions: [], parts: [part({ number: 2 })] }],
    ['the same work twice', { questions: [], parts: [part(), part()] }],
    [
      'too many parts',
      {
        questions: [],
        parts: [1, 2, 3, 4, 5].map((one) => part({ title: `Part ${one}` })),
      },
    ],
    ['too many questions', { questions: Array(6).fill('What?'), parts: [] }],
  ])('is refused as a whole with %s', (_, value) => {
    expect(read(value)).toBeUndefined();
  });

  it.each(['', 'null', 'Sure! {"questions":[],"parts":[]}', '{"parts":'])(
    'is not searched for in the text %j',
    (text) => {
      expect(readPlan(text, options)).toBeUndefined();
    },
  );

  it('may not repeat what the mission already has', () => {
    const value = { questions: [], parts: [part({ title: 'budget!' })] };
    const known = [{ assigneeId: will.id, title: 'Budget' }];
    expect(
      readPlan(JSON.stringify(numbered(value)), options, known),
    ).toBeUndefined();
    const others = [{ assigneeId: julia.id, title: 'Budget' }];
    expect(
      readPlan(JSON.stringify(numbered(value)), options, others),
    ).toBeDefined();
  });
});

describe('what the parts of a plan need', () => {
  const chain = (...needs: unknown[]) =>
    read({
      questions: [],
      parts: needs.map((one, index) =>
        part({ title: `Part ${index}`, uses_results_of: one }),
      ),
    });

  it('is read as positions, in any order', () => {
    const plan = chain([], [1], [2, 1]);
    expect(plan?.parts.map(({ needs }) => needs)).toEqual([
      undefined,
      [0],
      [0, 1],
    ]);
    expect(planText(plan!, () => 'Name')).toContain('(← 1, 2)');
    // A later part can be needed too.
    expect(chain([2], [])).toBeDefined();
  });

  it.each<[string, unknown[]]>([
    ['itself', [[1]]],
    ['a circle of two', [[2], [1]]],
    ['a circle of three beside a good part', [[], [4], [2], [3]]],
    ['a part that does not exist', [[], [3]]],
    ['part zero', [[], [0]]],
    ['a negative part', [[], [-1]]],
    ['a fraction', [[], [1.5]]],
    ['a word', [[], ['1']]],
    ['the same twice', [[], [1, 1]]],
    ['no list', [[], 1]],
    ['nothing at all', [[], null]],
  ])('is refused with %s', (_, needs) => {
    expect(chain(...needs)).toBeUndefined();
  });

  it('has a limit', () => {
    const limits = { ...DELEGATION_RULES, mostNeeds: 1 };
    const value = {
      questions: [],
      parts: [
        part({ title: 'a' }),
        part({ title: 'b' }),
        part({ title: 'c', uses_results_of: [1, 2] }),
      ],
    };
    expect(read(value)).toBeDefined();
    expect(read(value, { limits })).toBeUndefined();
  });
});

describe('the limits of a plan', () => {
  it('are the given ones, in the request, the form and the check', () => {
    const answer = (parts: number, questions: number) => ({
      parts: Array.from({ length: parts }, (_, index) =>
        part({ title: `Part ${index}` }),
      ),
      questions: Array.from({ length: questions }, () => 'What?'),
    });
    for (const [mostPartsAtOnce, mostQuestions] of [
      [2, 1],
      [6, 5],
      [10, 8],
    ] as const) {
      const limits = { ...DELEGATION_RULES, mostPartsAtOnce, mostQuestions };
      const more = { limits, room: 12 };
      expect(read(answer(mostPartsAtOnce, mostQuestions), more)).toBeDefined();
      expect(read(answer(mostPartsAtOnce + 1, 0), more)).toBeUndefined();
      expect(read(answer(1, mostQuestions + 1), more)).toBeUndefined();
      const planning = { ...options, ...more, coordinator: sophie };
      expect(planSchema(planning)).toMatchObject({
        properties: {
          questions: { maxItems: mostQuestions },
          parts: { maxItems: mostPartsAtOnce },
        },
      });
      const [system] = planMessages(planning, 'Plan a trip', 'en-GB', []);
      expect(system?.content).toContain(`at most ${mostPartsAtOnce}.`);
    }
    // What is left in the mission still counts.
    const limits = { ...DELEGATION_RULES, mostPartsAtOnce: 10 };
    expect(read(answer(4, 0), { limits, room: 3 })).toBeUndefined();
  });
});

describe('the request for a plan', () => {
  it('names exactly those who may get a part, and no ID', () => {
    const planning = {
      coordinator: sophie,
      candidates: [will],
      room: 2,
      limits: DELEGATION_RULES,
    };
    const messages = planMessages(
      planning,
      'Planeje a viagem de férias para Lisboa',
      'en-GB',
      [{ text: 'Shared note' }],
    );
    const [system, user] = messages.map(({ content }) => content);
    expect(system).toContain('- Will, Financial Analyst');
    expect(system).not.toContain('Julia');
    expect(system).toContain('Brazilian Portuguese');
    expect(user).toContain('Shared note');
    expect(JSON.stringify(messages)).not.toMatch(/agent-\d/);
    expect(JSON.stringify(planSchema(planning))).toContain('"enum":["Will"]');
  });
});
