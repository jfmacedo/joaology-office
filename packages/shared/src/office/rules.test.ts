import { describe, expect, it } from 'vitest';
import { BODY_RADIUS, furnishedSpace } from './floor.ts';
import { factsOf, FURNITURE, type AssetId } from './furniture.ts';
import { ROOMS, type Room } from './layout.ts';
import { MEETING_SEATS } from './meetingSeats.ts';
import { Pathfinder } from './pathfinder.ts';
import { PLACEMENTS, type Placement } from './placements.ts';
import {
  AVAILABLE_ASSETS,
  checkItem,
  checkLayout,
  FIXED_ITEMS,
  fixedReason,
  isLayout,
  MOST_ITEMS,
  OFFICE_PLAN,
  STANDARD_LAYOUT,
  type LayoutItem,
  type OfficePlan,
} from './rules.ts';
import { buildWalls } from './walls.ts';
import { WORKSTATIONS } from './workstations.ts';

const item = (
  asset: AssetId,
  roomId: string,
  x: number,
  z: number,
  change: Partial<LayoutItem> = {},
): LayoutItem => ({
  id: 'new-1',
  asset,
  roomId,
  x,
  z,
  turn: 0,
  accent: '#24513b',
  ...change,
});
/** The rules broken by adding this to the approved office. */
const adding = (...items: LayoutItem[]) =>
  checkLayout([...STANDARD_LAYOUT, ...items]).problems;
const rulesOf = (problems: readonly { rule: string }[]) => [
  ...new Set(problems.map(({ rule }) => rule)),
];
const room = (id: string) => ROOMS.find((candidate) => candidate.id === id)!;

describe('the approved office', () => {
  it('fulfils every rule', () => {
    expect(checkLayout(STANDARD_LAYOUT).problems).toEqual([]);
  });

  it('has one pair of rugs that already overlaps', () => {
    expect(checkLayout(STANDARD_LAYOUT).warnings).toHaveLength(1);
  });

  it('is divided into movable and fixed items without losing any', () => {
    const ids = [...STANDARD_LAYOUT, ...FIXED_ITEMS].map(({ id }) => id);
    expect(ids.toSorted()).toEqual(PLACEMENTS.map(({ id }) => id).toSorted());
    expect(new Set(ids).size).toBe(315);
  });

  it('can be saved and read back unchanged', () => {
    const read: unknown = JSON.parse(JSON.stringify(STANDARD_LAYOUT));
    expect(isLayout(read)).toBe(true);
    expect(read).toEqual(STANDARD_LAYOUT);
  });

  it('stays valid when everything movable is removed', () => {
    expect(checkLayout([]).problems).toEqual([]);
  });
});

describe('fixed furniture', () => {
  const reasons = (reason: string) =>
    FIXED_ITEMS.filter((entry) => fixedReason(entry) === reason);

  it('includes the chair and the desk of every workstation', () => {
    const fixed = reasons('workstation');
    for (const { roomId, x, z } of WORKSTATIONS) {
      const chair = fixed.filter(
        (entry) =>
          factsOf(entry.asset).seat &&
          Math.hypot(entry.x - x, entry.z - z) < 0.01,
      );
      expect(chair, `${roomId} ${x}`).toHaveLength(1);
    }
    // Four people share the developer table. All others have their own desk.
    const desks = fixed.filter(({ asset }) => !factsOf(asset).seat);
    expect(desks).toHaveLength(11);
    expect(fixed).toHaveLength(14 + 11);
  });

  it('includes the conference table and every chair used in meetings', () => {
    const fixed = reasons('meeting');
    expect(fixed).toHaveLength(MEETING_SEATS.length + 1);
    for (const { x, z } of MEETING_SEATS) {
      expect(fixed.some((entry) => entry.x === x && entry.z === z)).toBe(true);
    }
  });

  it('includes what hangs on walls, stands on furniture or supports it', () => {
    for (const entry of PLACEMENTS.filter(({ y, wall }) => wall || y > 0)) {
      expect(fixedReason(entry), entry.id).toBe('installed');
    }
    expect(reasons('support').map(({ id }) => id)).toEqual([
      'finance-credenza-1',
      'operations-low-cabinet-1',
      'innovation-lab-low-cabinet-1',
      'reception-reception-desk-1',
    ]);
  });

  it('follows a workstation that is configured elsewhere', () => {
    const chair = PLACEMENTS.find(
      ({ id }) => id === 'reception-office-chair-1',
    )!;
    expect(fixedReason(chair)).toBeUndefined();
    const workstation = {
      ...WORKSTATIONS[0]!,
      id: 'reception-1',
      roomId: 'reception',
      x: chair.x,
      z: chair.z,
    };
    expect(fixedReason(chair, PLACEMENTS, [workstation])).toBe('workstation');
  });
});

