// What the rules need to know about each piece of furniture. The drawings are in
// the frontend, and the compiler checks that both list the same assets.

export interface Size {
  width: number;
  depth: number;
}

export interface FurnitureFacts {
  /**
   * The floor area people cannot walk through, set separately from the drawing.
   * Null for rugs and other things that do not block the way.
   */
  footprint: Size | null;
  /** The floor a rug covers. People and furniture may stand on it. */
  rug?: Size;
  /** Seats must stay reachable on foot. */
  seat?: true;
  /**
   * Belongs to a wall, to other furniture or to one place in the office, such as
   * a screen with its own picture. It can't be added or moved in Build Mode.
   */
  fixed?: true;
}

const area = (width: number, depth: number): Size => ({ width, depth });

export const FURNITURE = {
  'executive-desk': { footprint: area(2.4, 1.1) },
  'executive-chair': { footprint: area(0.75, 0.75), seat: true },
  'visitor-chair': { footprint: area(0.64, 0.64), seat: true },
  'lit-bookcase': { footprint: area(0.95, 0.4), fixed: true },
  'dublin-panorama': { footprint: null, fixed: true },
  'marble-table': { footprint: area(1, 1) },
  'arc-lamp': { footprint: area(0.45, 0.45) },
  'plant-gold': { footprint: area(0.55, 0.55) },
  'finance-desk': { footprint: area(2.4, 1.1) },
  'finance-chair': { footprint: area(0.75, 0.75), seat: true },
  'oval-table': { footprint: area(1.9, 1) },
  'dining-chair': { footprint: area(0.56, 0.56), seat: true },
  credenza: { footprint: area(2.8, 0.45) },
  'slat-panel': { footprint: null, fixed: true },
  'conference-table': { footprint: area(5.5, 1.6) },
  'meeting-chair': { footprint: area(0.6, 0.6), seat: true },
  'planter-dark': { footprint: area(2.4, 0.5) },
  'planter-box': { footprint: area(2.4, 0.5) },
  armchair: { footprint: area(0.9, 0.9), seat: true },
  'low-bookshelf': { footprint: area(1.8, 0.4) },
  'plant-tall': { footprint: area(0.5, 0.5) },
  'plant-bush': { footprint: area(0.6, 0.6) },
  'tree-bench': { footprint: area(2.2, 2.2), seat: true },
  'presentation-screen': { footprint: null, fixed: true },
  'security-wall': { footprint: null, fixed: true },
  'finance-dashboard': { footprint: null, fixed: true },
  'development-dashboard': { footprint: null, fixed: true },
  'sprint-board': { footprint: null, fixed: true },
  'architecture-board': { footprint: null, fixed: true },
  'methodology-board': { footprint: null, fixed: true },
  'knowledge-board': { footprint: null, fixed: true },
  'operations-dashboard': { footprint: null, fixed: true },
  'calendar-board': { footprint: null, fixed: true },
  'task-board': { footprint: null, fixed: true },
  'planning-board': { footprint: null, fixed: true },
  'digital-whiteboard': { footprint: null, fixed: true },
  'mobile-display': { footprint: area(1.9, 0.55), fixed: true },
  'mobile-whiteboard': { footprint: area(1.7, 0.55), fixed: true },
  'developer-table': { footprint: area(4.2, 1.6) },
  'research-table': { footprint: area(2.3, 1.2) },
  'research-desk': { footprint: area(1.5, 0.75) },
  'coffee-cabinet': { footprint: area(1.8, 0.45) },
  pouf: { footprint: area(0.72, 0.72), seat: true },
  'side-table': { footprint: area(0.5, 0.5) },
  'operations-desk': { footprint: area(2.1, 0.85) },
  'security-desk': { footprint: area(4.8, 1.2) },
  'security-chair': { footprint: area(0.6, 0.6), seat: true },
  'server-rack': { footprint: area(0.8, 1), fixed: true },
  'dark-shelf': { footprint: area(1.7, 0.42) },
  'light-strip': { footprint: null, fixed: true },
  'cable-channels': { footprint: null, fixed: true },
  'core-column': { footprint: area(1.3, 1.3), fixed: true },
  'long-sofa': { footprint: area(2.8, 0.95), seat: true },
  'coffee-table-books': { footprint: area(0.8, 0.8) },
  'drum-table': { footprint: area(1.1, 1.1) },
  'high-table': { footprint: area(3.2, 1.05) },
  'phone-booth': { footprint: area(1.12, 1.08), seat: true },
  'string-lights': { footprint: null, fixed: true },
  'prototype-printer': { footprint: area(0.6, 0.45), fixed: true },
  'planter-low': { footprint: area(0.55, 0.55) },
  'rug-large': { footprint: null, rug: area(4.4, 3.4) },
  'rug-round': { footprint: null, rug: area(2.1, 2.1) },
  'bar-stool': { footprint: area(0.44, 0.44), seat: true },
  'idea-board': { footprint: area(1.9, 0.4) },
  desk: { footprint: area(1.8, 0.85) },
  'office-chair': { footprint: area(0.6, 0.6), seat: true },
  workbench: { footprint: area(2.4, 0.95) },
  'standing-console': { footprint: area(1.4, 0.7) },
  'shared-workstation': { footprint: area(4.4, 1.7) },
  'library-bench': { footprint: area(2.8, 0.8) },
  'guest-chair': { footprint: area(0.62, 0.62), seat: true },
  'cafe-chair': { footprint: area(0.5, 0.5), seat: true },
  stool: { footprint: area(0.42, 0.42), seat: true },
  banquette: { footprint: area(3, 0.75), seat: true },
  sofa: { footprint: area(2.1, 0.9), seat: true },
  'bean-bag': { footprint: area(0.85, 0.85), seat: true },
  'round-table': { footprint: area(0.9, 0.9) },
  'library-table': { footprint: area(1.5, 1.5) },
  bookshelf: { footprint: area(1.8, 0.4), fixed: true },
  'language-shelf': { footprint: area(0.7, 0.4), fixed: true },
  'low-cabinet': { footprint: area(1.6, 0.45) },
  'filing-cabinet': { footprint: area(0.55, 0.6) },
  safe: { footprint: area(0.7, 0.7) },
  printer: { footprint: area(0.6, 0.45), fixed: true },
  'material-rack': { footprint: area(2, 0.55) },
  'tool-board': { footprint: area(2.4, 0.4) },
  'feature-wall': { footprint: area(5.2, 0.5), fixed: true },
  'reception-desk': { footprint: area(3.4, 1) },
  'kitchen-run': { footprint: area(4.4, 0.7), fixed: true },
  fridge: { footprint: area(0.75, 0.7), fixed: true },
  microwave: { footprint: area(0.55, 0.42), fixed: true },
  'kitchen-island': { footprint: area(2.8, 1) },
  'espresso-machine': { footprint: area(0.9, 0.6), fixed: true },
  'table-tennis': { footprint: area(2.74, 1.53) },
  foosball: { footprint: area(1.5, 1.1) },
  ball: { footprint: area(0.3, 0.3) },
  'media-wall': { footprint: area(2.4, 0.5), fixed: true },
  'glass-partition': { footprint: area(3.6, 0.12) },
  'game-carpet': { footprint: null, rug: area(4.2, 3.2) },
  'sports-floor': { footprint: null, rug: area(5.2, 4.4) },
  'wall-mural': { footprint: null, fixed: true },
  'world-map': { footprint: null, fixed: true },
  'clock-panel': { footprint: null, fixed: true },
  'art-circuit': { footprint: null, fixed: true },
  'art-code': { footprint: null, fixed: true },
  'cooling-unit': { footprint: area(1, 0.9), fixed: true },
  vase: { footprint: area(0.3, 0.3), fixed: true },
  globe: { footprint: area(0.55, 0.55) },
  'floor-lamp': { footprint: area(0.45, 0.45) },
  rug: { footprint: null, rug: area(3.4, 2.6) },
} as const satisfies Record<string, FurnitureFacts>;

export type AssetId = keyof typeof FURNITURE;

/** For the crate that is drawn in place of an asset that no longer exists. */
export const MISSING_FURNITURE: FurnitureFacts = { footprint: area(0.8, 0.8) };

export const isAssetId = (id: string): id is AssetId =>
  Object.hasOwn(FURNITURE, id);

export const factsOf = (id: string): FurnitureFacts =>
  isAssetId(id) ? FURNITURE[id] : MISSING_FURNITURE;
