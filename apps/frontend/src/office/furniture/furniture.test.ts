import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import manifest from '../../../../../docs/ASSETS.md?raw';
import type { AssetId } from '@office/shared/office/furniture.ts';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  ROUTES,
  sideZ,
  type Rect,
} from '@office/shared/office/layout.ts';
import {
  OPPOSITE,
  WALLS,
  footprint,
  isLowered,
  roomBeside,
} from '@office/shared/office/walls.ts';
import { CATALOGUE, MISSING_ASSET, assetFor } from './catalogue.ts';
import type { Asset } from './common.ts';
import {
  canBeSeen,
  createAssetBuilder,
  toGeometry,
  type Finish,
} from './geometry.ts';
import { CLOCKS, clockHands } from './clocks.ts';
import {
  PLACEMENTS,
  placedFootprint,
  type Placement,
} from '@office/shared/office/placements.ts';
import { WALL_HEIGHT } from '../officeBoxes.ts';
import { DISPLAY_SIZES } from './displays.ts';
import { createFurnitureBuilder } from './joined.ts';
import { DUBLIN, LAND_CELLS, MAP_COLUMNS, MAP_ROWS } from './worldMap.ts';

// Lets items touch without counting as overlapping.
const GAP = 1e-6;
const overlaps = (a: Rect, b: Rect) =>
  a.x + GAP < b.x + b.width &&
  b.x + GAP < a.x + a.width &&
  a.z + GAP < b.z + b.depth &&
  b.z + GAP < a.z + a.depth;
const describeItem = ({ asset, roomId, x, z }: Placement) =>
  `${asset} in ${roomId} at ${x.toFixed(2)}, ${z.toFixed(2)}`;

const walls = WALLS.map((run) => footprint(run));
const onFloor = PLACEMENTS.filter(({ y }) => y === 0).flatMap((placement) => {
  const area = placedFootprint(placement);
  return area ? [{ placement, area }] : [];
});
const build = createAssetBuilder('full');
function boundsOf(asset: Asset, finishes: readonly Finish[]): Box3 {
  const bounds = new Box3();
  const meshes = build(asset);
  for (const finish of finishes) {
    const data = meshes[finish];
    if (!data) continue;
    const geometry = toGeometry(data);
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox!);
  }
  return bounds;
}
const inRoom = (id: string, asset: AssetId) =>
  PLACEMENTS.filter((item) => item.roomId === id && item.asset === asset)
    .length;

