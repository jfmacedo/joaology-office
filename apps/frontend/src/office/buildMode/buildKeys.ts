// Kept free of Three.js so the page can load without the 3D code.

type KeyInput = Pick<
  KeyboardEvent,
  'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'
>;

export type BuildAction =
  | { kind: 'move'; right: number; forward: number }
  | { kind: 'hold-or-place' | 'rotate' | 'fine' };

/** In the 3D view. Shift + arrows, Q and E stay with the camera. */
export function buildActionFor(event: KeyInput): BuildAction | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  const move = (right: number, forward: number): BuildAction | undefined =>
    event.shiftKey ? undefined : { kind: 'move', right, forward };
  switch (event.key) {
    case 'ArrowLeft':
      return move(-1, 0);
    case 'ArrowRight':
      return move(1, 0);
    case 'ArrowUp':
      return move(0, 1);
    case 'ArrowDown':
      return move(0, -1);
    case 'Enter':
    case ' ':
      return { kind: 'hold-or-place' };
    case 'r':
    case 'R':
      return { kind: 'rotate' };
    case 'g':
    case 'G':
      return { kind: 'fine' };
    default:
      return undefined;
  }
}

/** Anywhere on the page, except while typing. */
export function historyActionFor(
  event: KeyInput,
): 'undo' | 'redo' | 'cancel' | undefined {
  if (event.key === 'Escape') return 'cancel';
  if (event.altKey || !(event.ctrlKey || event.metaKey)) return undefined;
  const key = event.key.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  // Usual outside macOS.
  return key === 'y' && event.ctrlKey ? 'redo' : undefined;
}

/**
 * A direction on the screen as one on the floor plan, by the quarter turn that
 * is closest to the camera's. Two keys never mean the same direction.
 */
export function onFloor(
  right: number,
  forward: number,
  view: { x: number; z: number },
): { x: number; z: number } {
  // Slightly off the middle, because the camera starts exactly between two.
  const turned = Math.atan2(view.x, -view.z) / (Math.PI / 2) + 1e-4;
  const quarter = ((Math.round(turned) % 4) + 4) % 4;
  const [ahead, aside] = (
    [
      [
        { x: 0, z: -1 },
        { x: 1, z: 0 },
      ],
      [
        { x: 1, z: 0 },
        { x: 0, z: 1 },
      ],
      [
        { x: 0, z: 1 },
        { x: -1, z: 0 },
      ],
      [
        { x: -1, z: 0 },
        { x: 0, z: -1 },
      ],
    ] as const
  )[quarter]!;
  return {
    x: forward * ahead.x + right * aside.x,
    z: forward * ahead.z + right * aside.z,
  };
}
