// What an office layout must fulfil. The browser and the backend use the same
// rules, so that a preview never promises what the backend then refuses.

import {
  BODY_RADIUS,
  EDGE_MARGIN,
  furnishedSpace,
  type Floor,
} from './floor.ts';
import { factsOf, FURNITURE, isAssetId, type AssetId } from './furniture.ts';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  ROUTES,
  sideZ,
  type Rect,
  type Room,
  type Route,
} from './layout.ts';
import { Pathfinder } from './pathfinder.ts';
import {
  placedArea,
  placedFootprint,
  PLACEMENTS,
  type Placement,
} from './placements.ts';
import { distanceToRect, type FloorPoint } from './space.ts';
import { NAVIGATION_TARGETS, type NavigationTarget } from './targets.ts';
import { footprint, WALLS } from './walls.ts';
import { WORKSTATIONS, type Workstation } from './workstations.ts';

/** Furniture that the CEO can place, in office coordinates and metres. */
export type LayoutItem = Omit<Placement, 'y' | 'wall'>;

/** Why an item of the approved office can't be moved. */
export type FixedReason =
  /** Part of the building, or of one place in it, such as a screen. */
  | 'installed'
  /** Something else stands on it. */
  | 'support'
  /** The desk or chair of a workstation. */
  | 'workstation'
  /** Meetings use this table and its chairs. */
  | 'meeting';

export type Rule =
  | 'too-many-items'
  | 'repeated-id'
  | 'unknown-room'
  | 'outside-room'
  | 'touches-wall'
  | 'overlaps'
  | 'blocks-entrance'
  | 'blocks-route'
  | 'seat-unreachable'
  | 'place-unreachable'
  /** Only a warning: the approved office has two such rugs. */
  | 'rugs-overlap';

export interface Finding {
  rule: Rule;
  /** The items concerned, which may include fixed ones. */
  items: readonly string[];
  /** The workstation or room with a place that nobody can reach. */
  target?: string;
}

export interface LayoutCheck {
  /** Each one prevents saving. */
  problems: readonly Finding[];
  warnings: readonly Finding[];
}

/** Everything a layout is checked against. A larger office is another plan. */
export interface OfficePlan extends Floor {
  rooms: readonly Room[];
  routes: readonly Route[];
  /** Where people come in. Everything must be reachable from here. */
  start: FloorPoint;
  /** Workstations and meeting points that must stay reachable. */
  targets: readonly NavigationTarget[];
  /** Furniture that no layout can change. */
  fixed: readonly Placement[];
}

/** Including the fixed furniture. The approved office has 315 items. */
export const MOST_ITEMS = 450;

/** Free floor behind every entrance, in metres. */
const ENTRANCE_DEPTH = 1.2;
/** Half the width of a marked route, in metres. */
const ROUTE_REACH = 0.7;
/** Someone this far from a seat, beyond their own body, can sit down. */
const SEAT_REACH = 0.15;
/** Lets items touch without counting as overlapping. */
const TOUCHING = 1e-6;

const overlap = (a: Rect, b: Rect) =>
  a.x + TOUCHING < b.x + b.width &&
  b.x + TOUCHING < a.x + a.width &&
  a.z + TOUCHING < b.z + b.depth &&
  b.z + TOUCHING < a.z + a.depth;

const isWithin = (inner: Rect, outer: Rect) =>
  inner.x >= outer.x - TOUCHING &&
  inner.z >= outer.z - TOUCHING &&
  inner.x + inner.width <= outer.x + outer.width + TOUCHING &&
  inner.z + inner.depth <= outer.z + outer.depth + TOUCHING;

/** Whether a workstation's seat is here, or its keyboard lies on this desk. */
function belongsTo(workstation: Workstation, item: Placement): boolean {
  if (item.roomId !== workstation.roomId) return false;
  const area = placedFootprint(item);
  if (!area) return false;
  const { x, z, turn, keyboard } = workstation;
  const angle = (turn * Math.PI) / 2;
  const hands = {
    x: x + Math.sin(angle) * keyboard,
    z: z + Math.cos(angle) * keyboard,
  };
  return (
    distanceToRect(hands, area) === 0 || distanceToRect({ x, z }, area) === 0
  );
}