describe('available furniture', () => {
  it('offers everything that is not fixed', () => {
    const fixed = Object.keys(FURNITURE).filter((id) => factsOf(id).fixed);
    expect(AVAILABLE_ASSETS.length + fixed.length).toBe(110);
    expect(AVAILABLE_ASSETS).toHaveLength(70);
  });

  it('knows nothing about prices, currencies or locks', () => {
    const known = ['fixed', 'footprint', 'name', 'rug', 'seat'];
    for (const [id, facts] of Object.entries(FURNITURE)) {
      for (const key of Object.keys(facts)) expect(known, id).toContain(key);
    }
  });

  it('gives every offered asset a size, so that it can be placed', () => {
    for (const id of AVAILABLE_ASSETS) {
      const { footprint, rug } = factsOf(id);
      expect(footprint ?? rug, id).toBeTruthy();
    }
  });
});

describe('placing furniture', () => {
  it('accepts free floor', () => {
    expect(adding(item('pouf', 'collaboration', 30, 29.5))).toEqual([]);
  });

  it('accepts items that touch without overlapping', () => {
    const first = item('stool', 'collaboration', 30, 29.5);
    const second = { ...first, id: 'new-2', x: 30.42 };
    expect(adding(first, second)).toEqual([]);
  });

  it('turns the area with the item', () => {
    // 1.8 m wide, beside the east wall of Operations.
    const shelf = item('low-bookshelf', 'operations', 13.6, 14.3, { turn: 1 });
    expect(rulesOf(adding(shelf))).not.toContain('outside-room');
    expect(rulesOf(adding({ ...shelf, turn: 0 }))).toContain('outside-room');
  });

  it('rejects an item in a doorway', () => {
    for (const { id, entrances, z, depth } of ROOMS) {
      for (const { side, x } of entrances) {
        const inside = side === 'north' ? z + 0.6 : z + depth - 0.6;
        const found = adding(item('stool', id, x, inside));
        expect(rulesOf(found), id).toContain('blocks-entrance');
      }
    }
  });

  it('rejects an item on a marked route, in the middle of Reception', () => {
    const found = adding(item('stool', 'reception', 16, 27.5));
    expect(found).toEqual([{ rule: 'blocks-route', items: ['new-1'] }]);
  });

  it('rejects an item outside its room, in a corridor or a wall', () => {
    expect(rulesOf(adding(item('stool', 'finance', 24, 8)))).toContain(
      'outside-room',
    );
    const { x, z } = room('finance');
    expect(
      rulesOf(adding(item('stool', 'finance', x + 0.22, z + 2))),
    ).toContain('touches-wall');
  });

  it('rejects overlaps with movable and with fixed items, and names both', () => {
    for (const id of ['cafe-round-table-1', 'ceo-office-executive-desk-1']) {
      const { roomId, x, z } = PLACEMENTS.find((entry) => entry.id === id)!;
      expect(adding(item('stool', roomId, x, z))).toContainEqual({
        rule: 'overlaps',
        items: id.startsWith('cafe') ? [id, 'new-1'] : ['new-1', id],
      });
    }
  });

  it('only warns about rugs, which furniture may stand on', () => {
    const rug = item('rug', 'meetings', 5.1, 3.1);
    const { problems, warnings } = checkLayout([...STANDARD_LAYOUT, rug]);
    expect(problems).toEqual([]);
    expect(warnings).toContainEqual({
      rule: 'rugs-overlap',
      items: ['meetings-rug-large-1', 'new-1'],
    });
  });

  it('keeps rugs inside their room', () => {
    expect(rulesOf(adding(item('rug', 'meetings', 1, 3)))).toContain(
      'outside-room',
    );
  });
});

