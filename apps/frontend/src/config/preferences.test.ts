import { INITIAL_TEAM } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { cleanBrand, DEFAULT_BRAND, type Brand } from './brand.ts';
import { createPreferences, SETTINGS } from './preferences.ts';

function memoryStorage(saved: Record<string, string> = {}) {
  const values = new Map(Object.entries(saved));
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } as unknown as Storage;
  return { values, open: () => createPreferences(() => storage) };
}

const PIXEL = 'data:image/png;base64,iVBORw0KGgo=';
const BRAND: Brand = {
  name: 'Casa Azul',
  company: 'Azul Ltda.',
  slogan: 'Feito com calma',
  palette: 'blue',
  logo: PIXEL,
};

describe('preferences', () => {
  it('remember every kind of choice', () => {
    const { open } = memoryStorage();
    const before = open();
    before.set('language', 'pt-BR');
    before.set('theme', 'light');
    before.set('quality', 'low');
    before.set('motion', 'reduced');
    before.set('profileOpen', false);
    before.set('directorySize', 300);
    before.set('muted', true);
    before.set('volume', 0);
    before.set('brand', BRAND);
    const after = open();
    for (const name of [...SETTINGS, 'brand'] as const) {
      expect(after.get(name), name).toEqual(before.get(name));
    }
    expect(after.get('profileOpen')).toBe(false);
    expect(after.get('volume')).toBe(0);
  });

  it('keep what earlier versions saved', () => {
    const { open } = memoryStorage({
      'office.language': 'pt-BR',
      'office.graphics-quality': 'high',
    });
    expect(open().get('language')).toBe('pt-BR');
    expect(open().get('quality')).toBe('high');
  });

  it.each([
    ['office.theme', 'purple', 'theme', 'dark'],
    ['office.language', '__proto__', 'language', 'en-GB'],
    ['office.names', 'yes', 'names', false],
    ['office.profile', '', 'profileOpen', null],
    ['office.directory-size', '99999', 'directorySize', 240],
    ['office.directory-size', '-5', 'directorySize', 240],
    ['office.directory-size', '9999', 'directorySize', 380],
    ['office.volume', '400', 'volume', 100],
    ['office.brand', '{broken', 'brand', DEFAULT_BRAND],
    ['office.brand', 'null', 'brand', DEFAULT_BRAND],
  ] as const)('read a damaged %s (%s) safely', (key, saved, name, expected) => {
    const preferences = memoryStorage({
      [key]: saved,
      'office.muted': 'true',
    }).open();
    expect(preferences.get(name)).toEqual(expected);
    // One damaged value never affects the others.
    expect(preferences.get('muted')).toBe(true);
  });

  it('still work when storage is blocked or full', () => {
    const preferences = createPreferences(() => {
      throw new Error('blocked');
    });
    expect(preferences.get('theme')).toBe('dark');
    expect(preferences.set('theme', 'light')).toBe(false);
    expect(preferences.get('theme')).toBe('light');
    preferences.restore(SETTINGS);
    expect(preferences.get('theme')).toBe('dark');
  });

  it('restore all settings, but leave the brand and other data alone', () => {
    const { values, open } = memoryStorage({ 'something-else': 'kept' });
    const preferences = open();
    let calls = 0;
    preferences.subscribe(() => calls++);
    preferences.set('theme', 'light');
    preferences.set('activityOpen', true);
    preferences.set('brand', BRAND);
    preferences.restore(SETTINGS);
    expect(calls).toBe(4);
    expect(preferences.get('theme')).toBe('dark');
    expect(preferences.get('activityOpen')).toBeNull();
    expect([...values.keys()].toSorted()).toEqual([
      'office.brand',
      'something-else',
    ]);
    preferences.restore(['brand']);
    expect(preferences.get('brand')).toEqual(DEFAULT_BRAND);
    expect([...values.keys()]).toEqual(['something-else']);
  });
});

describe('brand', () => {
  it('accepts a complete brand unchanged', () => {
    expect(cleanBrand(BRAND)).toEqual(BRAND);
  });

  it('repairs missing, empty, long and wrong parts', () => {
    expect(cleanBrand({ name: '  ', company: 5, palette: 'neon' })).toEqual(
      DEFAULT_BRAND,
    );
    expect(cleanBrand({ name: ` A\n\u0000B ${'x'.repeat(99)}` }).name).toBe(
      `A B ${'x'.repeat(26)}`,
    );
  });

  it.each([
    'https://example.com/logo.png',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'data:text/html;base64,PGI+',
    `${PIXEL}" onerror="x`,
    `data:image/png;base64,${'A'.repeat(200_001)}`,
  ])('refuses the logo %.40s', (logo) => {
    expect(cleanBrand({ ...BRAND, logo }).logo).toBeNull();
  });

  it('never changes the IDs of the team', () => {
    const before = structuredClone(INITIAL_TEAM);
    const { open } = memoryStorage();
    open().set('brand', BRAND);
    open().restore(['brand']);
    expect(INITIAL_TEAM).toEqual(before);
  });
});

describe('the copy of the settings in the office', () => {
  it('holds only what was chosen, and can be taken over elsewhere', () => {
    const here = memoryStorage({ other: 'stays out' });
    const before = here.open();
    expect(before.saved()).toEqual({});
    before.set('language', 'pt-BR');
    before.set('brand', BRAND);
    const elsewhere = memoryStorage({ 'office.theme': 'light' });
    const after = elsewhere.open();
    after.takeOver(before.saved());
    expect(after.get('language')).toBe('pt-BR');
    expect(after.get('brand')).toEqual(BRAND);
    // What the copy doesn't have is no longer chosen.
    expect(after.get('theme')).toBe('dark');
    expect(after.saved()).toEqual(before.saved());
    expect(elsewhere.open().get('language')).toBe('pt-BR');
  });

  it('is checked like everything saved', () => {
    const { open } = memoryStorage();
    const preferences = open();
    preferences.takeOver({
      'office.theme': 'neon',
      'office.brand': '{"logo":"https://example.com/x.png"}',
      'office.unknown': 'x',
      'office.volume': '9999',
    });
    expect(preferences.get('theme')).toBe('dark');
    expect(preferences.get('brand')).toEqual(DEFAULT_BRAND);
    expect(preferences.get('volume')).toBe(100);
    expect(Object.keys(preferences.saved())).not.toContain('office.unknown');
  });
});