describe('furniture catalogue', () => {
  it.each(Object.entries<Asset>(CATALOGUE))(
    'draws %s within its footprint, on the floor',
    (_, asset) => {
      const bounds = boundsOf(asset, ['body', 'accent', 'glass', 'glow']);
      expect(bounds.min.y).toBeGreaterThan(-0.08);
      expect(bounds.max.y).toBeLessThan(3);
      if (asset.rug) {
        expect(bounds.max.x - bounds.min.x).toBeCloseTo(asset.rug.width);
        expect(bounds.max.z - bounds.min.z).toBeCloseTo(asset.rug.depth);
      }
      if (!asset.footprint) return;
      const { width, depth } = asset.footprint;
      // Leaves and lamp arms may reach over the blocked area.
      const reach = Math.max(asset.overhang ?? 0, 0.05);
      expect(bounds.max.x).toBeLessThan(width / 2 + reach);
      expect(bounds.min.x).toBeGreaterThan(-width / 2 - reach);
      expect(bounds.max.z).toBeLessThan(depth / 2 + reach);
      expect(bounds.min.z).toBeGreaterThan(-depth / 2 - reach);
    },
  );

  it('colours every part with a real colour', () => {
    for (const [id, { parts }] of Object.entries<Asset>(CATALOGUE)) {
      for (const { color } of parts) {
        expect(color, id).toMatch(/^(#[0-9a-f]{6}|accent)$/);
      }
    }
  });

  it('shows a crate instead of an unknown asset', () => {
    expect(assetFor('no-such-asset')).toBe(MISSING_ASSET);
    expect(assetFor('toString')).toBe(MISSING_ASSET);
    expect(build(MISSING_ASSET).body).toBeDefined();
  });

  it('lists the origin and licence of every asset', () => {
    const listed = [...manifest.matchAll(/^\| `([\w-]+)` \|/gm)].map(
      (match) => match[1],
    );
    expect(listed.sort()).toEqual(Object.keys(CATALOGUE).sort());
  });
});

describe('furniture arrangement', () => {
  it('furnishes every room and uses every asset', () => {
    for (const room of ROOMS) {
      expect(
        PLACEMENTS.some(({ roomId }) => roomId === room.id),
        room.id,
      ).toBe(true);
    }
    const used = new Set(PLACEMENTS.map(({ asset }) => asset));
    expect([...used].sort()).toEqual(Object.keys(CATALOGUE).sort());
  });

  it.each([
    [
      'ceo-office',
      {
        'executive-desk': 1,
        'executive-chair': 1,
        'visitor-chair': 2,
        'lit-bookcase': 2,
        'dublin-panorama': 1,
        'long-sofa': 1,
        armchair: 2,
        'marble-table': 1,
        'arc-lamp': 1,
      },
    ],
    [
      'meetings',
      {
        'conference-table': 1,
        'meeting-chair': 12,
        'presentation-screen': 1,
        'planter-dark': 2,
      },
    ],
    [
      'finance',
      {
        'finance-desk': 1,
        'finance-chair': 1,
        'visitor-chair': 2,
        'oval-table': 1,
        'dining-chair': 4,
        'finance-dashboard': 1,
        'slat-panel': 1,
        safe: 1,
        printer: 1,
      },
    ],
    [
      'cybersecurity',
      {
        'security-desk': 1,
        'security-chair': 3,
        'security-wall': 1,
        'server-rack': 2,
        'slat-panel': 1,
        'round-table': 1,
        'guest-chair': 4,
        'dark-shelf': 1,
      },
    ],
    ['ai-core', { 'server-rack': 5, 'core-column': 1, 'cable-channels': 1 }],
    [
      'operations',
      {
        'operations-desk': 1,
        'office-chair': 1,
        'operations-dashboard': 1,
        'calendar-board': 1,
        'task-board': 1,
        'filing-cabinet': 3,
      },
    ],
    [
      'development',
      {
        'developer-table': 1,
        'office-chair': 4,
        'development-dashboard': 1,
        'sprint-board': 1,
        'architecture-board': 1,
        'coffee-cabinet': 1,
        pouf: 3,
        'low-bookshelf': 2,
      },
    ],
    [
      'research',
      {
        'research-table': 1,
        'bar-stool': 4,
        'research-desk': 4,
        'office-chair': 4,
        'methodology-board': 1,
        'knowledge-board': 1,
        armchair: 1,
        'side-table': 1,
        globe: 1,
      },
    ],
    [
      'education',
      {
        'shared-workstation': 1,
        // Julia's own desk.
        desk: 1,
        'office-chair': 7,
        'digital-whiteboard': 1,
        'planning-board': 1,
        bookshelf: 1,
        'low-bookshelf': 3,
        'bean-bag': 2,
        armchair: 1,
        'round-table': 1,
      },
    ],
    [
      'languages',
      {
        'language-shelf': 4,
        'library-table': 1,
        'guest-chair': 4,
        'library-bench': 1,
        // Charlotte's own desk.
        desk: 1,
        'office-chair': 3,
        armchair: 2,
        'side-table': 1,
        globe: 1,
        'world-map': 1,
        'clock-panel': 1,
      },
    ],
    ['innovation-lab', { workbench: 2, 'tool-board': 1, 'idea-board': 1 }],
    [
      'collaboration',
      {
        'tree-bench': 1,
        'long-sofa': 1,
        armchair: 2,
        'drum-table': 1,
        'high-table': 1,
        'bar-stool': 6,
        'mobile-display': 1,
        'mobile-whiteboard': 1,
        'planter-box': 2,
        'string-lights': 1,
        'phone-booth': 2,
        'plant-tall': 0,
        'plant-bush': 0,
      },
    ],
    [
      'cafe',
      {
        'kitchen-island': 1,
        'bar-stool': 4,
        'kitchen-run': 1,
        'espresso-machine': 1,
        fridge: 1,
        microwave: 1,
        'round-table': 5,
        banquette: 1,
      },
    ],
    [
      'lounge-games',
      {
        'table-tennis': 1,
        foosball: 1,
        'glass-partition': 1,
        'media-wall': 1,
        sofa: 2,
        'bean-bag': 3,
        'wall-mural': 1,
      },
    ],
    [
      'reception',
      { 'feature-wall': 1, 'reception-desk': 1, 'long-sofa': 1, armchair: 2 },
    ],
  ] as const)('furnishes %s as approved', (room, items) => {
    for (const [asset, count] of Object.entries(items)) {
      expect(inRoom(room, asset as AssetId), asset).toBe(count);
    }
  });

  it('seats three people on each long side of the shared workstation', () => {
    const table = PLACEMENTS.find(
      ({ asset }) => asset === 'shared-workstation',
    )!;
    const area = placedFootprint(table)!;
    const chairs = PLACEMENTS.filter(
      ({ asset, roomId, x }) =>
        asset === 'office-chair' &&
        roomId === 'education' &&
        x > area.x &&
        x < area.x + area.width,
    );
    const north = chairs.filter(({ z, turn }) => z < table.z && turn === 0);
    const south = chairs.filter(({ z, turn }) => z > table.z && turn === 2);
    expect([north.length, south.length]).toEqual([3, 3]);
  });

  it('hangs items only on walls that stay high from inside, never on windows', () => {
    const mounted = PLACEMENTS.filter(
      ({ asset, wall }) => wall && !assetFor(asset).footprint,
    );
    expect(mounted.length).toBeGreaterThan(0);
    for (const item of mounted) {
      const room = ROOMS.find(({ id }) => id === item.roomId)!;
      const wall = item.wall!;
      const alongX = wall === 'north' || wall === 'south';
      const bounds = boundsOf(assetFor(item.asset), ['body', 'accent', 'glow']);
      const half = Math.max(-bounds.min.x, bounds.max.x);
      const middle = alongX ? item.x : item.z;
      const run = WALLS.find(
        (candidate) =>
          candidate.axis === (alongX ? 'x' : 'z') &&
          Math.abs(candidate.at - (alongX ? item.z : item.x)) < 0.2 &&
          candidate.from <= middle - half &&
          candidate.to >= middle + half,
      );
      // Boards may hang on a glass front, as in many real offices.
      expect(['solid', 'glass'], describeItem(item)).toContain(run?.kind);
      expect(roomBeside(run!, OPPOSITE[wall])?.id).toBe(room.id);
      expect(isLowered(run!, OPPOSITE[wall]), describeItem(item)).toBe(false);
      expect(item.y + bounds.max.y, describeItem(item)).toBeLessThan(
        WALL_HEIGHT,
      );
    }
  });

  it('stands items that leave with their wall right in front of it', () => {
    for (const { placement, area } of onFloor) {
      if (!placement.wall) continue;
      const room = ROOMS.find(({ id }) => id === placement.roomId)!;
      const gap = {
        north: area.z - room.z,
        west: area.x - room.x,
        south: room.z + room.depth - area.z - area.depth,
        east: room.x + room.width - area.x - area.width,
      }[placement.wall];
      expect(gap, describeItem(placement)).toBeLessThan(0.3);
    }
  });

  it('gives each reserved workstation one chair and a share of a desk', () => {
    for (const room of ROOMS) {
      for (const area of room.workstations ?? []) {
        const chairs = onFloor.filter(
          ({ placement, area: item }) =>
            placement.asset === 'office-chair' &&
            item.x >= area.x - GAP &&
            item.z >= area.z - GAP &&
            item.x + item.width <= area.x + area.width + GAP &&
            item.z + item.depth <= area.z + area.depth + GAP,
        );
        expect(chairs, room.id).toHaveLength(1);
        expect(
          onFloor.some(
            ({ placement, area: item }) =>
              /^(developer-table|research-desk)$/.test(placement.asset) &&
              overlaps(area, item),
          ),
        ).toBe(true);
      }
    }
  });

  it('keeps items inside their rooms and clear of walls', () => {
    const problems = onFloor.filter(({ placement, area }) => {
      const room = ROOMS.find(({ id }) => id === placement.roomId)!;
      return (
        area.x < room.x ||
        area.z < room.z ||
        area.x + area.width > room.x + room.width ||
        area.z + area.depth > room.z + room.depth ||
        walls.some((wall) => overlaps(wall, area))
      );
    });
    expect(problems.map(({ placement }) => describeItem(placement))).toEqual(
      [],
    );
  });

  it('keeps items apart from each other', () => {
    const problems = onFloor.flatMap((item, index) =>
      onFloor
        .slice(index + 1)
        .filter((other) => overlaps(item.area, other.area))
        .map(
          (other) =>
            `${describeItem(item.placement)} / ${describeItem(other.placement)}`,
        ),
    );
    expect(problems).toEqual([]);
  });

  it('rests raised items on other furniture', () => {
    for (const item of PLACEMENTS.filter(({ y, wall }) => y > 0 && !wall)) {
      const area = placedFootprint(item)!;
      const support = onFloor.find(
        ({ area: base }) =>
          area.x >= base.x &&
          area.z >= base.z &&
          area.x + area.width <= base.x + base.width &&
          area.z + area.depth <= base.z + base.depth,
      );
      expect(support, describeItem(item)).toBeDefined();
    }
  });

  it('keeps entrances and marked routes clear', () => {
    const clear = [
      ...ROOMS.flatMap((room) =>
        room.entrances.map(({ side, x, width }): Rect => {
          const edge = sideZ(room, side);
          const depth = 1.2;
          return {
            x: x - width / 2,
            z: side === 'south' ? edge - depth : edge,
            width,
            depth,
          };
        }),
      ),
      ...ROUTES.map(({ from, to }) => ({
        x: Math.min(from[0], to[0]) - 0.7,
        z: Math.min(from[1], to[1]) - 0.7,
        width: Math.abs(to[0] - from[0]) + 1.4,
        depth: Math.abs(to[1] - from[1]) + 1.4,
      })),
    ];
    const problems = onFloor.filter(({ area }) =>
      clear.some((zone) => overlaps(zone, area)),
    );
    expect(problems.map(({ placement }) => describeItem(placement))).toEqual(
      [],
    );
  });

  it('lets a person walk from the main entrance to every seat', () => {
    const step = 0.1;
    const radius = 0.25;
    const columns = Math.round(OFFICE_WIDTH / step);
    const rows = Math.round(OFFICE_DEPTH / step);
    const blocked = new Uint8Array((columns + 1) * (rows + 1));
    for (const area of [...walls, ...onFloor.map((item) => item.area)]) {
      const from = Math.ceil((area.x - radius) / step);
      const to = Math.floor((area.x + area.width + radius) / step);
      const top = Math.ceil((area.z - radius) / step);
      const bottom = Math.floor((area.z + area.depth + radius) / step);
      for (let row = Math.max(top, 0); row <= Math.min(bottom, rows); row++) {
        for (
          let column = Math.max(from, 0);
          column <= Math.min(to, columns);
          column++
        ) {
          blocked[row * (columns + 1) + column] = 1;
        }
      }
    }
    const reached = new Uint8Array(blocked.length);
    const queue: [number, number][] = [[160, 305]];
    while (queue.length > 0) {
      const [column, row] = queue.pop()!;
      const index = row * (columns + 1) + column;
      if (column < 0 || row < 0 || column > columns || row > rows) continue;
      if (blocked[index] || reached[index]) continue;
      reached[index] = 1;
      queue.push(
        [column + 1, row],
        [column - 1, row],
        [column, row + 1],
        [column, row - 1],
      );
    }
    const unreachable = onFloor.filter(({ placement, area }) => {
      if (!assetFor(placement.asset).seat) return false;
      const reach = radius + 0.15;
      for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
          if (!reached[row * (columns + 1) + column]) continue;
          const x = column * step;
          const z = row * step;
          if (
            x > area.x - reach &&
            x < area.x + area.width + reach &&
            z > area.z - reach &&
            z < area.z + area.depth + reach
          ) {
            return false;
          }
        }
      }
      return true;
    });
    expect(unreachable.map(({ placement }) => describeItem(placement))).toEqual(
      [],
    );
  });
});