describe('checking one item while it moves', () => {
  it('agrees with the full check, apart from what can be reached', () => {
    const others = STANDARD_LAYOUT;
    for (const asset of ['stool', 'long-sofa', 'rug-round'] as const) {
      for (let x = 0.5; x < 39; x += 4.7) {
        for (let z = 0.5; z < 31; z += 3.55) {
          const inside = ROOMS.find(
            (one) =>
              x >= one.x &&
              x <= one.x + one.width &&
              z >= one.z &&
              z <= one.z + one.depth,
          );
          const moved = item(asset, inside?.id ?? 'cafe', x, z);
          const quick = checkItem(moved, others);
          const full = checkLayout([moved, ...others]);
          expect(quick.problems, `${asset} ${x} ${z}`).toEqual(
            full.problems.filter(({ rule }) => !rule.endsWith('unreachable')),
          );
          expect(quick.warnings).toEqual(
            full.warnings.filter(({ items }) => items.includes('new-1')),
          );
        }
      }
    }
  });
});

describe('reaching places', () => {
  it('rejects furniture that closes off a workstation', () => {
    const place = WORKSTATIONS.find(({ id }) => id === 'finance-1')!;
    const found = adding(
      item('stool', 'finance', place.standing.x, place.standing.z),
    );
    expect(found).toContainEqual({
      rule: 'place-unreachable',
      items: [],
      target: 'finance-1',
    });
  });

  it('rejects a row that separates a part of a room', () => {
    // From wall to wall through the CEO office, behind the entrance.
    const row = [10.97, 12.87, 14.77, 16.67, 18.03].map((x, index) =>
      item('low-bookshelf', 'ceo-office', x, 5.45, { id: `row-${index}` }),
    );
    const plan: OfficePlan = { ...OFFICE_PLAN, routes: [] };
    const { problems } = checkLayout(row, plan);
    expect(problems).toContainEqual({
      rule: 'place-unreachable',
      items: [],
      target: 'ceo-office-1',
    });
    expect(problems).toContainEqual({
      rule: 'seat-unreachable',
      items: ['ceo-office-executive-chair-1'],
    });
  });

  it('finds in one pass exactly what single routes find', () => {
    // A row across Finance, so that there is something to rule out.
    const row = [19.97, 21.8, 23.63, 25.03].map((x) => ({
      ...item('low-bookshelf', 'finance', x, 5.3),
    }));
    const space = furnishedSpace(OFFICE_PLAN, [...FIXED_ITEMS, ...row]);
    const pathfinder = new Pathfinder(space);
    const reachable = pathfinder.reachableFrom(OFFICE_PLAN.start);
    let closedOff = 0;
    for (let x = 19.35; x < 26; x += 0.65) {
      for (let z = 0.45; z < 9; z += 0.65) {
        const point = { x, z };
        const route = pathfinder.findRoute(OFFICE_PLAN.start, point);
        expect(reachable.includes(point), `${x}, ${z}`).toBe(route !== null);
        if (!route && space.isFree(point)) closedOff += 1;
      }
    }
    expect(closedOff).toBeGreaterThan(10);
    expect(space.radius).toBe(BODY_RADIUS);
  });
});

