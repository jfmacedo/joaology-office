import { PLACEMENTS } from './furniture/placements.ts';
import type { StandingPlace } from './workstations.ts';

const ROOM = 'meetings';

const table = PLACEMENTS.find(
  ({ roomId, asset }) => roomId === ROOM && asset === 'conference-table',
)!;
/** Rounded, because chairs on both sides are equally far away. */
const fromMiddle = ({ x }: { x: number }) =>
  Math.round(Math.abs(x - table.x) * 100);

/**
 * The chairs that are already in the conference room, from the middle of the
 * table outwards, so people sit opposite each other. The first participant gets
 * the first one, so every page shows the same without storing it.
 */
export const MEETING_SEATS: readonly StandingPlace[] = PLACEMENTS.filter(
  ({ roomId, asset }) => roomId === ROOM && asset === 'meeting-chair',
)
  .toSorted(
    (one, other) =>
      fromMiddle(one) - fromMiddle(other) || one.x - other.x || other.z - one.z,
  )
  .map(({ x, z, turn }) => ({ x, z, heading: turn * 90 }));

/** For the CEO, from the other end, so nobody else ever gets this chair. */
export const freeSeats = (participants: number): readonly StandingPlace[] =>
  MEETING_SEATS.slice(participants).toReversed();