/** Why an item can't be moved, or undefined if it can. */
export function fixedReason(
  item: Placement,
  items: readonly Placement[] = PLACEMENTS,
  workstations: readonly Workstation[] = WORKSTATIONS,
): FixedReason | undefined {
  if (factsOf(item.asset).fixed) return 'installed';
  if (workstations.some((place) => belongsTo(place, item))) {
    return 'workstation';
  }
  if (
    item.roomId === 'meetings' &&
    (item.asset === 'conference-table' || item.asset === 'meeting-chair')
  ) {
    return 'meeting';
  }
  const area = placedFootprint(item);
  const isSupport = items.some((other) => {
    const above = other.y > 0 && placedFootprint(other);
    return above && area && isWithin(above, area);
  });
  return isSupport ? 'support' : undefined;
}

export const FIXED_ITEMS: readonly Placement[] = PLACEMENTS.filter((item) =>
  fixedReason(item),
);

/** The furniture of the approved office that the CEO can change. */
export const STANDARD_LAYOUT: readonly LayoutItem[] = PLACEMENTS.filter(
  (item) => !fixedReason(item),
).map(({ id, asset, roomId, x, z, turn, accent }) => ({
  id,
  asset,
  roomId,
  x,
  z,
  turn,
  accent,
}));

export const OFFICE_PLAN: OfficePlan = {
  width: OFFICE_WIDTH,
  depth: OFFICE_DEPTH,
  rooms: ROOMS,
  walls: WALLS,
  routes: ROUTES,
  // Just inside the main entrance.
  start: { x: 16, z: OFFICE_DEPTH - EDGE_MARGIN },
  targets: NAVIGATION_TARGETS,
  fixed: FIXED_ITEMS,
};

/** What Build Mode offers: everything that is not fixed, without exception. */
export const AVAILABLE_ASSETS = (
  Object.keys(FURNITURE) as readonly AssetId[]
).filter((id) => !factsOf(id).fixed);

const ID = /^[a-z0-9-]{1,80}$/;
const COLOUR = /^#[0-9a-f]{6}$/;
const FIELDS = ['accent', 'asset', 'id', 'roomId', 'turn', 'x', 'z'].join();
/** Far beyond any office, so that calculations stay exact. */
const FURTHEST = 1_000;

/** Whole centimetres, allowing for how computers store decimals. */
const isPosition = (value: unknown): value is number =>
  typeof value === 'number' &&
  value >= 0 &&
  value <= FURTHEST &&
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const isText = (value: unknown, form: RegExp): value is string =>
  typeof value === 'string' && form.test(value);

function isLayoutItem(value: unknown): value is LayoutItem {
  if (typeof value !== 'object' || value === null) return false;
  if (Object.keys(value).sort().join() !== FIELDS) return false;
  const { id, asset, roomId, x, z, turn, accent } = value as Partial<
    Record<keyof LayoutItem, unknown>
  >;
  return (
    isText(id, ID) &&
    isText(asset, ID) &&
    isAssetId(asset) &&
    !factsOf(asset).fixed &&
    isText(roomId, ID) &&
    isPosition(x) &&
    isPosition(z) &&
    [0, 1, 2, 3].includes(turn as number) &&
    isText(accent, COLOUR)
  );
}

/** Validates the form of untrusted data. The rules are checked separately. */
export const isLayout = (value: unknown): value is readonly LayoutItem[] =>
  Array.isArray(value) &&
  value.length <= MOST_ITEMS &&
  value.every(isLayoutItem);

