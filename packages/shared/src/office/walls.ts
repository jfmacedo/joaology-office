import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  type Rect,
  type Room,
  type Side,
} from './layout.ts';

export const WALL_THICKNESS = 0.12;

/** A straight run with no openings, along X or Z at a fixed position. */
export interface WallRun {
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  /**
   * Glass fronts have an entrance. Windows are only in exterior walls. All
   * other walls are solid.
   */
  kind: 'glass' | 'solid' | 'window';
  /** The side of the building this wall belongs to, if it is exterior. */
  exterior?: Side;
}

/** An entrance in the glass front of a room. */
export interface Doorway {
  room: Room;
  side: Side;
  at: number;
  from: number;
  to: number;
}

interface Edge extends WallRun {
  openings: readonly (readonly [from: number, to: number])[];
}

function roomEdges(room: Room): Edge[] {
  const { x, z, width, depth } = room;
  const edge = (
    side: Side,
    run: Pick<WallRun, 'axis' | 'at' | 'from' | 'to'>,
  ): Edge => {
    const openings = room.entrances
      .filter((entrance) => entrance.side === side)
      .map(
        (entrance) =>
          [
            entrance.x - entrance.width / 2,
            entrance.x + entrance.width / 2,
          ] as const,
      );
    return { ...run, kind: openings.length > 0 ? 'glass' : 'solid', openings };
  };
  return [
    edge('north', { axis: 'x', at: z, from: x, to: x + width }),
    edge('south', { axis: 'x', at: z + depth, from: x, to: x + width }),
    edge('west', { axis: 'z', at: x, from: z, to: z + depth }),
    edge('east', { axis: 'z', at: x + width, from: z, to: z + depth }),
  ];
}

/**
 * Turns room outlines into wall runs. Rooms that touch share one wall, and
 * entrances are left open.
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
      const kind = owners.some((edge) => edge.kind === 'glass')
        ? 'glass'
        : 'solid';
      return [{ axis: first.axis, at: first.at, from, to, kind }];
    });
  });
}

export function buildDoorways(rooms: readonly Room[]): Doorway[] {
  return rooms.flatMap((room) =>
    room.entrances.map(({ side, x, width }) => ({
      room,
      side,
      at: side === 'south' ? room.z + room.depth : room.z,
      from: x - width / 2,
      to: x + width / 2,
    })),
  );
}

/** The room on one side of a run, or undefined for a corridor or outside. */
export function roomBeside(run: WallRun, side: Side): Room | undefined {
  const middle = (run.from + run.to) / 2;
  const offset = side === 'north' || side === 'west' ? -0.5 : 0.5;
  const x = run.axis === 'x' ? middle : run.at + offset;
  const z = run.axis === 'x' ? run.at + offset : middle;
  return ROOMS.find(
    (room) =>
      x > room.x &&
      x < room.x + room.width &&
      z > room.z &&
      z < room.z + room.depth,
  );
}

export const OPPOSITE: Record<Side, Side> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

/** The two sides a run can be seen from. */
export const sidesOf = (run: WallRun): readonly [Side, Side] =>
  run.axis === 'x' ? ['north', 'south'] : ['west', 'east'];

/**
 * Whether a solid wall is lowered when seen from a side, because it would
 * otherwise hide the room behind it.
 */
export function isLowered(run: WallRun, viewedFrom: Side): boolean {
  if (run.exterior) return run.exterior === viewedFrom;
  return roomBeside(run, OPPOSITE[viewedFrom]) !== undefined;
}

/** The outer walls and windows, open only at the main entrance. */
function exteriorRuns(
  allRooms: readonly Room[],
  width: number,
  depth: number,
): WallRun[] {
  const exterior = [
    { side: 'north', axis: 'x', at: 0, length: width },
    { side: 'south', axis: 'x', at: depth, length: width },
    { side: 'west', axis: 'z', at: 0, length: depth },
    { side: 'east', axis: 'z', at: width, length: depth },
  ] as const;
  return exterior.flatMap(({ side, axis, at, length }) => {
    const alongX = axis === 'x';
    const rooms = allRooms
      .filter((room) => {
        const near = alongX ? room.z : room.x;
        const far = near + (alongX ? room.depth : room.width);
        return side === 'north' || side === 'west' ? near === at : far === at;
      })
      .map((room) => {
        const from = alongX ? room.x : room.z;
        return { room, from, to: from + (alongX ? room.width : room.depth) };
      });
    const windows = rooms.flatMap(({ room, from }) =>
      (room.windows?.[side] ?? []).map(
        ([start, end]) => [from + start, from + end] as const,
      ),
    );
    const doors = rooms.flatMap(({ room }) =>
      room.entrances
        .filter((entrance) => entrance.side === side)
        .map(({ x, width }) => [x - width / 2, x + width / 2] as const),
    );
    const points = [
      ...new Set([
        0,
        length,
        ...rooms.flatMap(({ from, to }) => [from, to]),
        ...windows.flat(),
        ...doors.flat(),
      ]),
    ].sort((a, b) => a - b);
    return points.slice(1).flatMap((to, index): WallRun[] => {
      const from = points[index]!;
      const middle = (from + to) / 2;
      const within = ([start, end]: readonly [number, number]) =>
        start < middle && middle < end;
      if (doors.some(within)) return [];
      // The corridors end in windows too.
      const inRoom = rooms.some((room) => within([room.from, room.to]));
      const kind = !inRoom || windows.some(within) ? 'window' : 'solid';
      return [{ axis, at, from, to, kind, exterior: side }];
    });
  });
}

/** Every wall of a floor plan: between its rooms, and around the building. */
export const buildWalls = (
  rooms: readonly Room[],
  width: number,
  depth: number,
): WallRun[] => [
  ...buildRuns(rooms.filter((room) => room.enclosed)).filter(
    ({ axis, at }) => at !== 0 && at !== (axis === 'x' ? depth : width),
  ),
  ...exteriorRuns(rooms, width, depth),
];

/** Every wall in the office. These boundaries never depend on the camera. */
export const WALLS: readonly WallRun[] = buildWalls(
  ROOMS,
  OFFICE_WIDTH,
  OFFICE_DEPTH,
);

/** Floor area blocked by a run, for collision checks. */
export function footprint(
  run: Pick<WallRun, 'axis' | 'at' | 'from' | 'to'>,
  thickness = WALL_THICKNESS,
): Rect {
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
