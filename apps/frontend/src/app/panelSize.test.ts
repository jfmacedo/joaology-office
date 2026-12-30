import { describe, expect, it } from 'vitest';
import { draggedWidth, widthForKey } from './panelSize.ts';

const LIMITS = { min: 200, max: 400, start: 240 };

describe('panel width', () => {
  it('follows the edge that is dragged, on both sides', () => {
    expect(draggedWidth('left', 240, 30, LIMITS)).toBe(270);
    expect(draggedWidth('right', 240, 30, LIMITS)).toBe(210);
  });

  it('stays within its limits', () => {
    expect(draggedWidth('left', 240, -500, LIMITS)).toBe(200);
    expect(draggedWidth('left', 240, 500, LIMITS)).toBe(400);
  });

  it('moves the edge in the direction of the arrow key', () => {
    expect(widthForKey('left', 240, 'ArrowRight', LIMITS)).toBe(256);
    expect(widthForKey('right', 240, 'ArrowRight', LIMITS)).toBe(224);
    expect(widthForKey('left', 240, 'Home', LIMITS)).toBe(200);
    expect(widthForKey('left', 240, 'End', LIMITS)).toBe(400);
    expect(widthForKey('left', 240, 'a', LIMITS)).toBeUndefined();
  });
});
