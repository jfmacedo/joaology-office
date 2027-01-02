// Where the employees are and which movement they show, from the states that
// the backend reports. Kept free of Three.js and React, so it can be tested.

import { BODY_RADIUS } from '@office/shared/office/floor.ts';
import type { AgentState, AgentStates, MeetingRole } from '@office/shared';
import { MEETING_SEATS } from '@office/shared/office/meetingSeats.ts';
import type { Point } from '../movement.ts';
import { canStandAt, OFFICE_SPACE, planRoute } from '../walkable.ts';
import type { StandingPlace } from '@office/shared/office/workstations.ts';
import { isSeated, type AnimationState } from './animation/states.ts';
import { AVATARS, type Avatar } from './avatars.ts';
import {
  between,
  pathOf,
  planTrip,
  pointOn,
  seatedOn,
  type Trip,
} from './trips.ts';

/** Metres per second. Half as fast as the CEO, for these short ways. */
const PACE = 1.5;
/** From beside the chair onto it, or the other way. */
const SEAT_PACE = 0.95;
/** Degrees per second. */
const TURN = 540;
/** Metres per second from leaning back to the keyboard. */
const LEAN = 0.5;
/** From this part of the way onto the chair, the body sits down. */
export const SIT_FROM = 0.45;
/** Seconds at the desk after the connection is lost. It often comes back. */
const WAIT_FOR_NEWS = 5;
/** The same in the conference room, which is a long way to go twice. */
const WAIT_IN_MEETING = 60;
/**
 * Seconds to wait for the CEO to make room. Then someone changes places at
 * once, so nobody is stuck for as long as the CEO stands there.
 */
const PATIENCE = 3;
/**
 * On the way to a meeting there is mostly room to walk around somebody. Whoever
 * gives way does so soon, the others and before the CEO only after `PATIENCE`.
 */
const GIVES_WAY_AFTER = 0.5;
/** Metres between two people at which the one who gives way already stops. */
const GIVES_WAY_AT = 1;
/**
 * Seconds without a step, or for the whole way. Only then is somebody put where
 * they belong, so that nobody is ever stuck.
 */
