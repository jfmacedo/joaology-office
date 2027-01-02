import {
  INITIAL_TEAM,
  type AgentState,
  type AgentStates,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Point } from '../movement.ts';
import { canStandAt, moveInOffice, OFFICE_SPACE } from '../walkable.ts';
import type { AnimationState } from './animation/states.ts';
import { AVATARS } from './avatars.ts';
import { Staff, wayToSeat, type StaffView } from './staff.ts';

const EMPLOYEES = AVATARS.filter(({ controlledByOwner }) => !controlledByOwner);
const [SOPHIE, WILL] = EMPLOYEES;
const FAR: Point = { x: 1, z: 30 };
const FRAME = 1 / 60;

let staff: Staff;
let revision = 0;
beforeEach(() => {
  staff = new Staff();
});
afterEach(() => {
  staff.dispose();
});

const statesOf = (
  changed: Partial<Record<string, AgentState>> = {},
  others: AgentState = 'available',
): AgentStates => ({
  revision: ++revision,
  agents: INITIAL_TEAM.employees.map(({ id }) => ({
    agentId: id,
    state: changed[id] ?? others,
  })),
});

interface Options {
  demo?: AnimationState;
  reducedMotion?: boolean;
  ceo?: Point;
  seconds?: number;
  onFrame?: (view: StaffView) => void;
}

/** Runs for some time, and returns whether it had come to rest. */
function run(
  states: AgentStates | undefined,
  {
    demo = 'idle',
    reducedMotion = false,
    ceo = FAR,
    seconds = 4,
    onFrame,
  }: Options = {},
): boolean {
  let active = true;
  for (let time = 0; time < seconds; time += FRAME) {
    active = staff.update({ seconds: FRAME, states, demo, reducedMotion, ceo });
    onFrame?.(viewOf());
  }
  return !active;
}
const viewOf = (id = SOPHIE!.personId) => staff.viewOf(id)!;
const sophie = (state: AgentState) => statesOf({ [SOPHIE!.personId]: state });
const isAt = ({ place }: StaffView, { x, z }: Point) =>
  Math.hypot(place.x - x, place.z - z) < 1e-6;

describe('the way to the desk', () => {
  it.each(EMPLOYEES)('is short and free for $displayName', (avatar) => {
    const { points, floor, end } = wayToSeat(avatar);
    expect(end).toBeLessThan(2);
    expect(end - floor).toBeLessThan(0.9);
    const walked = points.slice(0, -1);
    walked.forEach((point, i) => {
      expect(
        OFFICE_SPACE.isClear(walked[i - 1] ?? point, point, avatar.personId),
      ).toBe(true);
    });
  });
});

