import { describe, expect, it } from 'vitest';
import { DEFAULT_QUALITY, QUALITY, QUALITY_LEVELS } from './quality.ts';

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
});
