import { OFFICE_DEPTH, OFFICE_WIDTH } from './layout.ts';
import type { MovementInput } from './movementKeys.ts';
import type { StandingPlace } from './workstations.ts';

/** Metres per second: a brisk walk, crossing the office in 13 seconds. */
export const WALK_SPEED = 3;
/** Keeps the whole body on the floor and out of the outer walls, in metres. */
export const EDGE_MARGIN = 0.45;
/** A longer pause between two frames counts as this many seconds. */
const LONGEST_STEP = 0.25;
/** How quickly the CEO turns: 90% of any turn takes about 0.2 seconds. */
const TURN_RATE = 12;
/** Degrees from which a turn counts as finished. */
const TURN_DONE = 0.5;

export interface Walker extends StandingPlace {
  /** The heading being turned towards, in degrees. */
  facing: number;
}

/** The direction the camera looks in. Its height is ignored. */
interface ViewDirection {
  x: number;
  z: number;
}

const clamp = (value: number, size: number) =>
  Math.min(Math.max(value, EDGE_MARGIN), size - EDGE_MARGIN);

/** The shortest turn from one heading to another, from -180 to 180 degrees. */
function turnBetween(from: number, to: number): number {
  const turn = (to - from) % 360;
  if (turn > 180) return turn - 360;
  return turn < -180 ? turn + 360 : turn;
}

/** Whether another frame is needed to move or to finish a turn. */
export function isActive(walker: Walker, input: MovementInput): boolean {
  return (
    input.right !== 0 || input.forward !== 0 || walker.heading !== walker.facing
  );
}

/** Moves relative to the camera. The result does not depend on frame rate. */
export function walk(
  walker: Walker,
  input: MovementInput,
  view: ViewDirection,
  elapsed: number,
): Walker {
  const seconds = Math.min(elapsed, LONGEST_STEP);
  let { x, z, facing } = walker;
  const dx = view.x * input.forward - view.z * input.right;
  const dz = view.z * input.forward + view.x * input.right;
  // Dividing by the length makes diagonals as fast as straight lines.
  const length = Math.hypot(dx, dz);
  if (length > 0) {
    const distance = WALK_SPEED * seconds;
    x = clamp(x + (dx / length) * distance, OFFICE_WIDTH);
    z = clamp(z + (dz / length) * distance, OFFICE_DEPTH);
    facing = (Math.atan2(dx, dz) * 180) / Math.PI;
  }
  const left =
    turnBetween(walker.heading, facing) * Math.exp(-TURN_RATE * seconds);
  const heading = Math.abs(left) < TURN_DONE ? facing : facing - left;
  return { x, z, heading, facing };
}
