import { describe, expect, it } from 'vitest';
import { DISPLAY_SIZES } from './displays.ts';
import { QUALITY } from '../quality.ts';
import { MAX_SHEET, SHEET_MARGIN, arrangeSheet } from './signSheet.ts';

const SIZES = [
  { width: 300, height: 120 },
  { width: 900, height: 400 },
  { width: 500, height: 380 },
  { width: 128, height: 64 },
];

describe('arrangeSheet', () => {
  it('keeps every sign on the sheet and apart from the others', () => {
    const { areas, width, height } = arrangeSheet(SIZES);
    expect(areas).toHaveLength(SIZES.length);
    areas.forEach((area, index) => {
      expect(area).toMatchObject(SIZES[index]!);
      expect(area.x).toBeGreaterThanOrEqual(SHEET_MARGIN);
      expect(area.y).toBeGreaterThanOrEqual(SHEET_MARGIN);
      expect(area.x + area.width + SHEET_MARGIN).toBeLessThanOrEqual(width);
      expect(area.y + area.height + SHEET_MARGIN).toBeLessThanOrEqual(height);
      for (const other of areas.slice(index + 1)) {
        expect(
          area.x + area.width + SHEET_MARGIN <= other.x ||
            other.x + other.width + SHEET_MARGIN <= area.x ||
            area.y + area.height + SHEET_MARGIN <= other.y ||
            other.y + other.height + SHEET_MARGIN <= area.y,
        ).toBe(true);
      }
    });
  });

  it('fits all screens at the sharpest setting', () => {
    const scale = 256 * QUALITY.high.signScale;
    const sizes = [[5, 2.5] as const, ...Object.values(DISPLAY_SIZES)].map(
      ([width, height]) => ({
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      }),
    );
    const { width, height } = arrangeSheet(sizes);
    expect(Math.max(width, height)).toBeLessThanOrEqual(MAX_SHEET);
    const used = sizes.reduce((sum, size) => sum + size.width * size.height, 0);
    expect(used / (width * height)).toBeGreaterThan(0.75);
  });

  it('refuses signs that are too large', () => {
    expect(() => arrangeSheet([{ width: 5000, height: 10 }])).toThrow();
  });
});
