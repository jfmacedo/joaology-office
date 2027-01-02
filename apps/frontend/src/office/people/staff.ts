// Where the employees are and which movement they show, from the states that
// the backend reports. Kept free of Three.js and React, so it can be tested.

import type { AgentState, AgentStates } from '@office/shared';
import type { Point } from '../movement.ts';
import {
  BODY_RADIUS,
  canStandAt,
  OFFICE_SPACE,
  planRoute,
} from '../walkable.ts';
import type { StandingPlace } from '../workstations.ts';
import { isSeated, type AnimationState } from './animation/states.ts';
import { AVATARS, type Avatar } from './avatars.ts';

/** Metres per second. Half as fast as the CEO, for these short ways. */
const PACE = 1.5;
/** From beside the chair onto it, or the other way. */
const SEAT_PACE = 0.95;
/** Degrees per second. */
const TURN = 540;
/** Metres per second from leaning back to the keyboard. */
const LEAN = 0.5;
/** From this part of the way onto the chair, the body sits down. */
const SIT_FROM = 0.45;
/** Seconds at the desk after the connection is lost. It often comes back. */
const WAIT_FOR_NEWS = 5;
/**
 * Seconds to wait for the CEO to make room. Then someone changes places at
 * once, so nobody is stuck for as long as the CEO stands there.
 */
const PATIENCE = 3;
/** Longer pauses between frames do not count, in seconds. */
const LONGEST_STEP = 0.1;

/** How far from the chair to look for free floor beside it, in metres. */
const NEAREST = 0.5;
const FURTHEST = 1.2;

export interface StaffView {
  place: StandingPlace;
  animation: AnimationState;
  /** From 0 for standing to 1 for sitting. */
  seated: number;
  /** Put there without a movement. True for one update only. */
  jumped: boolean;
}

export interface StaffUpdate {
  seconds: number;
  /** Undefined while the backend can't be heard. */
  states: AgentStates | undefined;
  /** The labelled preview. Real work always comes first. */
  demo: AnimationState;
  /** People then change places without walking. */
  reducedMotion: boolean;
  ceo: Point;
}

const between = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
const headingOf = (from: Point, to: Point) =>
  (Math.atan2(to.x - from.x, to.z - from.z) * 180) / Math.PI;
/** The shortest way round, from -180 to 180. */
const turnBetween = (from: number, to: number) =>
  ((((to - from) % 360) + 540) % 360) - 180;
const towards = (from: number, to: number, step: number) =>
  Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;

/** From the standing place around the furniture, and then onto the chair. */
export interface Way {
  points: readonly Point[];
  /** Metres from the start to each point. */
  marks: readonly number[];
  /** Metres to the free floor beside the chair. */
  floor: number;
  /** Metres to the chair. */
  end: number;
}

/** Free floor beside the chair that is close to it and quick to reach. */
export function wayToSeat({ personId, place, seat }: Avatar): Way {
  const { sitting } = seat;
  const beside: { at: Point; length: number }[] = [];
  for (let distance = NEAREST; distance <= FURTHEST; distance += 0.05) {
    for (let turn = 0; turn < 360; turn += 15) {
      const angle = (turn * Math.PI) / 180;
      const at = {
        x: sitting.x + Math.sin(angle) * distance,
        z: sitting.z + Math.cos(angle) * distance,
      };
      if (canStandAt(at, personId)) {
        beside.push({ at, length: distance + between(place, at) });
      }
    }
  }
  beside.sort((one, other) => one.length - other.length);
  for (const { at } of beside) {
    const route = planRoute(place, at, personId);
    if (!route) continue;
    const start = { x: place.x, z: place.z };
    const points = [start, ...route, { x: sitting.x, z: sitting.z }];
    const marks = [0];
    for (let i = 1; i < points.length; i++) {
      marks.push(marks[i - 1]! + between(points[i - 1]!, points[i]!));
    }
    return { points, marks, floor: marks.at(-2)!, end: marks.at(-1)! };
  }
  throw new Error(`Nobody can reach the chair of ${personId}`);
}

