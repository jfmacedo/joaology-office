import { describe, expect, it } from 'vitest';
import { draggedSize, sizeForKey } from './panelSize.ts';

const LIMITS = { min: 200, max: 400, start: 240 };

describe('panel size', () => {
  it('follows the edge that is dragged, on both sides', () => {
    expect(draggedSize('left', 240, 30, LIMITS)).toBe(270);
    expect(draggedSize('right', 240, 30, LIMITS)).toBe(210);
  });

  it('stays within its limits', () => {
    expect(draggedSize('left', 240, -500, LIMITS)).toBe(200);
    expect(draggedSize('left', 240, 500, LIMITS)).toBe(400);
  });

  it('moves the edge in the direction of the arrow key', () => {
    expect(sizeForKey('left', 240, 'ArrowRight', LIMITS)).toBe(256);
    expect(sizeForKey('right', 240, 'ArrowRight', LIMITS)).toBe(224);
    expect(sizeForKey('left', 240, 'Home', LIMITS)).toBe(200);
    expect(sizeForKey('left', 240, 'End', LIMITS)).toBe(400);
    expect(sizeForKey('left', 240, 'a', LIMITS)).toBeUndefined();
  });

  it('makes a panel at the bottom taller when its edge moves up', () => {
    expect(draggedSize('bottom', 240, -30, LIMITS)).toBe(270);
    expect(sizeForKey('bottom', 240, 'ArrowUp', LIMITS)).toBe(256);
    expect(sizeForKey('bottom', 240, 'ArrowDown', LIMITS)).toBe(224);
    expect(sizeForKey('bottom', 240, 'ArrowLeft', LIMITS)).toBeUndefined();
    expect(sizeForKey('left', 240, 'ArrowUp', LIMITS)).toBeUndefined();
  });
});