const GIVE_UP = 15;
const LONGEST_TRIP = 180;
/** The CEO as an obstacle, only while a way around is looked for. */
const CEO = 'ceo/now';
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
    const { marks } = pathOf(points);
    return { points, marks, floor: marks.at(-2)!, end: marks.at(-1)! };
  }
  throw new Error(`Nobody can reach the chair of ${personId}`);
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
  /** The chair in the conference room, or undefined for the own places. */
  seat: number | undefined;
  /** The chair that has been reached. */
  sitsAt: number | undefined;
  /** On the way to or from the conference room. */
  trip:
    | {
        to: number | undefined;
        way: Trip;
        along: number;
        seconds: number;
      }
    | undefined;
  /** Seconds without a step on that way, and until the next other way. */
  stuck: number;
  retry: number;
  /** The last obstacle was a colleague who goes first. */
  givesWay: boolean;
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
  /** Whether a way was looked for in this picture. */
  #hasPlanned = false;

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
        seat: undefined,
        sitsAt: undefined,
        trip: undefined,
        stuck: 0,
        retry: 0,
        givesWay: false,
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
    const waitingInMeeting =
      this.#known && !states && this.#silence < WAIT_IN_MEETING;
    this.#hasPlanned = false;
    let active = false;
    for (const member of this.#members.values()) {
      const id = member.avatar.personId;
      const status = states?.agents.find(({ agentId }) => agentId === id);
      const state = status?.state;
      if (!waitingInMeeting) {
        const position = status?.meeting?.position;
        member.seat =
          position !== undefined && MEETING_SEATS[position]
            ? position
            : undefined;
      }
      const away =
        member.seat !== undefined ||
        member.sitsAt !== undefined ||
        member.trip !== undefined;
      const preview = demo !== 'idle' && !isBusy(state) && !waiting && !away;
      const changed = preview || member.previewed;
      member.previewed = preview;
      const role = status?.meeting?.role;
      if (preview) member.atDesk = isSeated(demo);
      // Speaking in a meeting is no work that waits at the desk afterwards.
      else if (role && role !== 'busy') member.atDesk = false;
      else if (state === 'thinking' || state === 'working') {
        member.atDesk = true;
      } else if (state === 'available' || (!state && !waiting)) {
        member.atDesk = false;
      }
      // Otherwise the request is waiting or has ended: stay for now.
      if (waiting && member.atDesk) active = true;
      const typing = preview ? demo === 'typing' : state === 'working';
      const jump = first || reducedMotion || (changed && !isBusy(state));
      if (away) {
        const placed = first || reducedMotion;
        if (waitingInMeeting) active = true;
        if (this.#travel(member, role, placed, time, ceo)) active = true;
        continue;
      }
      if (this.#move(member, typing, jump, time, ceo)) active = true;
      if (preview && !isSeated(demo)) member.view.animation = demo;
    }
    return active;
  }

  #wayOf(member: Member): Way {
    return (member.way ??= wayToSeat(member.avatar));
  }

  /** Whether the CEO or a colleague leaves no room for the next step. */
  #blocked(member: Member, at: Point, next: Point, ceo: Point): boolean {
    const isInTheWay = (other: Point, needed: number) => {
      const distance = between(next, other);
      return distance < needed && distance < between(at, other);
    };
    if (isInTheWay(ceo, 2 * BODY_RADIUS)) return true;
    let first = true;
    for (const other of this.#members.values()) {
      if (other === member) {
        // Whoever comes later in the team gives way to those before.
        first = false;
        continue;
      }
      if (!other.onFloor) continue;
      const givesWay = first && member.trip && other.trip;
      if (
        isInTheWay(other.view.place, givesWay ? GIVES_WAY_AT : 2 * BODY_RADIUS)
      ) {
        member.givesWay = Boolean(givesWay);
        return true;
      }
    }
    return false;
  }

  /**
   * One way at most for each picture, because finding one takes a while. Walking
   * colleagues move on, so they only count when somebody has to walk around them.
   */
  #plan(member: Member, around?: Point): Trip | undefined {
    if (this.#hasPlanned) return undefined;
    this.#hasPlanned = true;
    const { avatar, view, seat } = member;
    const walking = [...this.#members.values()].filter(
      (one) => one.onFloor && (one === member || !around),
    );
    for (const { avatar: one } of walking) {
      OFFICE_SPACE.removePerson(`${one.personId}/walking`);
    }
    if (around) OFFICE_SPACE.setPerson(CEO, around);
    const way = planTrip(
      { ...view.place, seated: view.seated },
      seat === undefined ? avatar.place : MEETING_SEATS[seat]!,
      seat !== undefined,
      avatar.personId,
    );
    if (around) OFFICE_SPACE.removePerson(CEO);
    for (const { avatar: one, view } of walking) {
      OFFICE_SPACE.setPerson(`${one.personId}/walking`, view.place);
    }
    return way;
  }

  /** At the chair in the conference room, or back at the usual place. */
  #arrive(member: Member, jumped: boolean): void {
    const { avatar, seat } = member;
    member.trip = undefined;
    member.stuck = 0;
    member.sitsAt = seat;
    member.along = 0;
    member.lean = 0;
    member.blocked = 0;
    const place = seat === undefined ? avatar.place : MEETING_SEATS[seat]!;
    if (jumped) member.heading = place.heading;
    member.view = {
      place: { ...place, heading: member.heading },
      animation: seat === undefined ? 'idle' : 'sitting',
      seated: seat === undefined ? 0 : 1,
      jumped,
    };
    this.#keepRoom(member, false);
    this.#revision += 1;
  }

  /**
   * To the conference room, in it, and back. It only shows what the backend
   * reports. No meeting ever waits for it.
   */
  #travel(
    member: Member,
    role: MeetingRole | undefined,
    placed: boolean,
    seconds: number,
    ceo: Point,
  ): boolean {
    const { seat } = member;
    if (seat !== undefined && member.sitsAt === seat) {
      const animation = role === 'speaking' ? 'speaking' : 'sitting';
      const { heading } = MEETING_SEATS[seat]!;
      const turned = this.#turn(member, heading, seconds);
      const { view } = member;
      if (!turned || view.animation !== animation || view.jumped) {
        const place = { ...view.place, heading: member.heading };
        member.view = { place, animation, seated: 1, jumped: false };
        this.#revision += 1;
      }
      return !turned;
    }
    if (placed) {
      this.#arrive(member, true);
      return true;
    }
    if (!member.trip || member.trip.to !== seat) {
      const way = this.#plan(member);
      if (way) {
        member.trip = { to: seat, way, along: 0, seconds: 0 };
        member.sitsAt = undefined;
        member.stuck = 0;
        member.retry = 0;
      } else {
        // Somebody else's turn to look for a way, or there is none now.
        member.stuck += seconds;
        if (member.stuck >= GIVE_UP) this.#arrive(member, true);
        else this.#stand(member);
        return true;
      }
    }
    const { trip } = member;
    const { way } = trip;
    const before = trip.along;
    const at = pointOn(way, before);
    const onChair = before < way.rise || before >= way.floor;
    const next = Math.min(
      before + (onChair && way.floor < way.end ? SEAT_PACE : PACE) * seconds,
      way.end,
    );
    const sitsDown = before >= way.floor && way.floor < way.end;
    member.givesWay = false;
    const blocked =
      !sitsDown &&
      (before < way.rise
        ? // Better to stay seated than to get stuck beside the chair.
          before === 0 && this.#blocked(member, at, pointOn(way, way.rise), ceo)
        : this.#blocked(member, at, pointOn(way, next), ceo));
    trip.seconds += seconds;
    if (blocked) {
      member.stuck += seconds;
      member.retry += seconds;
      const patience = member.givesWay ? GIVES_WAY_AFTER : PATIENCE;
      if (member.stuck >= GIVE_UP || trip.seconds >= LONGEST_TRIP) {
        this.#arrive(member, true);
        return true;
      }
      if (member.retry >= patience && before >= way.rise && !this.#hasPlanned) {
        member.retry = 0;
        const other = this.#plan(member, ceo);
        if (other) {
          member.trip = { ...trip, way: other, along: 0 };
        }
      }
      this.#stand(member);
      return true;
    }
    if (trip.seconds >= LONGEST_TRIP) {
      this.#arrive(member, true);
      return true;
    }
    member.stuck = Math.max(0, member.stuck - seconds);
    member.retry = 0;
    trip.along = next;
    if (next >= way.end) {
      this.#arrive(member, false);
      return true;
    }
    const seated = seatedOn(way, next);
    const point = pointOn(way, next);
    this.#turn(
      member,
      next < way.rise
        ? way.start.heading
        : next > way.floor
          ? way.heading
          : between(at, point) > 1e-6
            ? headingOf(at, point)
            : member.heading,
      seconds,
    );
    member.view = {
      place: { ...point, heading: member.heading },
      animation: seated >= SIT_FROM ? 'sitting' : 'walking',
      seated,
      jumped: false,
    };
    this.#keepRoom(member, seated === 0);
    this.#revision += 1;
    return true;
  }

  /** Waits where the last step ended. */
  #stand(member: Member): void {
    const { place, seated } = member.view;
    const animation = seated >= SIT_FROM ? 'sitting' : 'idle';
    member.view = { place, animation, seated, jumped: false };
  }

  /** Returns whether the person looks there now. */
  #turn(member: Member, facing: number, seconds: number): boolean {
    const turn = turnBetween(member.heading, facing);
    const settled = Math.abs(turn) <= TURN * seconds;
    member.heading = settled
      ? facing
      : member.heading + Math.sign(turn) * TURN * seconds;
    return settled;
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
        this.#blocked(member, at, pointOn(way, next), ceo) ||
        // Better to stay seated than to get stuck beside the chair.
        (leaving && this.#blocked(member, at, pointOn(way, way.floor), ceo));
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
    if (jump) member.heading = facing;
    else this.#turn(member, facing, seconds);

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
