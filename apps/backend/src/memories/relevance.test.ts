import type { MemoryKind } from '@office/shared';
import { describe, expect, it } from 'vitest';
import {
  chooseRelevant,
  LONGEST_RECALLED,
  MOST_RECALLED,
} from './relevance.ts';

let at = 0;
const memory = (text: string, kind: MemoryKind = 'fact') => ({
  text,
  kind,
  updatedAt: ++at,
});
const choose = (message: string, ...memories: ReturnType<typeof memory>[]) =>
  chooseRelevant(memories, message).map(({ text }) => text);

describe('relevant memories', () => {
  it('have a topic in common with the message', () => {
    expect(
      choose(
        'How is the Aurora budget?',
        memory('Project Aurora ends in May', 'project'),
        memory('The cat is called Mimi'),
        memory('Budgets are planned by quarter'),
      ),
    ).toEqual(['Budgets are planned by quarter', 'Project Aurora ends in May']);
  });

  it('are found without accents and in other forms', () => {
    expect(
      choose('orcamentos da reuniao', memory('O orçamento é de 500 reais')),
    ).toHaveLength(1);
  });

  it('are not chosen for frequent words only', () => {
    expect(
      choose('What can you do for me with this?', memory('You have this one')),
    ).toEqual([]);
  });

  it('include a few of the preferences and instructions', () => {
    const general = [1, 2, 3, 4, 5].map((one) =>
      memory(`Style ${String(one)}`, one % 2 ? 'preference' : 'instruction'),
    );
    expect(choose('Hello', ...general)).toEqual([
      'Style 5',
      'Style 4',
      'Style 3',
    ]);
  });

  it('are all possible when the CEO asks what is remembered', () => {
    const facts = [memory('The cat is called Mimi')];
    expect(choose('What do you remember?', ...facts)).toHaveLength(1);
    expect(choose('O que você lembra?', ...facts)).toHaveLength(1);
    expect(choose('Good morning', ...facts)).toEqual([]);
  });

  it('stay within the limits, however many there are', () => {
    const many = Array.from({ length: 200 }, (_, index) =>
      memory(`Aurora ${String(index)} ${'x'.repeat(index % 2 ? 500 : 20)}`),
    );
    const chosen = choose('Aurora', ...many);
    expect(chosen.length).toBeLessThanOrEqual(MOST_RECALLED);
    expect(chosen.length).toBeGreaterThan(1);
    expect(chosen.join('').length).toBeLessThanOrEqual(LONGEST_RECALLED);
  });
});