describe('world clocks and map', () => {
  it('shows the local time in every city, including summer time', () => {
    const hours = (iso: string) =>
      CLOCKS.map(({ city, timeZone }) => {
        const { hour } = clockHands(new Date(iso), timeZone);
        return [city, Math.round((hour / (Math.PI * 2)) * 12 * 100) / 100];
      });
    expect(hours('2026-01-15T12:30:00Z')).toEqual([
      ['Dublin', 0.5],
      ['Paris', 1.5],
      ['Prague', 1.5],
      ['São Paulo', 9.5],
      ['Tokyo', 9.5],
    ]);
    expect(hours('2026-07-15T12:00:00Z')).toEqual([
      ['Dublin', 1],
      ['Paris', 2],
      ['Prague', 2],
      ['São Paulo', 9],
      ['Tokyo', 9],
    ]);
  });

  it('points the minute hand clockwise from twelve', () => {
    const { minute } = clockHands(new Date('2026-01-15T12:15:00Z'), 'UTC');
    expect(minute).toBeCloseTo(Math.PI / 2);
  });

  it('puts the Dublin marker on Ireland', () => {
    const nearest = LAND_CELLS.find(
      ({ column, row }) =>
        column === Math.round(DUBLIN.column) && row === Math.round(DUBLIN.row),
    );
    expect(nearest).toBeDefined();
  });

  it('keeps the map cells unique and inside the grid', () => {
    const keys = LAND_CELLS.map(({ column, row }) => `${column},${row}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { column, row } of LAND_CELLS) {
      expect(column).toBeGreaterThanOrEqual(0);
      expect(column).toBeLessThan(MAP_COLUMNS);
      expect(row).toBeLessThan(MAP_ROWS);
    }
  });
});

describe('joined furniture', () => {
  it('keeps every item where it was placed', () => {
    const [item] = PLACEMENTS.filter(({ asset }) => asset === 'finance-desk');
    const area = placedFootprint(item!)!;
    const body = createFurnitureBuilder('full')([item!]).joined.find(
      ({ finish }) => finish === 'body',
    )!.geometry;
    body.computeBoundingBox();
    const { min, max } = body.boundingBox!;
    expect(min.x).toBeGreaterThan(area.x - 0.06);
    expect(max.x).toBeLessThan(area.x + area.width + 0.06);
    expect(min.z).toBeGreaterThan(area.z - 0.06);
    expect(max.z).toBeLessThan(area.z + area.depth + 0.06);
  });

  it('uses every screen and board picture once', () => {
    for (const id of Object.keys(DISPLAY_SIZES)) {
      expect(
        PLACEMENTS.filter(({ asset }) => asset === id),
        id,
      ).toHaveLength(1);
    }
  });

  it('leaves out only faces that no camera position can see', () => {
    expect(canBeSeen({ up: -1, sideways: 0 })).toBe(false);
    expect(canBeSeen({ up: 1, sideways: 0 })).toBe(true);
    expect(canBeSeen({ up: 0, sideways: 1 })).toBe(true);
    // Slightly overhanging faces are visible in a low view.
    expect(canBeSeen({ up: -1, sideways: 1 })).toBe(true);
  });

  it.each(['full', 'simple'] as const)(
    'draws every item once with %s detail',
    (detail) => {
      const make = createAssetBuilder(detail);
      const expected = PLACEMENTS.reduce(
        (sum, { asset }) =>
          sum +
          Object.values(make(assetFor(asset))).reduce(
            (part, { index }) => part + index.length / 3,
            0,
          ),
        0,
      );
      const { joined, repeated } = createFurnitureBuilder(detail)(PLACEMENTS);
      const drawn =
        joined.reduce(
          (sum, { geometry }) => sum + geometry.index!.count / 3,
          0,
        ) +
        repeated.reduce(
          (sum, { geometry, placements }) =>
            sum + (geometry.index!.count / 3) * placements.length,
          0,
        );
      expect(drawn).toBe(expected);
      // Limits that keep integrated graphics fast.
      expect(drawn).toBeLessThan(detail === 'full' ? 310_000 : 140_000);
      expect(joined.length + repeated.length).toBeLessThan(25);
    },
  );
});