/** Floor that must stay free behind each entrance. */
const entranceAreas = (rooms: readonly Room[]): Rect[] =>
  rooms.flatMap((room) =>
    room.entrances.map(({ side, x, width }) => {
      const edge = sideZ(room, side);
      return {
        x: x - width / 2,
        z: side === 'south' ? edge - ENTRANCE_DEPTH : edge,
        width,
        depth: ENTRANCE_DEPTH,
      };
    }),
  );

const routeAreas = (routes: readonly Route[]): Rect[] =>
  routes.map(({ from, to }) => ({
    x: Math.min(from[0], to[0]) - ROUTE_REACH,
    z: Math.min(from[1], to[1]) - ROUTE_REACH,
    width: Math.abs(to[0] - from[0]) + 2 * ROUTE_REACH,
    depth: Math.abs(to[1] - from[1]) + 2 * ROUTE_REACH,
  }));

/** Every pair of overlapping areas in which at least one item can move. */
function overlappingPairs(
  movable: readonly { id: string; area: Rect }[],
  fixed: readonly { id: string; area: Rect }[],
): (readonly [string, string])[] {
  return movable.flatMap((item, index) =>
    [...movable.slice(index + 1), ...fixed]
      .filter((other) => overlap(item.area, other.area))
      .map((other) => [item.id, other.id] as const),
  );
}

/** Checks movable furniture together with everything fixed in the office. */
export function checkLayout(
  items: readonly LayoutItem[],
  plan: OfficePlan = OFFICE_PLAN,
): LayoutCheck {
  const problems: Finding[] = [];
  const all = [...items, ...plan.fixed];
  if (all.length > MOST_ITEMS) {
    problems.push({ rule: 'too-many-items', items: [] });
  }
  const seen = new Set(plan.fixed.map(({ id }) => id));
  for (const { id } of items) {
    if (seen.has(id)) problems.push({ rule: 'repeated-id', items: [id] });
    seen.add(id);
  }

  const walls = plan.walls.map((run) => footprint(run));
  const entrances = entranceAreas(plan.rooms);
  const routes = routeAreas(plan.routes);
  const standing: { id: string; area: Rect }[] = [];
  const rugs: { id: string; area: Rect }[] = [];
  for (const item of items) {
    const report = (rule: Rule) => problems.push({ rule, items: [item.id] });
    const { rug, footprint: blocked } = factsOf(item.asset);
    const size = blocked ?? rug;
    const room = plan.rooms.find(({ id }) => id === item.roomId);
    if (!room) report('unknown-room');
    if (!size) continue;
    const area = placedArea(item, size);
    if (room && !isWithin(area, room)) report('outside-room');
    if (!blocked) {
      rugs.push({ id: item.id, area });
      continue;
    }
    standing.push({ id: item.id, area });
    if (walls.some((wall) => overlap(wall, area))) report('touches-wall');
    if (entrances.some((zone) => overlap(zone, area))) {
      report('blocks-entrance');
    }
    if (routes.some((zone) => overlap(zone, area))) report('blocks-route');
  }
  const fixedStanding = plan.fixed.flatMap((item) => {
    const area = item.y === 0 && placedFootprint(item);
    return area ? [{ id: item.id, area }] : [];
  });
  for (const pair of overlappingPairs(standing, fixedStanding)) {
    problems.push({ rule: 'overlaps', items: pair });
  }

  // Nobody is in this space: employees come and go, but a layout stays.
  const reachable = new Pathfinder(furnishedSpace(plan, all)).reachableFrom(
    plan.start,
  );
  for (const item of all) {
    const area = factsOf(item.asset).seat && placedFootprint(item);
    if (area && !reachable.touches(area, BODY_RADIUS + SEAT_REACH)) {
      problems.push({ rule: 'seat-unreachable', items: [item.id] });
    }
  }
  for (const { id, spots } of plan.targets) {
    if (!spots.every((spot) => reachable.includes(spot))) {
      problems.push({ rule: 'place-unreachable', items: [], target: id });
    }
  }

  return {
    problems,
    warnings: overlappingPairs(rugs, []).map((pair) => ({
      rule: 'rugs-overlap',
      items: pair,
    })),
  };
}
