// Kept free of Three.js so the page can load without the 3D code.

/** What the pressed keys ask for, as seen on the screen. Each is -1, 0 or 1. */
export interface MovementInput {
  right: number;
  /** Up the screen, away from the camera. */
  forward: number;
}

export const NO_MOVEMENT: MovementInput = { right: 0, forward: 0 };

/** The movement keys being held, by their physical position. */
export type HeldKeys = Map<string, MovementInput>;

type KeyInput = Pick<
  KeyboardEvent,
  'key' | 'code' | 'repeat' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'
>;

const DIRECTIONS = new Map<string, MovementInput>([
  ['w', { right: 0, forward: 1 }],
  ['s', { right: 0, forward: -1 }],
  ['a', { right: -1, forward: 0 }],
  ['d', { right: 1, forward: 0 }],
  ['arrowup', { right: 0, forward: 1 }],
  ['arrowdown', { right: 0, forward: -1 }],
  ['arrowleft', { right: -1, forward: 0 }],
  ['arrowright', { right: 1, forward: 0 }],
]);

/**
 * Notes a pressed key and says whether it is a movement key. Shift + arrows
 * belong to the camera, and other combinations to the browser.
 */
export function pressKey(held: HeldKeys, event: KeyInput): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    // macOS does not report keys released while Command is down.
    held.clear();
    return false;
  }
  if (event.shiftKey) {
    // An arrow held since before Shift now moves the camera instead.
    for (const code of held.keys()) {
      if (code.startsWith('Arrow')) held.delete(code);
    }
    if (event.key.startsWith('Arrow')) return false;
  }
  const direction = DIRECTIONS.get(event.key.toLowerCase());
  if (!direction) return false;
  // A key held since before the view was in use has to be pressed again.
  if (!event.repeat) held.set(event.code, direction);
  return true;
}

export function releaseKey(
  held: HeldKeys,
  { code }: Pick<KeyInput, 'code'>,
): void {
  held.delete(code);
}

/** All held keys together. Opposite directions cancel each other out. */
export function movementInput(held: HeldKeys): MovementInput {
  let right = 0;
  let forward = 0;
  for (const direction of held.values()) {
    right += direction.right;
    forward += direction.forward;
  }
  // W and the up arrow together are no faster than one of them.
  return { right: Math.sign(right), forward: Math.sign(forward) };
}
