import { describe, expect, it } from 'vitest';
import { actionForKey } from './cameraActions.ts';

const key = (name: string, modifiers = {}) =>
  actionForKey({
    key: name,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...modifiers,
  });

describe('actionForKey', () => {
  it.each([
    ['q', 'rotate-left'],
    ['E', 'rotate-right'],
    ['+', 'zoom-in'],
    ['=', 'zoom-in'],
    ['-', 'zoom-out'],
    ['Home', 'reset'],
  ])('maps %s to %s', (name, action) => {
    expect(key(name)).toBe(action);
  });

  it('pans only with Shift, leaving plain arrows and WASD free', () => {
    expect(key('ArrowLeft', { shiftKey: true })).toBe('pan-left');
    for (const name of ['ArrowLeft', 'ArrowUp', 'w', 'a', 's', 'd']) {
      expect(key(name)).toBeUndefined();
    }
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'])(
    'ignores browser shortcuts using %s',
    (modifier) => {
      expect(key('+', { [modifier]: true })).toBeUndefined();
    },
  );
});
