import {
  CENTRAL_WALKWAY,
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  ROUTES,
  sideZ,
  type Rect,
  type WallStyle,
} from './layout.ts';
import { WALL_THICKNESS, buildRuns, footprint, type WallRun } from './walls.ts';

/** One coloured box. Every part of the building is made from these. */
export interface Box {
  position: readonly [x: number, y: number, z: number];
  size: readonly [x: number, y: number, z: number];
  color: string;
}

const WALL_HEIGHT = 2.2;
/** The taller glass front along the north edge. */
const NORTH_HEIGHT = 3;
const MODULE_LENGTH = 2;
const FRAME = 0.1;
const LINE = 0.12;
const PLINTH_BORDER = 0.4;

const COLORS = {
  plinth: '#2b2a28',
  floor: '#f4f0ea',
  walkway: '#e6d5bb',
  plank: '#d6c2a3',
  route: '#f07a1c',
  mat: '#dd4f1c',
  outline: '#b5aea4',
};

const FINISHES: Record<
  WallStyle,
  { frame: string; panel: string; solid: boolean }
> = {
  glass: { frame: '#23272b', panel: '#a9bcc4', solid: false },
  'amber-glass': { frame: '#d9a22b', panel: '#f2bd3d', solid: false },
  timber: { frame: '#7a4222', panel: '#96542b', solid: true },
  board: { frame: '#d9a22b', panel: '#2a4530', solid: true },
  metal: { frame: '#d9a22b', panel: '#e2ab35', solid: true },
};

/** A flat layer on the floor; higher layers are drawn over lower ones. */
function slab(area: Rect, layer: number, color: string): Box {
  const height = layer * 0.01;
  return {
    position: [area.x + area.width / 2, height / 2, area.z + area.depth / 2],
    size: [area.width, height, area.depth],
    color,
  };
}

function plinth(): Box[] {
  const box = (border: number, top: number, color: string): Box => ({
    position: [OFFICE_WIDTH / 2, top - 0.3, OFFICE_DEPTH / 2],
    size: [OFFICE_WIDTH + border * 2, 0.6, OFFICE_DEPTH + border * 2],
    color,
  });
  return [box(PLINTH_BORDER, -0.05, COLORS.plinth), box(0, 0, COLORS.floor)];
}

function walkway(): Box[] {
  const { x, z, width, depth } = CENTRAL_WALKWAY;
  const joints = Array.from({ length: Math.floor(depth * 2) - 1 }, (_, i) =>
    slab({ x, z: z + (i + 1) / 2 - 0.02, width, depth: 0.04 }, 2, COLORS.plank),
  );
  return [slab(CENTRAL_WALKWAY, 1, COLORS.walkway), ...joints];
}

function routes(): Box[] {
  return ROUTES.map(({ from, to }) => {
    const x = Math.min(from[0], to[0]) - LINE / 2;
    const z = Math.min(from[1], to[1]) - LINE / 2;
    const width = Math.abs(to[0] - from[0]) + LINE;
    const depth = Math.abs(to[1] - from[1]) + LINE;
    // Stops at the building edge.
    return slab(
      { x, z, width, depth: Math.min(depth, OFFICE_DEPTH - z) },
      5,
      COLORS.route,
    );
  });
}

function entranceMarks(): Box[] {
  return ROOMS.flatMap((room) =>
    room.entrances.flatMap(({ side, x, width }) => {
      const edge = sideZ(room, side);
      const inward = side === 'south' ? -1 : 1;
      const strip = (near: number, far: number, layer: number, color: string) =>
        slab(
          {
            x: x - width / 2,
            z: edge + inward * (inward > 0 ? near : far),
            width,
            depth: far - near,
          },
          layer,
          color,
        );
      // The main entrance has only its own mat, inside the building.
      if (edge === OFFICE_DEPTH) return [strip(0, 1, 4, room.accent)];
      return [
        strip(-0.65, -0.05, 4, COLORS.mat),
        strip(0.15, 0.4, 4, room.accent),
      ];
    }),
  );
}

export function floorBoxes(): Box[] {
  const outlines = buildRuns(ROOMS.filter((room) => !room.enclosed));
  return [
    ...plinth(),
    ...walkway(),
    ...ROOMS.map((room) => slab(room, 2, room.floor)),
    ...ROOMS.flatMap((room) =>
      (room.workstations ?? []).map((area) => slab(area, 3, '#e3e0ee')),
    ),
    ...outlines.map((run) => slab(footprint(run, 0.05), 3, COLORS.outline)),
    ...entranceMarks(),
    ...routes(),
  ];
}

const heightOf = (run: WallRun) =>
  run.axis === 'x' && run.at === 0 ? NORTH_HEIGHT : WALL_HEIGHT;

/** A box centred on a run, between two heights. */
function alongRun(
  run: WallRun,
  thickness: number,
  bottom: number,
  top: number,
  color: string,
): Box {
  const area = footprint(run, thickness);
  return {
    position: [
      area.x + area.width / 2,
      (bottom + top) / 2,
      area.z + area.depth / 2,
    ],
    size: [area.width, top - bottom, area.depth],
    color,
  };
}

function posts(runs: readonly WallRun[]): Box[] {
  const byPlace = new Map<string, Box>();
  for (const run of runs) {
    const height = heightOf(run);
    const count = Math.ceil((run.to - run.from) / MODULE_LENGTH);
    for (let i = 0; i <= count; i++) {
      const along = run.from + ((run.to - run.from) * i) / count;
      const [x, z] = run.axis === 'x' ? [along, run.at] : [run.at, along];
      const key = `${x.toFixed(3)},${z.toFixed(3)}`;
      // Where walls meet, one post is enough: the tallest.
      if ((byPlace.get(key)?.size[1] ?? 0) >= height) continue;
      byPlace.set(key, {
        position: [x, height / 2, z],
        size: [WALL_THICKNESS, height, WALL_THICKNESS],
        color: FINISHES[run.style].frame,
      });
    }
  }
  return [...byPlace.values()];
}

export function wallBoxes(): { solid: Box[]; glass: Box[] } {
  const runs = buildRuns(ROOMS.filter((room) => room.enclosed));
  const solid = posts(runs);
  const glass: Box[] = [];
  for (const run of runs) {
    const { frame, panel, solid: isSolid } = FINISHES[run.style];
    const top = heightOf(run);
    solid.push(
      alongRun(run, FRAME, 0, FRAME, frame),
      alongRun(run, FRAME, top - FRAME, top, frame),
    );
    (isSolid ? solid : glass).push(
      alongRun(run, isSolid ? 0.08 : 0.03, FRAME, top - FRAME, panel),
    );
  }
  return { solid, glass };
}
