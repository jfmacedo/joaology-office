// Longer ways through the office, from a chair or the floor to a chair or the
// floor. Kept free of Three.js and React, so it can be tested.

import type { Point } from '../movement.ts';
import { canStandAt, planRoute } from '../walkable.ts';
import type { StandingPlace } from '@office/shared/office/workstations.ts';

/** How far from a chair to look for free floor beside it, in metres. */
const NEAREST = 0.5;
const FURTHEST = 1.2;
/** So many places beside a chair are tried, the closest first. */
const MOST_TRIED = 5;

export const between = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

export interface Path {
  points: readonly Point[];
  /** Metres from the start to each point. */
  marks: readonly number[];
}

export function pathOf(points: readonly Point[]): Path {
  const marks = [0];
  for (let i = 1; i < points.length; i++) {
    marks.push(marks[i - 1]! + between(points[i - 1]!, points[i]!));
  }
  return { points, marks };
}

export function pointOn({ points, marks }: Path, along: number): Point {
  const next = marks.findIndex((mark, i) => i > 0 && mark >= along);
  if (next < 0) return points.at(-1)!;
  const a = points[next - 1]!;
  const b = points[next]!;
  const length = marks[next]! - marks[next - 1]!;
  const part = length === 0 ? 1 : (along - marks[next - 1]!) / length;
  return { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part };
}

/** Free floor around a chair, the closest first. */
export function besideSeat({ x, z }: Point, personId?: string): Point[] {
  const free: Point[] = [];
  for (let distance = NEAREST; distance <= FURTHEST; distance += 0.05) {
    for (let turn = 0; turn < 360; turn += 15) {
      const angle = (turn * Math.PI) / 180;
      const at = {
        x: x + Math.sin(angle) * distance,
        z: z + Math.cos(angle) * distance,
      };
      if (canStandAt(at, personId)) free.push(at);
      if (free.length === MOST_TRIED) return free;
    }
  }
  return free;
}

/** Where somebody is now. `seated` goes from 0 for standing to 1. */
export interface Start extends StandingPlace {
  seated: number;
}

export interface Trip extends Path {
  start: Start;
  /** Metres until the floor beside the chair is reached. 0 from the floor. */
  rise: number;
  /** Metres to where sitting down begins. The same as `end` without a chair. */
  floor: number;
  end: number;
  /** In which direction the person looks at the end. */
  heading: number;
}

/** Undefined if there is no way now. */
export function planTrip(
  start: Start,
  to: StandingPlace,
  sits: boolean,
  personId: string,
): Trip | undefined {
  const here = { x: start.x, z: start.z };
  const there = { x: to.x, z: to.z };
  const isSeated = start.seated > 0;
  const departures = isSeated ? besideSeat(here, personId) : [here];
  const arrivals = sits ? besideSeat(there, personId) : [there];
  for (const from of departures) {
    for (const until of arrivals) {
      const route = planRoute(from, until, personId);
      if (!route) continue;
      const path = pathOf([
        ...(isSeated ? [here] : []),
        from,
        ...route,
        ...(sits ? [there] : []),
      ]);
      const { marks } = path;
      const end = marks.at(-1)!;
      return {
        ...path,
        start,
        rise: isSeated ? marks[1]! : 0,
        floor: sits ? marks.at(-2)! : end,
        end,
        heading: to.heading,
      };
    }
  }
  return undefined;
}

/** From 0 for standing to 1 for sitting, on the way. */
export function seatedOn({ start, rise, floor, end }: Trip, along: number) {
  if (along < rise) return start.seated * (1 - along / rise);
  return along > floor ? (along - floor) / (end - floor) : 0;
}