describe('data from outside', () => {
  const good = item('stool', 'cafe', 2.35, 27.05);

  it('accepts a correct list', () => {
    expect(isLayout([good])).toBe(true);
    expect(
      isLayout([{ ...good, id: '0f8b2c1e-5a4d-4c7b-9e3f-1a2b3c4d5e6f' }]),
    ).toBe(true);
    expect(isLayout([])).toBe(true);
  });

  it.each([
    ['an unknown asset', { asset: 'gold-throne' }],
    ['a name every object has', { asset: 'constructor' }],
    ['a fixed asset', { asset: 'feature-wall' }],
    ['a position that is no number', { x: Number.NaN }],
    ['an endless position', { z: Number.POSITIVE_INFINITY }],
    ['a position as text', { x: '2' }],
    ['a negative position', { x: -1 }],
    ['a position far away', { x: 1e9 }],
    ['parts of a centimetre', { x: 2.355 }],
    ['another angle', { turn: 0.5 }],
    ['a fifth turn', { turn: 4 }],
    ['a colour with more in it', { accent: '#24513b;url(x)' }],
    ['an ID with other characters', { id: '../secret' }],
    ['a very long ID', { id: 'a'.repeat(81) }],
    ['a height', { y: 1 }],
    ['a missing field', { roomId: undefined }],
  ])('rejects %s', (_, change) => {
    expect(isLayout([{ ...good, ...change }])).toBe(false);
  });

  it.each([null, undefined, {}, 'items', [null], [[]]])(
    'rejects %j instead of a list of items',
    (value) => {
      expect(isLayout(value)).toBe(false);
    },
  );

  it('limits the number of items, including the fixed ones', () => {
    const many = Array.from({ length: MOST_ITEMS + 1 }, () => good);
    expect(isLayout(many)).toBe(false);
    const rugs = Array.from(
      { length: MOST_ITEMS - FIXED_ITEMS.length },
      (_, i) => item('rug-round', 'cafe', 5, 27, { id: `rug-${i}` }),
    );
    expect(checkLayout(rugs).problems).toEqual([]);
    const oneMore = item('rug-round', 'cafe', 5, 27);
    expect(rulesOf(checkLayout([...rugs, oneMore]).problems)).toEqual([
      'too-many-items',
    ]);
  });

  it('rejects a repeated ID, also that of a fixed item', () => {
    const twice = [good, { ...good, x: 6.5, z: 29.5 }];
    expect(rulesOf(checkLayout(twice).problems)).toContain('repeated-id');
    const taken = { ...good, id: FIXED_ITEMS[0]!.id };
    expect(rulesOf(checkLayout([taken]).problems)).toContain('repeated-id');
  });

  it('rejects an unknown room', () => {
    const lost = { ...good, roomId: 'garden' };
    expect(rulesOf(checkLayout([lost]).problems)).toContain('unknown-room');
  });
});

describe('an office with a new room', () => {
  // As P22 may add it: east of the building, entered from the north corridor.
  const extra: Room = {
    ...room('finance'),
    id: 'studio',
    x: 39,
    z: 0,
    width: 6,
    depth: 7,
    entrances: [{ side: 'south', x: 42, width: 2 }],
    windows: {},
  };
  const rooms = [...ROOMS, extra];
  const desk: Placement = {
    ...item('desk', 'studio', 42, 2, { id: 'studio-desk-1' }),
    y: 0,
  };
  const plan: OfficePlan = {
    ...OFFICE_PLAN,
    width: 45,
    rooms,
    walls: buildWalls(rooms, 45, OFFICE_PLAN.depth),
    targets: [
      ...OFFICE_PLAN.targets,
      {
        id: 'studio-1',
        kind: 'workstation',
        roomId: 'studio',
        spots: [{ x: 43.5, z: 3.2, heading: 0 }],
      },
    ],
    fixed: [...FIXED_ITEMS, desk],
  };

  it('is checked by the same rules', () => {
    expect(checkLayout(STANDARD_LAYOUT, plan).problems).toEqual([]);
    const stool = item('stool', 'studio', 40, 5);
    expect(checkLayout([...STANDARD_LAYOUT, stool], plan).problems).toEqual([]);
    expect(rulesOf(adding(stool))).toContain('unknown-room');
  });

  it('protects its entrance and its workstation', () => {
    const inDoor = item('stool', 'studio', 42, 6.4);
    const onPlace = item('stool', 'studio', 43.5, 3.2);
    expect(rulesOf(checkLayout([inDoor], plan).problems)).toContain(
      'blocks-entrance',
    );
    expect(checkLayout([onPlace], plan).problems).toContainEqual({
      rule: 'place-unreachable',
      items: [],
      target: 'studio-1',
    });
  });
});
