import { describe, expect, it } from 'vitest';
import { actionForKey } from '../cameraActions.ts';
import { buildActionFor, historyActionFor, onFloor } from './buildKeys.ts';

const press = (key: string, held: Partial<KeyboardEvent> = {}) => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...held,
});

describe('keys in the 3D view', () => {
  it('never mean two things at once', () => {
    for (const key of [
      ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '],
      ...['r', 'R', 'g', 'G', 'q', 'e', '+', '-', 'Home', 'Escape', 'w'],
    ]) {
      for (const shiftKey of [false, true]) {
        const event = press(key, { shiftKey });
        const meanings = [
          buildActionFor(event),
          actionForKey(event),
          historyActionFor(event),
        ].filter(Boolean);
        expect(meanings.length, `${key} ${shiftKey}`).toBeLessThan(2);
      }
    }
  });

  it('leave combinations to the browser', () => {
    for (const held of ['ctrlKey', 'metaKey', 'altKey'] as const) {
      expect(buildActionFor(press('r', { [held]: true }))).toBeUndefined();
    }
  });
});

describe('undo and redo', () => {
  it.each([
    ['z', { metaKey: true }, 'undo'],
    ['z', { ctrlKey: true }, 'undo'],
    ['Z', { metaKey: true, shiftKey: true }, 'redo'],
    ['y', { ctrlKey: true }, 'redo'],
    ['y', { metaKey: true }, undefined],
    ['z', {}, undefined],
    ['Escape', {}, 'cancel'],
  ])('%s with %j means %s', (key, held, action) => {
    expect(historyActionFor(press(key, held))).toBe(action);
  });
});

describe('directions on the floor', () => {
  it('follow the camera to the nearest quarter turn', () => {
    expect(onFloor(0, 1, { x: 0.1, z: -1 })).toEqual({ x: 0, z: -1 });
    expect(onFloor(1, 0, { x: 0.1, z: -1 })).toEqual({ x: 1, z: 0 });
    expect(onFloor(0, 1, { x: 1, z: 0.1 })).toEqual({ x: 1, z: 0 });
    expect(onFloor(1, 0, { x: 1, z: 0.1 })).toEqual({ x: 0, z: 1 });
  });

  it('stay within 46 degrees of what is seen, from every side', () => {
    for (let degrees = 0; degrees < 360; degrees += 5) {
      const angle = (degrees * Math.PI) / 180;
      const view = { x: Math.sin(angle), z: -Math.cos(angle) };
      const ahead = onFloor(0, 1, view);
      const aside = onFloor(1, 0, view);
      const cosine = Math.cos((46 * Math.PI) / 180);
      expect(ahead.x * view.x + ahead.z * view.z).toBeGreaterThan(cosine);
      expect(aside.x * -view.z + aside.z * view.x).toBeGreaterThan(cosine);
      expect(ahead.x * aside.x + ahead.z * aside.z).toBeCloseTo(0);
    }
  });
});