function pointOn({ points, marks }: Way, along: number): Point {
  const next = marks.findIndex((mark, i) => i > 0 && mark >= along);
  if (next < 0) return points.at(-1)!;
  const a = points[next - 1]!;
  const b = points[next]!;
  const length = marks[next]! - marks[next - 1]!;
  const part = length === 0 ? 1 : (along - marks[next - 1]!) / length;
  return { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part };
}

interface Member {
  avatar: Avatar;
  way?: Way;
  /** Metres along the way. */
  along: number;
  /** Where the work is: at the desk, or the usual place. */
  atDesk: boolean;
  /** Metres towards the keyboard. */
  lean: number;
  heading: number;
  /** Seconds without room for the next step. */
  blocked: number;
  /** In the preview, not at work. */
  previewed: boolean;
  /** Whether the CEO's way is blocked by this person walking. */
  onFloor: boolean;
  view: StaffView;
}

/** Real work, or its end. Free people may show the preview. */
const isBusy = (state: AgentState | undefined) =>
  state !== undefined && state !== 'available';

/**
 * Moves the seven employees. A request brings them to their desk, and they
 * go back when they are free. The CEO is never in here.
 */
export class Staff {
  readonly #members = new Map<string, Member>();
  /** The backend has been heard before, so changes are seen as they happen. */
  #known = false;
  #silence = 0;
  #revision = 0;

