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
/** Who gets less far than this share of a step looks where they want to go. */
const SLIDING = 0.25;

/** A position on the floor, in office coordinates. */
export type Point = Pick<StandingPlace, 'x' | 'z'>;

export interface Walker extends StandingPlace {
  /** The heading being turned towards, in degrees. */
  facing: number;
  /** From 0 for standing to 1 for sitting. Missing while standing. */
  seated?: number;
}

/** The direction the camera looks in. Its height is ignored. */
interface ViewDirection {
  x: number;
  z: number;
}

const clamp = (value: number, size: number) =>
  Math.min(Math.max(value, EDGE_MARGIN), size - EDGE_MARGIN);

/** Where a step ends, given what is in the way. */
export type Mover = (from: Point, dx: number, dz: number) => Point;

/** An empty floor, where only the edges stop anyone. */
const emptyFloor: Mover = ({ x, z }, dx, dz) => ({
  x: clamp(x + dx, OFFICE_WIDTH),
  z: clamp(z + dz, OFFICE_DEPTH),
});

/** The shortest turn from one heading to another, from -180 to 180 degrees. */
function turnBetween(from: number, to: number): number {
  const turn = (to - from) % 360;
  if (turn > 180) return turn - 360;
  return turn < -180 ? turn + 360 : turn;
}

/** Puts the walker somewhere, turning a little further towards a heading. */
export function place(
  walker: Walker,
  { x, z }: Point,
  facing: number,
  seconds: number,
): Walker {
  const left =
    turnBetween(walker.heading, facing) * Math.exp(-TURN_RATE * seconds);
  const heading = Math.abs(left) < TURN_DONE ? facing : facing - left;
  return { x, z, heading, facing };
}

const headingOf = (dx: number, dz: number) =>
  (Math.atan2(dx, dz) * 180) / Math.PI;

/** Whether keys ask for movement. */
export function isMoving({ right, forward }: MovementInput): boolean {
  return right !== 0 || forward !== 0;
}

/** Whether another frame is needed to move or to finish a turn. */
export function isActive(
  walker: Walker,
  input: MovementInput,
  route: readonly Point[] = [],
): boolean {
  return (
    isMoving(input) || route.length > 0 || walker.heading !== walker.facing
  );
}

/**
 * Moves relative to the camera. The result does not depend on frame rate.
 * Whoever slides along an obstacle looks where they are really going.
 */
export function walk(
  walker: Walker,
  input: MovementInput,
  view: ViewDirection,
  elapsed: number,
  move: Mover = emptyFloor,
): Walker {
  const seconds = Math.min(elapsed, LONGEST_STEP);
  const dx = view.x * input.forward - view.z * input.right;
  const dz = view.z * input.forward + view.x * input.right;
  // Dividing by the length makes diagonals as fast as straight lines.
  const length = Math.hypot(dx, dz);
  if (length === 0) return place(walker, walker, walker.facing, seconds);
  const distance = WALK_SPEED * seconds;
  const next = move(walker, (dx / length) * distance, (dz / length) * distance);
  const movedX = next.x - walker.x;
  const movedZ = next.z - walker.z;
  const facing =
    Math.hypot(movedX, movedZ) > distance * SLIDING
      ? headingOf(movedX, movedZ)
      : headingOf(dx, dz);
  return place(walker, next, facing, seconds);
}

/**
 * Moves along a route, at the same speed as with keys, and returns what is left
 * of it. Ends exactly on the last point, however long the frame took.
 */
export function followRoute(
  walker: Walker,
  route: readonly Point[],
  elapsed: number,
): { walker: Walker; route: readonly Point[] } {
  const seconds = Math.min(elapsed, LONGEST_STEP);
  let { x, z, facing } = walker;
  let distance = WALK_SPEED * seconds;
  let passed = 0;
  for (const point of route) {
    const dx = point.x - x;
    const dz = point.z - z;
    const length = Math.hypot(dx, dz);
    if (length > 0) facing = headingOf(dx, dz);
    if (length > distance) {
      x += (dx / length) * distance;
      z += (dz / length) * distance;
      break;
    }
    ({ x, z } = point);
    distance -= length;
    passed += 1;
  }
  return {
    walker: place(walker, { x, z }, facing, seconds),
    route: route.slice(passed),
  };
}