describe('employees in the 3D office', () => {
  it.each<[AgentState, AnimationState, boolean]>([
    ['available', 'idle', false],
    ['queued', 'idle', false],
    ['thinking', 'sitting', true],
    ['working', 'typing', true],
    ['completed', 'idle', false],
    ['paused', 'idle', false],
    ['cancelled', 'idle', false],
    ['error', 'idle', false],
  ])('show %s as %s', (state, animation, seated) => {
    run(statesOf());
    expect(run(sophie(state))).toBe(true);
    expect(viewOf().animation).toBe(animation);
    expect(viewOf().seated).toBe(seated ? 1 : 0);
    // Nobody else reacts.
    expect(viewOf(WILL!.personId)).toMatchObject({
      animation: 'idle',
      place: WILL!.place,
    });
  });

  it('walk to the chair, work, and go back when they are free', () => {
    run(statesOf());
    const shown: AnimationState[] = [];
    let last = viewOf().place;
    let widest = 0;
    let turned = 0;
    const onFrame = ({ place, animation }: StaffView) => {
      if (shown.at(-1) !== animation) shown.push(animation);
      widest = Math.max(widest, Math.hypot(place.x - last.x, place.z - last.z));
      const turn = Math.abs(place.heading - last.heading) % 360;
      turned = Math.max(turned, Math.min(turn, 360 - turn));
      last = place;
    };
    run(sophie('thinking'), { onFrame });
    run(sophie('working'), { onFrame });
    expect(isAt(viewOf(), SOPHIE!.seat.typing)).toBe(true);
    // The result is shown at the desk.
    run(sophie('completed'), { onFrame });
    expect(isAt(viewOf(), SOPHIE!.seat.sitting)).toBe(true);
    run(statesOf(), { onFrame });
    expect(viewOf()).toMatchObject({ animation: 'idle', place: SOPHIE!.place });
    expect(shown).toEqual([
      'walking',
      'sitting',
      'typing',
      'sitting',
      'walking',
      'idle',
    ]);
    // Never a jump, in place or direction.
    expect(widest).toBeLessThan(0.03);
    expect(turned).toBeLessThan(9.1);
  });

  it('turn round on the way when the request ends early', () => {
    run(statesOf());
    run(sophie('working'), { seconds: 0.3 });
    expect(viewOf().animation).toBe('walking');
    expect(run(statesOf())).toBe(true);
    expect(viewOf().place).toEqual(SOPHIE!.place);
  });

  it('stop typing at once when the office is paused, and stay free after', () => {
    run(statesOf());
    run(sophie('working'));
    const paused = statesOf({}, 'paused');
    run(paused, { seconds: FRAME });
    expect(viewOf().animation).toBe('sitting');
    run(paused);
    expect(viewOf().animation).toBe('sitting');
    run(statesOf());
    expect(viewOf().animation).toBe('idle');
  });

  it('are already in place when the page opens', () => {
    staff.update({
      seconds: FRAME,
      states: sophie('working'),
      demo: 'idle',
      reducedMotion: false,
      ceo: FAR,
    });
    expect(viewOf()).toMatchObject({ animation: 'typing', jumped: true });
    expect(isAt(viewOf(), SOPHIE!.seat.typing)).toBe(true);
  });

  it('wait calmly for a lost connection, but not for ever', () => {
    run(statesOf());
    run(sophie('working'));
    run(undefined, { seconds: 2 });
    expect(viewOf()).toMatchObject({ animation: 'sitting', seated: 1 });
    // Back again, and still at work: no walking about.
    run(sophie('working'), {
      onFrame: ({ seated }) => {
        expect(seated).toBe(1);
      },
    });
    expect(viewOf().animation).toBe('typing');
    expect(run(undefined, { seconds: 10 })).toBe(true);
    expect(viewOf()).toMatchObject({ animation: 'idle', seated: 0 });
  });

  it('change places without walking for reduced motion', () => {
    run(statesOf(), { reducedMotion: true });
    for (const [state, animation] of [
      ['working', 'typing'],
      ['available', 'idle'],
    ] as const) {
      const states = sophie(state);
      run(states, {
        reducedMotion: true,
        onFrame: (view) => {
          expect(view.animation).toBe(animation);
        },
      });
    }
  });

  it('need nothing more once they are in place', () => {
    run(statesOf());
    const { revision: before } = staff;
    expect(run(statesOf(), { seconds: 1 })).toBe(true);
    expect(staff.revision).toBe(before);
  });
});

describe('pausing again and again', () => {
  it('always brings everyone back to the usual place', () => {
    run(statesOf());
    const working = statesOf({
      [SOPHIE!.personId]: 'working',
      [WILL!.personId]: 'queued',
    });
    // Also in the middle of the way, down to a single frame.
    for (const before of [FRAME, 0.2, 0.5, 0.9, 1.3, 3]) {
      for (const paused of [FRAME, 0.3, 3]) {
        run(working, { seconds: before });
        run(statesOf({}, 'paused'), { seconds: paused });
        expect(viewOf().animation).not.toBe('typing');
        expect(run(statesOf(), { seconds: 3 })).toBe(true);
        for (const { personId, place } of EMPLOYEES) {
          expect(viewOf(personId)).toMatchObject({
            animation: 'idle',
            seated: 0,
            place,
          });
        }
      }
    }
  });

  it('works when the connection is lost during the pause', () => {
    run(statesOf());
    run(sophie('working'));
    run(statesOf({}, 'paused'));
    run(undefined, { seconds: 2 });
    run(statesOf());
    expect(viewOf()).toMatchObject({ animation: 'idle', place: SOPHIE!.place });
  });
});

