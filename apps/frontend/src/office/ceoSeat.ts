// The CEO on a chair of the conference room. Kept free of Three.js and React,
// so it can be tested.

import { place, WALK_SPEED, type Point, type Walker } from './movement.ts';
import {
  besideSeat,
  planTrip,
  pointOn,
  seatedOn,
  type Trip,
} from './people/trips.ts';
import { OFFICE_SPACE, isRouteClear } from './walkable.ts';
import type { StandingPlace } from '@office/shared/office/workstations.ts';

/** Metres per second onto the chair or off it. */
const SEAT_PACE = 1.2;
/** Longer pauses between frames do not count, in seconds. */
const LONGEST_STEP = 0.1;
/** Seconds between two looks for another way, and until giving up. */
const LOOK_AGAIN = 0.5;
const GIVE_UP = 6;
/** Not a person of the space, so nobody is left out of it. */
const CEO = 'ceo/seat';

/** Moves the CEO to a chair and away from it. Only the owner decides that. */
export class CeoSeat {
  #trip:
    { way: Trip; along: number; to: StandingPlace | undefined } | undefined;
  #sits = false;
  #waited = 0;
  #revision = OFFICE_SPACE.revision;

  /** On the way to a chair, on it, or getting up. The owner's keys wait. */
  get active(): boolean {
    return this.#trip !== undefined;
  }

  get sits(): boolean {
    return this.#sits;
  }

  /** Returns whether there is a way to the chair now. */
  sit(ceo: Walker, seat: StandingPlace): boolean {
    return this.#go(ceo, seat, true);
  }

  /**
   * Gets up, and walks to a place if there is one. Returns whether the CEO can
   * get there.
   */
  leave(ceo: Walker, destination?: Point): boolean {
    if (!ceo.seated) {
      this.#trip = undefined;
      return destination === undefined;
    }
    // On the way up already.
    if (!destination && this.#trip && !this.#trip.to) return true;
    if (destination) {
      return this.#go(ceo, { ...destination, heading: ceo.heading }, false);
    }
    return besideSeat(ceo).some((at) =>
      this.#go(ceo, { ...at, heading: ceo.heading }, false),
    );
  }

  #go(ceo: Walker, to: StandingPlace, sits: boolean): boolean {
    const way = planTrip({ ...ceo, seated: ceo.seated ?? 0 }, to, sits, CEO);
    if (!way) return false;
    this.#trip = { way, along: 0, to: sits ? to : undefined };
    this.#sits = false;
    this.#waited = 0;
    this.#revision = OFFICE_SPACE.revision;
    return true;
  }

  /** What is still in front of the CEO on the floor. */
  #isClear(ceo: Walker): boolean {
    const { way, along } = this.#trip!;
    const { points, marks, rise, floor } = way;
    if (along < rise || along >= floor) return true;
    const ahead = points.filter(
      (_, i) => marks[i]! > along && marks[i]! <= floor,
    );
    return isRouteClear(ceo, ahead);
  }

  /** The next step. The CEO stands still if somebody is in the way. */
  update(ceo: Walker, elapsed: number): Walker {
    if (!this.#trip) return ceo;
    const seconds = Math.min(elapsed, LONGEST_STEP);
    if (this.#revision !== OFFICE_SPACE.revision || this.#waited > 0) {
      this.#revision = OFFICE_SPACE.revision;
      if (!this.#isClear(ceo)) {
        const before = this.#waited;
        this.#waited += seconds;
        const { to, way } = this.#trip;
        const looks =
          before === 0 ||
          Math.floor(before / LOOK_AGAIN) !==
            Math.floor(this.#waited / LOOK_AGAIN);
        const waited = this.#waited;
        const end = to ?? { ...way.points.at(-1)!, heading: way.heading };
        if (looks && this.#go(ceo, end, to !== undefined)) return ceo;
        if (waited >= GIVE_UP) this.#trip = undefined;
        return ceo;
      }
      this.#waited = 0;
    }
    const { way, along, to } = this.#trip;
    const onChair = along < way.rise || (to && along >= way.floor);
    const next = Math.min(
      along + (onChair ? SEAT_PACE : WALK_SPEED) * seconds,
      way.end,
    );
    this.#trip.along = next;
    const at = pointOn(way, next);
    const from = pointOn(way, along);
    const facing =
      along < way.rise
        ? way.start.heading
        : to && next > way.floor
          ? to.heading
          : Math.hypot(at.x - from.x, at.z - from.z) > 1e-6
            ? (Math.atan2(at.x - from.x, at.z - from.z) * 180) / Math.PI
            : ceo.facing;
    const moved = place(ceo, at, facing, seconds);
    if (next < way.end) return { ...moved, seated: seatedOn(way, next) };
    this.#trip = undefined;
    this.#sits = to !== undefined;
    return this.#sits ? { ...moved, seated: 1 } : moved;
  }
}
