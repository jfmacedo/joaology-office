import {
  CENTRAL_WALKWAY,
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  ROUTES,
  sideZ,
  type Entrance,
  type Rect,
  type Room,
  type Side,
} from '@office/shared/office/layout.ts';
import {
  OPPOSITE,
  WALLS,
  WALL_THICKNESS,
  buildDoorways,
  buildRuns,
  footprint,
  isLowered,
  roomBeside,
  sidesOf,
  type WallRun,
} from '@office/shared/office/walls.ts';

/** One coloured box. Every part of the building is made from these. */
export interface Box {
  position: readonly [x: number, y: number, z: number];
  size: readonly [x: number, y: number, z: number];
  color: string;
}

export const WALL_HEIGHT = 2.5;
/** Solid walls drop to this height when they would hide a room. */
const LOWERED_HEIGHT = 0.5;
/** Lowered windows leave only their bottom rail. */
const RAIL_HEIGHT = 0.12;
const MODULE_LENGTH = 2;
const WINDOW_MODULE = 1.7;
const FRAME = 0.04;
const LINE_LAYER = 2.2;
const SLAT_SPACING = 0.25;
const LINE = 0.12;
const PLINTH_BORDER = 0.4;

const COLORS = {
  plinth: '#2b2a28',
  floor: '#efe8dd',
  walkway: '#dcc4a0',
  plank: '#cbb18b',
  route: '#f07a1c',
  mat: '#dd4f1c',
  outline: '#b5aea4',
  frame: '#23272b',
  glass: '#b4c8cf',
  handle: '#d8b56a',
  /** Solid walls towards corridors and outside. */
  plainWall: '#e6ddcf',
  wallTop: '#33373d',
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

/** The orange navigation guides: marked routes and door mats. */
export function guideBoxes(): Box[] {
  const lines = ROUTES.map(({ from, to }) => {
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
  const mats = ROOMS.flatMap((room) =>
    room.entrances
      .filter(({ side }) => sideZ(room, side) !== OFFICE_DEPTH)
      .map((entrance) =>
        entranceStrip(room, entrance, -0.65, -0.05, COLORS.mat),
      ),
  );
  return [...lines, ...mats];
}

/** A strip across an entrance, between two distances into the room. */
function entranceStrip(
  room: Room,
  { side, x, width }: Entrance,
  near: number,
  far: number,
  color: string,
): Box {
  const edge = sideZ(room, side);
  return slab(
    {
      x: x - width / 2,
      z: side === 'south' ? edge - far : edge + near,
      width,
      depth: far - near,
    },
    4,
    color,
  );
}

/** Marks every entrance in its room's colour, with a mat at the main one. */
function entranceStrips(): Box[] {
  return ROOMS.flatMap((room) =>
    room.entrances.map((entrance) =>
      sideZ(room, entrance.side) === OFFICE_DEPTH
        ? entranceStrip(room, entrance, 0, 1, room.accent)
        : entranceStrip(room, entrance, 0.15, 0.4, room.accent),
    ),
  );
}

/** Fine lines that suggest floorboards or large tiles. */
function roomFloor(room: Room): Box[] {
  const { floor, floorPattern } = room.finish;
  const base = slab(room, 2, floor);
  if (!floorPattern) return [base];
  const color = shade(floor, floorPattern === 'planks' ? 0.88 : 0.93);
  const line = (offset: number, across: boolean): Box =>
    slab(
      across
        ? { ...room, z: room.z + offset, depth: 0.025 }
        : { ...room, x: room.x + offset, width: 0.025 },
      // Barely raised, so that furniture feet still cover it.
      LINE_LAYER,
      color,
    );
  const count = (length: number, step: number) =>
    Array.from(
      { length: Math.ceil(length / step) - 1 },
      (_, i) => (i + 1) * step,
    );
  return floorPattern === 'planks'
    ? [base, ...count(room.depth, 0.4).map((offset) => line(offset, true))]
    : [
        base,
        ...count(room.depth, 1).map((offset) => line(offset, true)),
        ...count(room.width, 1).map((offset) => line(offset, false)),
      ];
}

/** A darker version of a hex colour. */
function shade(color: string, amount: number): string {
  const channels = [1, 3, 5].map((start) =>
    Math.round(parseInt(color.slice(start, start + 2), 16) * amount)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${channels.join('')}`;
}

export function floorBoxes(): Box[] {
  const outlines = buildRuns(ROOMS.filter((room) => !room.enclosed));
  return [
    ...plinth(),
    ...walkway(),
    ...ROOMS.flatMap(roomFloor),
    ...outlines.map((run) => slab(footprint(run, 0.05), 3, COLORS.outline)),
    ...entranceStrips(),
  ];
}

const enclosedRooms = ROOMS.filter((room) => room.enclosed);

/**
 * A box along a run, between two heights. The offset moves it sideways,
 * towards the south or east when positive.
 */
function alongRun(
  run: Pick<WallRun, 'axis' | 'at' | 'from' | 'to'>,
  thickness: number,
  bottom: number,
  top: number,
  color: string,
  offset = 0,
): Box {
  const area = footprint({ ...run, at: run.at + offset }, thickness);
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

/** The glass fronts and their sliding doors, parked mostly open. */
export function glassBoxes(): { frames: Box[]; glass: Box[] } {
  const frames: Box[] = [];
  const glass: Box[] = [];
  const pane = (
    run: Pick<WallRun, 'axis' | 'at' | 'from' | 'to'>,
    height: number,
    modules: number,
    color: string,
  ) => {
    frames.push(
      alongRun(run, FRAME, 0, FRAME, color),
      alongRun(run, FRAME, height - FRAME, height, color),
    );
    for (let i = 0; i <= modules; i++) {
      const along = run.from + ((run.to - run.from) * i) / modules;
      frames.push(
        alongRun(
          { ...run, from: along - FRAME / 2, to: along + FRAME / 2 },
          FRAME,
          0,
          height,
          color,
        ),
      );
    }
    glass.push(alongRun(run, 0.02, FRAME, height - FRAME, COLORS.glass));
  };

  for (const run of WALLS.filter(({ kind }) => kind === 'glass')) {
    const room = sidesOf(run)
      .map((side) => roomBeside(run, side))
      .find((beside) => beside?.enclosed);
    pane(
      run,
      WALL_HEIGHT,
      Math.ceil((run.to - run.from) / MODULE_LENGTH),
      room?.finish.frame ?? COLORS.frame,
    );
  }
  for (const { room, side, at, from, to } of buildDoorways(enclosedRooms)) {
    const color = room.finish.frame ?? COLORS.frame;
    const beam = { axis: 'x', at, from, to } as const;
    frames.push(alongRun(beam, FRAME, WALL_HEIGHT - FRAME, WALL_HEIGHT, color));
    // Each leaf slides along the corridor side of the fixed glass.
    const leaf = (to - from) / 2;
    const track = at + (side === 'south' ? 0.06 : -0.06);
    for (const [start, handle] of [
      [from - leaf * 0.8, from + leaf * 0.12],
      [to - leaf * 0.2, to - leaf * 0.12],
    ] as const) {
      const run = {
        axis: 'x',
        at: track,
        from: start,
        to: start + leaf,
      } as const;
      pane(run, WALL_HEIGHT - 0.1, 1, color);
      frames.push(
        alongRun(
          { ...run, from: handle - 0.015, to: handle + 0.015 },
          0.09,
          0.8,
          1.3,
          COLORS.handle,
        ),
      );
    }
  }
  return { frames, glass };
}

function solidWall(run: WallRun, height: number): Box[] {
  const half = WALL_THICKNESS / 2;
  const boxes = sidesOf(run).flatMap((side, index): Box[] => {
    const finish = roomBeside(run, side)?.finish;
    const feature = finish?.feature?.[OPPOSITE[side]];
    const slats = feature ? feature.slats : finish?.slats;
    const outwards = index === 0 ? -1 : 1;
    const face = (distance: number) => outwards * (half + distance);
    const layers = [
      alongRun(
        run,
        half,
        0,
        height,
        feature?.wall ?? finish?.wall ?? COLORS.plainWall,
        (outwards * half) / 2,
      ),
      alongRun(run, 0.02, 0, 0.1, finish?.trim ?? COLORS.wallTop, face(0.01)),
    ];
    if (slats) {
      const count = Math.floor((run.to - run.from) / SLAT_SPACING);
      const step = (run.to - run.from) / count;
      for (let i = 0; i < count; i++) {
        const middle = run.from + step * (i + 0.5);
        layers.push(
          alongRun(
            { ...run, from: middle - step * 0.36, to: middle + step * 0.36 },
            0.025,
            0.1,
            height,
            slats,
            face(0.0125),
          ),
        );
      }
    }
    return layers;
  });
  return [
    ...boxes,
    alongRun(
      run,
      WALL_THICKNESS + 0.05,
      height,
      height + 0.035,
      COLORS.wallTop,
    ),
  ];
}

/** A tall window with few divisions. The view is drawn separately. */
function windowFrame(run: WallRun, height: number): Box[] {
  const width = WALL_THICKNESS;
  if (height <= RAIL_HEIGHT) {
    return [alongRun(run, width, 0, RAIL_HEIGHT, COLORS.wallTop)];
  }
  const modules = Math.max(1, Math.round((run.to - run.from) / WINDOW_MODULE));
  return [
    alongRun(run, width, 0, 0.1, COLORS.frame),
    alongRun(run, width + 0.05, height - 0.09, height + 0.035, COLORS.wallTop),
    ...Array.from({ length: modules + 1 }, (_, i) => {
      const along = run.from + ((run.to - run.from) * i) / modules;
      return alongRun(
        { ...run, from: along - 0.03, to: along + 0.03 },
        width,
        0.1,
        height - 0.09,
        COLORS.frame,
      );
    }),
  ];
}

/** Every solid wall and window seen from a side, as it looks from there. */
export function wallBoxes(viewedFrom: Side): Box[] {
  return WALLS.filter(
    (run) => run.kind !== 'glass' && sidesOf(run).includes(viewedFrom),
  ).flatMap((run) => {
    const lowered = isLowered(run, viewedFrom);
    return run.kind === 'window'
      ? windowFrame(run, lowered ? RAIL_HEIGHT : WALL_HEIGHT)
      : solidWall(run, lowered ? LOWERED_HEIGHT : WALL_HEIGHT);
  });
}
