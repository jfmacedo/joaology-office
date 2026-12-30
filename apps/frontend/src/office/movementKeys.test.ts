import { describe, expect, it } from 'vitest';
import { actionForKey } from './cameraActions.ts';
import {
  movementInput,
  pressKey,
  releaseKey,
  type HeldKeys,
} from './movementKeys.ts';

const event = (key: string, code: string, modifiers = {}) => ({
  key,
  code,
  repeat: false,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...modifiers,
});

const W = event('w', 'KeyW');
const D = event('d', 'KeyD');
const UP = event('ArrowUp', 'ArrowUp');
const STILL = { right: 0, forward: 0 };
const FORWARD = { right: 0, forward: 1 };

function hold(...events: ReturnType<typeof event>[]): HeldKeys {
  const held: HeldKeys = new Map();
  for (const pressed of events) pressKey(held, pressed);
  return held;
}

describe('movement keys', () => {
  it.each([
    ['w', 'KeyW', 0, 1],
    ['a', 'KeyA', -1, 0],
    ['s', 'KeyS', 0, -1],
    ['d', 'KeyD', 1, 0],
    ['ArrowUp', 'ArrowUp', 0, 1],
    ['ArrowLeft', 'ArrowLeft', -1, 0],
    ['ArrowDown', 'ArrowDown', 0, -1],
    ['ArrowRight', 'ArrowRight', 1, 0],
    ['W', 'KeyW', 0, 1], // With Caps Lock on.
  ])('%s moves the CEO', (key, code, right, forward) => {
    const held: HeldKeys = new Map();
    expect(pressKey(held, event(key, code))).toBe(true);
    expect(movementInput(held)).toEqual({ right, forward });
    releaseKey(held, { code });
    expect(movementInput(held)).toEqual(STILL);
  });

  it('combines keys, and opposite keys cancel out', () => {
    expect(movementInput(hold(W, D))).toEqual({ right: 1, forward: 1 });
    expect(movementInput(hold(W, UP))).toEqual(FORWARD);
    expect(movementInput(hold(W, event('s', 'KeyS')))).toEqual(STILL);
  });

  it('releases a key even if its letter changed while it was held', () => {
    const held = hold(W);
    releaseKey(held, event('W', 'KeyW', { shiftKey: true }));
    expect(movementInput(held)).toEqual(STILL);
  });

  it('does not start from a key held since before the view was in use', () => {
    const held: HeldKeys = new Map();
    // Still a movement key, so the page does not scroll.
    expect(pressKey(held, { ...UP, repeat: true })).toBe(true);
    expect(movementInput(held)).toEqual(STILL);
  });

  it('leaves Shift + arrows to the camera, even when already moving', () => {
    const held = hold(UP, W);
    const shifted = { ...UP, shiftKey: true };
    expect(pressKey(held, shifted)).toBe(false);
    expect(actionForKey(shifted)).toBe('pan-up');
    expect([...held.keys()]).toEqual(['KeyW']);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'])(
    'stops, and leaves the key to the browser, with %s',
    (modifier) => {
      const held = hold(W);
      expect(pressKey(held, { ...D, [modifier]: true })).toBe(false);
      expect(movementInput(held)).toEqual(STILL);
    },
  );

  it('never uses one key for both the CEO and the camera', () => {
    const keys = ['w', 'a', 's', 'd', 'q', 'e', '+', '=', '-', '_', 'Home'];
    const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    for (const key of [...keys, ...arrows, 'Tab', 'Enter', ' ']) {
      for (const shiftKey of [false, true]) {
        const pressed = event(key, key, { shiftKey });
        const moves = pressKey(new Map(), pressed);
        expect(moves && actionForKey(pressed) !== undefined).toBe(false);
      }
    }
  });
});