  constructor(avatars: readonly Avatar[] = AVATARS) {
    for (const avatar of avatars) {
      if (avatar.controlledByOwner) continue;
      const { place } = avatar;
      this.#members.set(avatar.personId, {
        avatar,
        along: 0,
        atDesk: false,
        lean: 0,
        heading: place.heading,
        blocked: 0,
        previewed: false,
        onFloor: false,
        view: { place, animation: 'idle', seated: 0, jumped: false },
      });
    }
  }

  /** Changes whenever someone has moved. */
  get revision(): number {
    return this.#revision;
  }

  /** Undefined for the CEO. */
  viewOf(personId: string): StaffView | undefined {
    return this.#members.get(personId)?.view;
  }

  /** Returns whether another frame is needed. */
  update({ seconds, states, demo, reducedMotion, ceo }: StaffUpdate): boolean {
    const time = Math.min(seconds, LONGEST_STEP);
    // A page that opens shows people where they already are.
    const first = !this.#known && states !== undefined;
    this.#known ||= states !== undefined;
    this.#silence = states ? 0 : this.#silence + time;
    const waiting = this.#known && !states && this.#silence < WAIT_FOR_NEWS;
    let active = false;
    for (const member of this.#members.values()) {
      const id = member.avatar.personId;
      const state = states?.agents.find(({ agentId }) => agentId === id)?.state;
      const preview = demo !== 'idle' && !isBusy(state) && !waiting;
      const changed = preview || member.previewed;
      member.previewed = preview;
      if (preview) member.atDesk = isSeated(demo);
      else if (state === 'thinking' || state === 'working') {
        member.atDesk = true;
      } else if (state === 'available' || (!state && !waiting)) {
        member.atDesk = false;
      }
      // Otherwise the request is waiting or has ended: stay for now.
      if (waiting && member.atDesk) active = true;
      const typing = preview ? demo === 'typing' : state === 'working';
      const jump = first || reducedMotion || (changed && !isBusy(state));
      if (this.#move(member, typing, jump, time, ceo)) active = true;
      if (preview && !isSeated(demo)) member.view.animation = demo;
    }
    return active;
  }

  #wayOf(member: Member): Way {
    return (member.way ??= wayToSeat(member.avatar));
  }

  /** Whether the CEO leaves no room for the next step. */
  #blocked(at: Point, next: Point, ceo: Point): boolean {
    const distance = between(next, ceo);
    return distance < 2 * BODY_RADIUS && distance < between(at, ceo);
  }

  #move(
    member: Member,
    typing: boolean,
    placed: boolean,
    seconds: number,
    ceo: Point,
  ): boolean {
    const { avatar, atDesk, view } = member;
    const { place: standing, seat } = avatar;
    if (!atDesk && member.along === 0 && member.heading === standing.heading) {
      // Nearly always. The way isn't even needed before the first request.
      if (view.animation !== 'idle' || view.jumped || view.place !== standing) {
        member.view = {
          place: standing,
          animation: 'idle',
          seated: 0,
          jumped: false,
        };
      }
      return false;
    }
    const way = this.#wayOf(member);
    const target = atDesk ? way.end : 0;
    const furthestLean = between(seat.sitting, seat.typing);
    const before = member.along;
    let moved = false;
    const jump = placed || member.blocked >= PATIENCE;
    if (jump) {
      member.blocked = 0;
      member.along = target;
      member.lean = typing && atDesk ? furthestLean : 0;
    } else if (before !== target && member.lean === 0) {
      const onSeat = before > way.floor || (before === way.floor && atDesk);
      const pace = onSeat ? SEAT_PACE : PACE;
      const next = towards(before, target, pace * seconds);
      const at = pointOn(way, before);
      const leaving = before === way.end;
      const blocked =
        this.#blocked(at, pointOn(way, next), ceo) ||
        // Better to stay seated than to get stuck beside the chair.
        (leaving && this.#blocked(at, pointOn(way, way.floor), ceo));
      member.blocked = blocked ? member.blocked + seconds : 0;
      if (!blocked) {
        member.along = next;
        moved = next !== before;
      }
    }
    const { along } = member;
    const seated = along === way.end;
    if (!jump) {
      const lean = seated && atDesk && typing ? furthestLean : 0;
      member.lean = towards(member.lean, lean, LEAN * seconds);
    }
    const onto =
      along <= way.floor ? 0 : (along - way.floor) / (way.end - way.floor);

    let facing = member.heading;
    if (onto > 0) facing = seat.sitting.heading;
    else if (along === 0) facing = standing.heading;
    else if (moved) {
      const from = pointOn(way, before);
      const to = pointOn(way, along);
      if (between(from, to) > 1e-6) facing = headingOf(from, to);
    }
    const turn = turnBetween(member.heading, facing);
    const settled = jump || Math.abs(turn) <= TURN * seconds;
    member.heading = settled
      ? facing
      : member.heading + Math.sign(turn) * TURN * seconds;

    const point = pointOn(way, along);
    const forward = furthestLean === 0 ? 0 : member.lean / furthestLean;
    const place = {
      x: point.x + (seat.typing.x - seat.sitting.x) * forward,
      z: point.z + (seat.typing.z - seat.sitting.z) * forward,
      heading: member.heading,
    };
    member.view = {
      place,
      animation:
        onto >= SIT_FROM
          ? seated && typing
            ? 'typing'
            : 'sitting'
          : moved
            ? 'walking'
            : 'idle',
      seated: onto,
      jumped: jump && before !== along,
    };
    this.#keepRoom(member, along > 0 && along <= way.floor);
    this.#revision += 1;
    const leaning = typing && seated ? furthestLean : 0;
    return (
      along !== target ||
      member.heading !== facing ||
      member.lean !== (atDesk ? leaning : 0)
    );
  }

  /**
   * The usual place always stays reserved, so everyone can go back. On the
   * way, nobody can walk through this person either.
   */
  #keepRoom(member: Member, onFloor: boolean): void {
    const id = `${member.avatar.personId}/walking`;
    if (onFloor) OFFICE_SPACE.setPerson(id, member.view.place);
    else if (member.onFloor) OFFICE_SPACE.removePerson(id);
    member.onFloor = onFloor;
  }

  /** For when the 3D view closes. */
  dispose(): void {
    for (const member of this.#members.values()) this.#keepRoom(member, false);
  }
}
