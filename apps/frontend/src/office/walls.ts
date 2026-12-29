import type { Rect, Room, Side, WallStyle } from './layout.ts';

export const WALL_THICKNESS = 0.12;

/** A straight run with no openings, along X or Z at a fixed position. */
export interface WallRun {
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  style: WallStyle;
}

interface Edge extends WallRun {
  openings: readonly (readonly [from: number, to: number])[];
}

function roomEdges(room: Room): Edge[] {
  const { x, z, width, depth } = room;
  const edge = (
    side: Side,
    run: Pick<WallRun, 'axis' | 'at' | 'from' | 'to'>,
  ): Edge => ({
    ...run,
    style: room.walls?.[side] ?? 'glass',
    openings: room.entrances
      .filter((entrance) => entrance.side === side)
      .map((entrance) => [
        entrance.x - entrance.width / 2,
        entrance.x + entrance.width / 2,
      ]),
  });
  return [
    edge('north', { axis: 'x', at: z, from: x, to: x + width }),
    edge('south', { axis: 'x', at: z + depth, from: x, to: x + width }),
    edge('west', { axis: 'z', at: x, from: z, to: z + depth }),
    edge('east', { axis: 'z', at: x + width, from: z, to: z + depth }),
  ];
}

/**
 * Turns room outlines into wall runs. Rooms that touch share one wall, special
 * finishes win over plain glass, and entrances are left open.
 */
export function buildRuns(rooms: readonly Room[]): WallRun[] {
  const lines = new Map<string, Edge[]>();
  for (const edge of rooms.flatMap(roomEdges)) {
    const key = `${edge.axis}${edge.at}`;
    lines.set(key, [...(lines.get(key) ?? []), edge]);
  }

  return [...lines.values()].flatMap((edges) => {
    const openings = edges.flatMap((edge) => edge.openings);
    const points = [
      ...new Set([
        ...edges.flatMap(({ from, to }) => [from, to]),
        ...openings.flat(),
      ]),
    ].sort((a, b) => a - b);

    return points.slice(1).flatMap((to, index): WallRun[] => {
      const from = points[index]!;
      const middle = (from + to) / 2;
      const covers = (start: number, end: number) =>
        start < middle && middle < end;
      const owners = edges.filter((edge) => covers(edge.from, edge.to));
      const first = owners[0];
      if (!first || openings.some(([start, end]) => covers(start, end))) {
        return [];
      }
      const style =
        owners.find((edge) => edge.style !== 'glass')?.style ?? 'glass';
      return [{ axis: first.axis, at: first.at, from, to, style }];
    });
  });
}

/** Floor area blocked by a run, for collision checks. */
export function footprint(run: WallRun, thickness = WALL_THICKNESS): Rect {
  const length = run.to - run.from;
  return run.axis === 'x'
    ? {
        x: run.from,
        z: run.at - thickness / 2,
        width: length,
        depth: thickness,
      }
    : {
        x: run.at - thickness / 2,
        z: run.from,
        width: thickness,
        depth: length,
      };
}
