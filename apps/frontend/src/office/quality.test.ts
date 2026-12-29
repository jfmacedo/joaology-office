import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUALITY,
  QUALITY,
  QUALITY_LEVELS,
  loadQuality,
  saveQuality,
} from './quality.ts';

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } as unknown as Storage;
}
const blocked = (): Storage => {
  throw new Error('blocked');
};

describe('graphics quality', () => {
  it('gets more demanding from Low to High', () => {
    const cost = QUALITY_LEVELS.map((level) => QUALITY[level]);
    for (const key of ['maxPixelRatio', 'shadowSize', 'signScale'] as const) {
      const values = cost.map((settings) => settings[key]);
      expect(values).toEqual([...new Set(values)].sort((a, b) => a - b));
    }
  });

  it('keeps the approved look on the default level', () => {
    expect(QUALITY[DEFAULT_QUALITY]).toMatchObject({
      maxPixelRatio: 1.5,
      shadowSize: 2048,
      detail: 'full',
      signScale: 1,
    });
  });

  it('remembers the chosen level', () => {
    const storage = memoryStorage();
    expect(loadQuality(() => storage)).toBe(DEFAULT_QUALITY);
    saveQuality('low', () => storage);
    expect(loadQuality(() => storage)).toBe('low');
  });

  it('ignores unknown saved values and blocked storage', () => {
    const storage = memoryStorage();
    storage.setItem('office.graphics-quality', 'ultra');
    expect(loadQuality(() => storage)).toBe(DEFAULT_QUALITY);
    expect(loadQuality(blocked)).toBe(DEFAULT_QUALITY);
    expect(() => {
      saveQuality('high', blocked);
    }).not.toThrow();
  });
});
