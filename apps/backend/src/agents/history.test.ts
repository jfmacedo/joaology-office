// Earlier profiles, and how they come back. Synthetic data only.
import {
  INITIAL_RESPONSIBILITIES_PT,
  INITIAL_TEAM,
  isVersionList,
  LONGEST_PERSONALITY,
  RESPONSIBILITY_LIMITS,
} from '@office/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Storage } from '../storage/database.ts';
import { openTestStorage } from '../testing.ts';
import { instructionsFor } from './instructions.ts';
import {
  createRoster,
  readProfileChange,
  readProfileRestore,
} from './roster.ts';

const WILL = 'agent-02';
const original = INITIAL_TEAM.employees.find(({ id }) => id === WILL)!;
const portuguese = INITIAL_RESPONSIBILITIES_PT[WILL]!;

let storage: Storage;
beforeEach(() => {
  storage = openTestStorage();
});

describe('a profile', () => {
  it('changes its words, and never who somebody is', () => {
    const roster = createRoster(storage);
    const before = roster.find(WILL)!;
    const grants = roster.grantsOf(WILL);
    const change = {
      personality: 'calm',
      responsibilities: ['Count synthetic coins'],
      responsibilitiesPt: ['Contar moedas sintéticas'],
      preferredLanguage: 'pt-BR',
    } as const;
    expect(roster.change(WILL, { version: 1, ...change })).toEqual({
      ...before,
      ...change,
      version: 2,
    });
    expect(createRoster(storage).find(WILL)).toEqual({
      ...before,
      ...change,
      version: 2,
    });
    expect(roster.grantsOf(WILL)).toEqual(grants);
    expect(JSON.stringify(instructionsFor(roster.find(WILL)!))).toContain(
      'Count synthetic coins',
    );
  });

  it('uses the other language if one is missing, but needs one', () => {
    const roster = createRoster(storage);
    const change = { version: 1, responsibilities: [] };
    expect(roster.change(WILL, change)).toMatchObject({ version: 2 });
    expect(JSON.stringify(instructionsFor(roster.find(WILL)!))).toContain(
      portuguese[0],
    );
    expect(roster.change(WILL, { version: 2, responsibilitiesPt: [] })).toBe(
      'invalid_request',
    );
    // The office still starts with it.
    expect(createRoster(storage).find(WILL)?.responsibilities).toEqual([]);
  });

  it('takes no password', () => {
    const roster = createRoster(storage);
    const secret = `password: ${'Syn7hetic'.repeat(3)}!`;
    for (const change of [
      { personality: secret },
      { responsibilities: [secret] },
      { responsibilitiesPt: [secret] },
    ]) {
      expect(roster.change(WILL, { version: 1, ...change })).toBe(
        'contains_secret',
      );
    }
    expect(roster.versionsOf(WILL)).toHaveLength(1);
  });

  it.each([
    { personality: 'x'.repeat(LONGEST_PERSONALITY + 1) },
    { personality: 'two\nlines' },
    { responsibilities: 'text' },
    { responsibilities: [''] },
    { responsibilities: ['two\nlines'] },
    { responsibilities: ['same', ' same '] },
    { responsibilities: ['x'.repeat(RESPONSIBILITY_LIMITS.line + 1)] },
    {
      responsibilitiesPt: Array.from({ length: 4 }, (_, index) =>
        String(index).repeat(RESPONSIBILITY_LIMITS.line),
      ),
    },
    {
      responsibilitiesPt: Array.from(
        { length: RESPONSIBILITY_LIMITS.lines + 1 },
        (_, index) => `Number ${String(index)}`,
      ),
    },
    { preferredLanguage: 'fr' },
    { displayName: 'William' },
    { role: 'CEO' },
    { departmentId: 'operations' },
    { avatarId: 'sophie' },
    { permissions: {} },
    {},
  ])('refuses %j', (change) => {
    expect(readProfileChange({ version: 1, ...change })).toBeUndefined();
  });
});

describe('earlier profiles', () => {
  const changed = () => {
    let now = 10;
    const roster = createRoster(storage, { now: () => now++ });
    roster.change(WILL, { version: 1, personality: 'second' });
    roster.change(WILL, {
      version: 2,
      responsibilities: ['Third'],
      preferredLanguage: 'en-GB',
    });
    return roster;
  };

  it('are all kept, the newest first', () => {
    const versions = changed().versionsOf(WILL)!;
    expect(isVersionList({ versions })).toBe(true);
    expect(versions.map(({ version }) => version)).toEqual([3, 2, 1]);
    expect(versions[2]).toMatchObject({
      responsibilities: original.responsibilities,
      preferredLanguage: 'auto',
    });
    expect(changed().versionsOf('agent-06')).toBeUndefined();
  });

  it('come back as a new version, which can be undone', () => {
    const roster = changed();
    const listener = vi.fn();
    roster.onProfileChange(listener);
    const first = roster.versionsOf(WILL)![2]!;
    const back = roster.restore(WILL, { version: 3, from: 1 });
    expect(back).toMatchObject({
      version: 4,
      personality: first.personality,
      responsibilities: first.responsibilities,
      responsibilitiesPt: portuguese,
      preferredLanguage: 'auto',
    });
    expect(roster.restore(WILL, { version: 4, from: 3 })).toMatchObject({
      version: 5,
      responsibilities: ['Third'],
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(
      createRoster(storage)
        .versionsOf(WILL)!
        .map(({ restoredFrom }) => restoredFrom),
    ).toEqual([3, 1, undefined, undefined, undefined]);
  });

  it('bring no permission back', () => {
    const roster = changed();
    roster.setPermissions(WILL, { version: 1, permissions: {} });
    roster.restore(WILL, { version: 3, from: 1 });
    expect(roster.grantsOf(WILL)).toEqual({});
  });

  it('do not come back from an outdated page, or from nowhere', () => {
    const roster = changed();
    expect(roster.restore(WILL, { version: 2, from: 1 })).toBe('outdated');
    for (const from of [0, 3, 4, -1]) {
      expect(roster.restore(WILL, { version: 3, from })).toBe('not_found');
    }
    expect(roster.restore('agent-06', { version: 1, from: 1 })).toBe(
      'not_found',
    );
    expect(roster.versionsOf(WILL)).toHaveLength(3);
  });

  it('are left out if they are damaged, and the others stay', () => {
    const roster = changed();
    storage.database.exec(
      `UPDATE agent_profiles SET personality = zeroblob(40)
       WHERE agent_id = '${WILL}' AND version = 1`,
    );
    expect(roster.versionsOf(WILL)!.map(({ version }) => version)).toEqual([
      3, 2,
    ]);
    expect(roster.restore(WILL, { version: 3, from: 1 })).toBe('not_available');
  });

  it.each([
    null,
    {},
    { version: 1 },
    { version: 1, from: 'x' },
    { version: 1, from: 1.5 },
    { version: 1, from: 1, all: true },
  ])('refuse an incomplete request: %j', (value) => {
    expect(readProfileRestore(value)).toBeUndefined();
  });
});
