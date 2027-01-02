import { afterEach, describe, expect, it } from 'vitest';
import { CeoSeat } from './ceoSeat.ts';
import { freeSeats } from '@office/shared/office/meetingSeats.ts';
import type { Walker } from './movement.ts';
import { AVATARS } from './people/avatars.ts';
import { between } from './people/trips.ts';
import { canStandAt, OFFICE_SPACE } from './walkable.ts';

const START = AVATARS.find((one) => one.controlledByOwner)!.place;
const CEO: Walker = { ...START, facing: START.heading };
const [CHAIR] = freeSeats(6);
const FRAME = 1 / 30;

function go(seat: CeoSeat, from: Walker, seconds = 60) {
  let ceo = from;
  let furthest = 0;
  for (let time = 0; seat.active && time < seconds; time += FRAME) {
    const next = seat.update(ceo, FRAME);
    furthest = Math.max(furthest, between(ceo, next));
    if (!next.seated) expect(canStandAt(next)).toBe(true);
    ceo = next;
  }
  return { ceo, furthest };
}

afterEach(() => {
  OFFICE_SPACE.removePerson('blocker');
});

describe('the chair of the CEO', () => {
  it('is reached on foot, and left again', () => {
    const seat = new CeoSeat();
    expect(seat.sit(CEO, CHAIR!)).toBe(true);
    const { ceo, furthest } = go(seat, CEO);
    expect(ceo).toMatchObject({ x: CHAIR!.x, z: CHAIR!.z, seated: 1 });
    expect(furthest).toBeLessThan(3 * FRAME + 0.001);
    expect(seat).toMatchObject({ sits: true, active: false });
    expect(seat.leave(ceo)).toBe(true);
    const after = go(seat, ceo).ceo;
    expect(after.seated).toBeUndefined();
    expect(canStandAt(after)).toBe(true);
    expect(seat).toMatchObject({ sits: false, active: false });
  });

  it('is left straight to a place that was clicked', () => {
    const seat = new CeoSeat();
    seat.sit(CEO, CHAIR!);
    const { ceo } = go(seat, CEO);
    expect(seat.leave(ceo, START)).toBe(true);
    const after = go(seat, ceo).ceo;
    expect(between(after, START)).toBeLessThan(0.01);
  });

  it('is kept if nobody can get to that place', () => {
    const seat = new CeoSeat();
    seat.sit(CEO, CHAIR!);
    const { ceo } = go(seat, CEO);
    expect(seat.leave(ceo, { x: -5, z: -5 })).toBe(false);
    expect(seat.sits).toBe(true);
  });

  it('can be given up on the way, wherever the CEO is', () => {
    for (const seconds of [0.1, 2, 4, 6, 7, 8, 9]) {
      const seat = new CeoSeat();
      seat.sit(CEO, CHAIR!);
      const { ceo } = go(seat, CEO, seconds);
      seat.leave(ceo);
      const after = go(seat, ceo).ceo;
      expect(after.seated ?? 0).toBe(0);
      expect(canStandAt(after)).toBe(true);
    }
  });

  it('is reached around somebody who steps in the way', () => {
    const seat = new CeoSeat();
    seat.sit(CEO, CHAIR!);
    const { ceo } = go(seat, CEO, 1);
    const ahead = seat.update(seat.update(ceo, FRAME), FRAME);
    const length = between(ceo, ahead);
    OFFICE_SPACE.setPerson('blocker', {
      x: ahead.x + ((ahead.x - ceo.x) / length) * 0.8,
      z: ahead.z + ((ahead.z - ceo.z) / length) * 0.8,
    });
    expect(go(seat, ahead).ceo.seated).toBe(1);
  });
});
