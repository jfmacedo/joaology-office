// Kept free of Three.js so the page can load without the 3D code.

export type CameraAction =
  | 'pan-left'
  | 'pan-right'
  | 'pan-up'
  | 'pan-down'
  | 'rotate-left'
  | 'rotate-right'
  | 'zoom-in'
  | 'zoom-out'
  | 'reset';

type KeyInput = Pick<
  KeyboardEvent,
  'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'
>;

/** Plain arrow keys and WASD are left free for moving the CEO avatar. */
export function actionForKey(event: KeyInput): CameraAction | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  switch (event.key) {
    case 'ArrowLeft':
      return event.shiftKey ? 'pan-left' : undefined;
    case 'ArrowRight':
      return event.shiftKey ? 'pan-right' : undefined;
    case 'ArrowUp':
      return event.shiftKey ? 'pan-up' : undefined;
    case 'ArrowDown':
      return event.shiftKey ? 'pan-down' : undefined;
    case 'q':
    case 'Q':
      return 'rotate-left';
    case 'e':
    case 'E':
      return 'rotate-right';
    case '+':
    case '=':
      return 'zoom-in';
    case '-':
    case '_':
      return 'zoom-out';
    case 'Home':
      return 'reset';
    default:
      return undefined;
  }
}
