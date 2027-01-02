// Whole walks to the conference room and back, without a browser.
import {
  INITIAL_TEAM,
  type AgentState,
  type AgentStates,
  type MeetingRole,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  freeSeats,
  MEETING_SEATS,
} from '@office/shared/office/meetingSeats.ts';
import type { Point } from '../movement.ts';
import { canStandAt } from '../walkable.ts';
import type { AnimationState } from './animation/states.ts';
import { AVATARS } from './avatars.ts';
import { Staff } from './staff.ts';
import { besideSeat, between } from './trips.ts';

const EMPLOYEES = AVATARS.filter(({ controlledByOwner }) => !controlledByOwner);
const IDS = EMPLOYEES.map(({ personId }) => personId);
const [SOPHIE, WILL, JULIA] = IDS as [string, string, string];
const FAR: Point = { x: 1, z: 30 };
const FRAME = 1 / 30;
/** Nobody comes closer on the floor. Rounding is allowed. */
const CLOSEST = 0.59;

let staff: Staff;
let revision = 0;
beforeEach(() => {
  staff = new Staff();
});
afterEach(() => {
  staff.dispose();
});

interface Now {
  meeting?: readonly string[];
  roles?: Partial<Record<string, MeetingRole>>;
  states?: Partial<Record<string, AgentState>>;
}
const statesOf = ({
  meeting = [],
  roles = {},
  states = {},
}: Now = {}): AgentStates => ({
  revision: ++revision,
  agents: INITIAL_TEAM.employees.map(({ id }) => ({
    agentId: id,
    state: states[id] ?? 'available',
    ...(meeting.includes(id) && {
      meeting: {
        id: 'one',
        role: roles[id] ?? 'waiting',
        position: meeting.indexOf(id),
      },
    }),
  })),
});
const viewOf = (id: string) => staff.viewOf(id)!;

/** What went wrong or was seen on the way. */
interface Seen {
  closest: number;
  furthestStep: number;
  jumps: number;
  shown: Map<string, AnimationState[]>;
  seconds: number;
  rested: boolean;
}

function run(
  states: AgentStates | undefined,
  { seconds = 90, ceo = FAR, reducedMotion = false } = {},
): Seen {
  const seen: Seen = {
    closest: Infinity,
    furthestStep: 0,
    jumps: 0,
    shown: new Map(),
    seconds: 0,
    rested: false,
  };
  while (seen.seconds < seconds && !seen.rested) {
    const before = IDS.map((id) => viewOf(id).place);
    const active = staff.update({
      seconds: FRAME,
      states,
      demo: 'idle',
      reducedMotion,
      ceo,
    });
    seen.seconds += FRAME;
    seen.rested = !active;
    const views = IDS.map(viewOf);
    views.forEach(({ place, animation, seated, jumped }, i) => {
      if (jumped) seen.jumps += 1;
      else {
        seen.furthestStep = Math.max(
          seen.furthestStep,
          between(before[i]!, place),
        );
      }
      const shown = seen.shown.get(IDS[i]!) ?? [];
      if (shown.at(-1) !== animation) shown.push(animation);
      seen.shown.set(IDS[i]!, shown);
      if (seated > 0) return;
      const others = views.slice(i + 1).filter((one) => one.seated === 0);
      for (const other of others) {
        seen.closest = Math.min(seen.closest, between(place, other.place));
      }
      if (animation === 'walking') {
        seen.closest = Math.min(seen.closest, between(place, ceo));
      }
    });
  }
  return seen;
}
const expectNatural = ({ closest, furthestStep, jumps, rested }: Seen) => {
  expect(rested).toBe(true);
  expect(jumps).toBe(0);
  expect(closest).toBeGreaterThan(CLOSEST);
  expect(furthestStep).toBeLessThan(1.5 * FRAME + 0.001);
};
const expectSeated = (meeting: readonly string[]) => {
  meeting.forEach((id, position) => {
    const { place, seated, animation } = viewOf(id);
    expect(seated).toBe(1);
    expect(animation).toBe('sitting');
    expect(place).toEqual(MEETING_SEATS[position]);
  });
};
const expectHome = () => {
  for (const { personId, place } of EMPLOYEES) {
    expect(viewOf(personId)).toMatchObject({
      place,
      seated: 0,
      animation: 'idle',
    });
  }
};