describe('the animation demo', () => {
  it('uses the chairs at once, and never moves the CEO', () => {
    run(statesOf());
    const options = { demo: 'typing', seconds: FRAME } as const;
    run(statesOf(), options);
    for (const { personId, seat } of EMPLOYEES) {
      expect(viewOf(personId).animation).toBe('typing');
      expect(isAt(viewOf(personId), seat.typing)).toBe(true);
    }
    const ceo = AVATARS.find(({ controlledByOwner }) => controlledByOwner)!;
    expect(staff.viewOf(ceo.personId)).toBeUndefined();
    run(statesOf(), { demo: 'talking', seconds: FRAME });
    expect(viewOf()).toMatchObject({ animation: 'talking', seated: 0 });
    run(statesOf(), { seconds: FRAME });
    expect(viewOf()).toMatchObject({ animation: 'idle', seated: 0 });
  });

  it('gives way to real work', () => {
    run(statesOf(), { demo: 'talking' });
    run(sophie('working'), { demo: 'talking' });
    expect(viewOf().animation).toBe('typing');
    expect(viewOf(WILL!.personId).animation).toBe('talking');
    run(sophie('paused'), { demo: 'typing' });
    expect(viewOf().animation).toBe('sitting');
  });
});

describe('walking employees and the CEO', () => {
  it('do not walk through the CEO, and go on afterwards', () => {
    const way = wayToSeat(SOPHIE!);
    const beside = way.points.at(-2)!;
    // Close to the free floor beside the chair, where the CEO can really stand.
    const ceo = Array.from({ length: 24 }, (_, i) => ({
      x: beside.x + Math.sin((i * Math.PI) / 12) * 0.45,
      z: beside.z + Math.cos((i * Math.PI) / 12) * 0.45,
    })).find((point) => canStandAt(point))!;
    expect(ceo).toBeDefined();
    run(statesOf());
    run(sophie('working'), {
      ceo,
      seconds: 2.5,
      onFrame: ({ place }) => {
        expect(Math.hypot(place.x - ceo.x, place.z - ceo.z)).toBeGreaterThan(
          0.59,
        );
      },
    });
    expect(viewOf().animation).toBe('idle');
    run(sophie('working'));
    expect(viewOf().animation).toBe('typing');
    // The CEO stands beside the chair now, so Sophie stays seated.
    run(statesOf(), { ceo, seconds: 2.5 });
    expect(viewOf().animation).toBe('sitting');
    run(statesOf());
    expect(viewOf().animation).toBe('idle');
  });

  it.each(EMPLOYEES)(
    'never keep $displayName at the desk, wherever the CEO stands',
    ({ personId, seat, place }) => {
      const at = (state: AgentState) => statesOf({ [personId]: state });
      for (let x = -1.4; x <= 1.4; x += 0.2) {
        for (let z = -1.4; z <= 1.4; z += 0.2) {
          const ceo = { x: seat.sitting.x + x, z: seat.sitting.z + z };
          if (!canStandAt(ceo)) continue;
          run(at('working'), { ceo, reducedMotion: true, seconds: FRAME });
          run(statesOf({}, 'paused'), { ceo, seconds: 0.2 });
          expect(viewOf(personId).animation).toBe('sitting');
          expect(run(statesOf(), { ceo, seconds: 6 })).toBe(true);
          expect(viewOf(personId)).toMatchObject({ animation: 'idle', place });
        }
      }
    },
  );

  it('are obstacles on the way, and keep their usual place', () => {
    const { place } = SOPHIE!;
    run(statesOf());
    run(sophie('working'), { seconds: 0.25 });
    const { place: now } = viewOf();
    expect(isAt(viewOf(), place)).toBe(false);
    expect(canStandAt(now, SOPHIE!.personId)).toBe(false);
    run(sophie('working'));
    expect(canStandAt(now, SOPHIE!.personId)).toBe(true);
    expect(canStandAt(place)).toBe(false);
    const pushed = moveInOffice({ x: place.x, z: place.z + 1 }, 0, -1);
    expect(Math.hypot(pushed.x - place.x, pushed.z - place.z)).toBeGreaterThan(
      0.59,
    );
  });
});