describe('the chairs of the conference room', () => {
  it('are the twelve that are there, each with free floor beside it', () => {
    expect(MEETING_SEATS).toHaveLength(12);
    const places = new Set(MEETING_SEATS.map(({ x, z }) => `${x} ${z}`));
    expect(places.size).toBe(12);
    for (const seat of MEETING_SEATS) {
      expect(besideSeat(seat).every((at) => canStandAt(at))).toBe(true);
      expect(besideSeat(seat).length).toBeGreaterThan(0);
    }
    // The first two sit opposite each other.
    expect(MEETING_SEATS[0]!.x).toBe(MEETING_SEATS[1]!.x);
  });

  it('keep one for the CEO that no employee gets', () => {
    for (let people = 2; people <= 6; people++) {
      const free = freeSeats(people);
      expect(free).toHaveLength(12 - people);
      expect(MEETING_SEATS.slice(0, people)).not.toContain(free[0]);
    }
  });
});

describe('a meeting in the 3D office', () => {
  it.each([
    [IDS.slice(0, 2)],
    [IDS.slice(4)],
    [[WILL, IDS[4]!, IDS[6]!, SOPHIE]],
    [IDS.slice(1, 6)],
    [IDS.slice(0, 6)],
    [IDS.slice(1).toReversed()],
  ])('brings %j to their chairs and back, on foot', (meeting) => {
    run(statesOf());
    const there = run(statesOf({ meeting }));
    expectNatural(there);
    expect(there.seconds).toBeLessThan(60);
    expect(there.shown.get(meeting[0]!)?.slice(-2)).toEqual([
      'walking',
      'sitting',
    ]);
    expectSeated(meeting);
    const back = run(statesOf());
    expectNatural(back);
    expect(back.shown.get(meeting[0]!)?.slice(-2)).toEqual(['walking', 'idle']);
    expectHome();
  });

  it('shows speaking only to whom the backend says so', () => {
    const meeting = [SOPHIE, WILL];
    run(statesOf());
    // Already speaking while still walking: the sign says it, the body walks.
    const roles = { [SOPHIE]: 'speaking', [WILL]: 'listening' } as const;
    const seen = run(statesOf({ meeting, roles }));
    expect(seen.shown.get(SOPHIE)).toEqual(['walking', 'sitting', 'speaking']);
    expect(viewOf(WILL).animation).toBe('sitting');
    run(statesOf({ meeting, roles: { [WILL]: 'speaking' } }), { seconds: 1 });
    expect(viewOf(SOPHIE).animation).toBe('sitting');
    expect(viewOf(WILL).animation).toBe('speaking');
  });

  it.each([3, 40])(
    'sends whoever spoke to the usual place in an emergency pause (%d s)',
    (seconds) => {
      const meeting = [SOPHIE, WILL];
      run(statesOf());
      const states = { [SOPHIE]: 'working' } as const;
      const roles = { [SOPHIE]: 'speaking' } as const;
      run(statesOf({ meeting, roles, states }), { seconds });
      const all = Object.fromEntries(IDS.map((id) => [id, 'paused'] as const));
      expectNatural(run(statesOf({ states: all })));
      expectHome();
    },
  );

  it('is not left for other work while it is held', () => {
    const meeting = [SOPHIE, WILL];
    run(statesOf());
    run(statesOf({ meeting }));
    run(
      statesOf({
        meeting,
        roles: { [WILL]: 'busy' },
        states: { [WILL]: 'working' },
      }),
      { seconds: 2 },
    );
    expectSeated(meeting);
  });

  it('is left for the own desk if there is work in a pause', () => {
    run(statesOf());
    run(statesOf({ meeting: [SOPHIE, WILL] }));
    const states = { [WILL]: 'working' } as const;
    const seen = run(statesOf({ meeting: [SOPHIE], states }));
    expectNatural(seen);
    expect(viewOf(WILL).animation).toBe('typing');
    expect(viewOf(SOPHIE).place).toEqual(MEETING_SEATS[0]);
  });

  it('begins at the desk as well', () => {
    run(statesOf());
    run(statesOf({ states: { [WILL]: 'working' } }));
    expect(viewOf(WILL).animation).toBe('typing');
    expectNatural(run(statesOf({ meeting: [WILL, SOPHIE] })));
    expectSeated([WILL, SOPHIE]);
  });

  it.each([0.1, 0.5, 1, 4, 9, 13, 20])(
    'can be cancelled after %d seconds, also on the way',
    (seconds) => {
      const meeting = IDS.slice(0, 6);
      run(statesOf());
      run(statesOf({ meeting }), { seconds });
      expectNatural(run(statesOf()));
      expectHome();
    },
  );

  it('survives starting and stopping again and again', () => {
    run(statesOf());
    for (const seconds of [3, 8, 2, 14, 6]) {
      run(statesOf({ meeting: IDS.slice(0, 6) }), { seconds });
      run(statesOf(), { seconds: seconds / 2 });
      run(statesOf({ meeting: IDS.slice(1, 5).toReversed() }), { seconds });
    }
    expectNatural(run(statesOf()));
    expectHome();
  });

  it('is shown at once by a page that opens later', () => {
    const meeting = [JULIA, SOPHIE];
    const seen = run(statesOf({ meeting }));
    expect(seen.seconds).toBeLessThan(0.2);
    expectSeated(meeting);
    expectNatural(run(statesOf()));
    expectHome();
  });

  it('needs no walking with reduced motion', () => {
    run(statesOf(), { reducedMotion: true });
    const meeting = IDS.slice(0, 6);
    const there = run(statesOf({ meeting }), { reducedMotion: true });
    expect(there.seconds).toBeLessThan(0.2);
    expectSeated(meeting);
    run(statesOf(), { reducedMotion: true });
    expectHome();
  });

  it('waits for a lost connection, and then goes on or back', () => {
    const meeting = [SOPHIE, WILL];
    run(statesOf());
    run(statesOf({ meeting }), { seconds: 5 });
    // They go on walking to where the backend last wanted them.
    run(undefined, { seconds: 40 });
    expectSeated(meeting);
    run(statesOf({ meeting }), { seconds: 1 });
    expectSeated(meeting);
    const seen = run(undefined, { seconds: 150 });
    expect(seen.jumps).toBe(0);
    expectHome();
  });

  it('draws nothing more once everyone sits', () => {
    const states = statesOf({ meeting: IDS.slice(0, 6) });
    run(statesOf());
    run(states);
    const { revision: before } = staff;
    expect(run(states).rested).toBe(true);
    expect(staff.revision).toBe(before);
  });
});

describe('somebody in the way', () => {
  it.each([-0.6, 0, 0.6])(
    'is walked around, also in the door (%d m from its middle)',
    (aside) => {
      const ceo = { x: 5 + aside, z: 7 };
      expect(canStandAt(ceo)).toBe(true);
      run(statesOf());
      const meeting = IDS.slice(0, 6);
      expectNatural(run(statesOf({ meeting }), { ceo }));
      expectSeated(meeting);
      expectNatural(run(statesOf(), { ceo }));
      expectHome();
    },
  );

  it('beside the chair doesn’t keep anybody away', () => {
    run(statesOf());
    const [ceo] = besideSeat(MEETING_SEATS[0]!);
    expectNatural(run(statesOf({ meeting: [SOPHIE, WILL] }), { ceo: ceo! }));
    expectSeated([SOPHIE, WILL]);
  });

  it('on the only place to go to is the last reason to jump', () => {
    run(statesOf());
    run(statesOf({ meeting: [SOPHIE, WILL] }));
    const { place } = EMPLOYEES[0]!;
    const seen = run(statesOf(), { ceo: place });
    expect(seen.jumps).toBe(1);
    expect(seen.seconds).toBeGreaterThan(15);
    expectHome();
  });
});
