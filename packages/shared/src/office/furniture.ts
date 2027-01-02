// What the rules need to know about each piece of furniture. The drawings are in
// the frontend, and the compiler checks that both list the same assets.

export interface Size {
  width: number;
  depth: number;
}

export interface FurnitureFacts {
  /** In English. Translations are in the frontend, by asset. */
  name: string;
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
  'executive-desk': {
    name: 'Walnut executive desk',
    footprint: area(2.4, 1.1),
  },
  'executive-chair': {
    name: 'Brown leather executive chair',
    footprint: area(0.75, 0.75),
    seat: true,
  },
  'visitor-chair': {
    name: 'Cream visitor chair with brass frame',
    footprint: area(0.64, 0.64),
    seat: true,
  },
  'lit-bookcase': {
    name: 'Walnut bookcase with warm lighting',
    footprint: area(0.95, 0.4),
    fixed: true,
  },
  'dublin-panorama': {
    name: 'Framed panorama inspired by Dublin',
    footprint: null,
    fixed: true,
  },
  'marble-table': {
    name: 'Round marble-style coffee table',
    footprint: area(1, 1),
  },
  'arc-lamp': { name: 'Brass arc lamp', footprint: area(0.45, 0.45) },
  'plant-gold': {
    name: 'Large plant in a brass planter',
    footprint: area(0.55, 0.55),
  },
  'finance-desk': {
    name: 'Green executive desk with two monitors',
    footprint: area(2.4, 1.1),
  },
  'finance-chair': {
    name: 'Dark green executive chair',
    footprint: area(0.75, 0.75),
    seat: true,
  },
  'oval-table': { name: 'Oval walnut meeting table', footprint: area(1.9, 1) },
  'dining-chair': {
    name: 'Upholstered chair with brass legs',
    footprint: area(0.56, 0.56),
    seat: true,
  },
  credenza: { name: 'Long credenza with lit base', footprint: area(2.8, 0.45) },
  'slat-panel': {
    name: 'Wooden slats with warm light',
    footprint: null,
    fixed: true,
  },
  'conference-table': {
    name: 'Ivory conference table for twelve',
    footprint: area(5.5, 1.6),
  },
  'meeting-chair': {
    name: 'Upholstered conference chair',
    footprint: area(0.6, 0.6),
    seat: true,
  },
  'planter-dark': { name: 'Long charcoal planter', footprint: area(2.4, 0.5) },
  'planter-box': {
    name: 'Long wooden planter with soft light',
    footprint: area(2.4, 0.5),
  },
  armchair: { name: 'Round armchair', footprint: area(0.9, 0.9), seat: true },
  'low-bookshelf': { name: 'Low bookshelf', footprint: area(1.8, 0.4) },
  'plant-tall': { name: 'Tall leafy plant', footprint: area(0.5, 0.5) },
  'plant-bush': { name: 'Broad-leaved plant', footprint: area(0.6, 0.6) },
  'tree-bench': {
    name: 'Indoor tree with round upholstered seating',
    footprint: area(2.2, 2.2),
    seat: true,
  },
  'presentation-screen': {
    name: 'Large presentation display',
    footprint: null,
    fixed: true,
  },
  'security-wall': {
    name: 'Security video wall with demo data',
    footprint: null,
    fixed: true,
  },
  'finance-dashboard': {
    name: 'Finance dashboard with demo data',
    footprint: null,
    fixed: true,
  },
  'development-dashboard': {
    name: 'Development dashboard with demo data',
    footprint: null,
    fixed: true,
  },
  'sprint-board': {
    name: 'Sprint board with blank notes',
    footprint: null,
    fixed: true,
  },
  'architecture-board': {
    name: 'Software architecture illustration',
    footprint: null,
    fixed: true,
  },
  'methodology-board': {
    name: 'Research methodology board',
    footprint: null,
    fixed: true,
  },
  'knowledge-board': {
    name: 'Knowledge map with invented topics',
    footprint: null,
    fixed: true,
  },
  'operations-dashboard': {
    name: 'Operations dashboard with demo data',
    footprint: null,
    fixed: true,
  },
  'calendar-board': {
    name: 'Schedule board with an example week',
    footprint: null,
    fixed: true,
  },
  'task-board': {
    name: 'Task organisation board',
    footprint: null,
    fixed: true,
  },
  'planning-board': {
    name: 'Educational planning board',
    footprint: null,
    fixed: true,
  },
  'digital-whiteboard': {
    name: 'Large digital teaching board',
    footprint: null,
    fixed: true,
  },
  'mobile-display': {
    name: 'Mobile presentation display',
    footprint: area(1.9, 0.55),
    fixed: true,
  },
  'mobile-whiteboard': {
    name: 'Mobile whiteboard',
    footprint: area(1.7, 0.55),
    fixed: true,
  },
  'developer-table': {
    name: 'Shared developer table with four stations',
    footprint: area(4.2, 1.6),
  },
  'research-table': {
    name: 'High collaborative research table',
    footprint: area(2.3, 1.2),
  },
  'research-desk': {
    name: 'Research desk with warm lamp',
    footprint: area(1.5, 0.75),
  },
  'coffee-cabinet': {
    name: 'Refreshment cabinet with coffee machine',
    footprint: area(1.8, 0.45),
  },
  pouf: { name: 'Upholstered pouf', footprint: area(0.72, 0.72), seat: true },
  'side-table': { name: 'Small side table', footprint: area(0.5, 0.5) },
  'operations-desk': {
    name: 'Operations desk with three monitors',
    footprint: area(2.1, 0.85),
  },
  'security-desk': {
    name: 'Curved security desk with three stations',
    footprint: area(4.8, 1.2),
  },
  'security-chair': {
    name: 'Black mesh office chair',
    footprint: area(0.6, 0.6),
    seat: true,
  },
  'server-rack': {
    name: 'Server rack with decorative lights',
    footprint: area(0.8, 1),
    fixed: true,
  },
  'dark-shelf': { name: 'Charcoal storage shelf', footprint: area(1.7, 0.42) },
  'light-strip': {
    name: 'Blue light strip for a wall',
    footprint: null,
    fixed: true,
  },
  'cable-channels': {
    name: 'Lit cable channels in the floor',
    footprint: null,
    fixed: true,
  },
  'core-column': {
    name: 'AI Core sculpture (decorative)',
    footprint: area(1.3, 1.3),
    fixed: true,
  },
  'long-sofa': {
    name: 'Long sofa with cushions',
    footprint: area(2.8, 0.95),
    seat: true,
  },
  'coffee-table-books': {
    name: 'Coffee table with books',
    footprint: area(0.8, 0.8),
  },
  'drum-table': { name: 'Large round coffee table', footprint: area(1.1, 1.1) },
  'high-table': {
    name: 'High collaborative table with outlets',
    footprint: area(3.2, 1.05),
  },
  'phone-booth': {
    name: 'Acoustic phone booth',
    footprint: area(1.12, 1.08),
    seat: true,
  },
  'string-lights': {
    name: 'Decorative string lights',
    footprint: null,
    fixed: true,
  },
  'prototype-printer': {
    name: 'Model making machine (prop)',
    footprint: area(0.6, 0.45),
    fixed: true,
  },
  'planter-low': { name: 'Low leafy planter', footprint: area(0.55, 0.55) },
  'rug-large': { name: 'Large rug', footprint: null, rug: area(4.4, 3.4) },
  'rug-round': {
    name: 'Round woven rug',
    footprint: null,
    rug: area(2.1, 2.1),
  },
  'bar-stool': { name: 'High stool', footprint: area(0.44, 0.44), seat: true },
  'idea-board': {
    name: 'Idea board with blank cards',
    footprint: area(1.9, 0.4),
  },
  desk: { name: 'Desk with two monitors', footprint: area(1.8, 0.85) },
  'office-chair': {
    name: 'Office chair',
    footprint: area(0.6, 0.6),
    seat: true,
  },
  workbench: { name: 'Workbench', footprint: area(2.4, 0.95) },
  'standing-console': { name: 'Standing console', footprint: area(1.4, 0.7) },
  'shared-workstation': {
    name: 'Shared workstation for six',
    footprint: area(4.4, 1.7),
  },
  'library-bench': {
    name: 'Library workbench with two computers',
    footprint: area(2.8, 0.8),
  },
  'guest-chair': {
    name: 'Guest chair',
    footprint: area(0.62, 0.62),
    seat: true,
  },
  'cafe-chair': { name: 'Café chair', footprint: area(0.5, 0.5), seat: true },
  stool: { name: 'Stool', footprint: area(0.42, 0.42), seat: true },
  banquette: {
    name: 'Upholstered bench',
    footprint: area(3, 0.75),
    seat: true,
  },
  sofa: { name: 'Three-seat sofa', footprint: area(2.1, 0.9), seat: true },
  'bean-bag': { name: 'Bean bag', footprint: area(0.85, 0.85), seat: true },
  'round-table': { name: 'Round table', footprint: area(0.9, 0.9) },
  'library-table': { name: 'Large round table', footprint: area(1.5, 1.5) },
  bookshelf: { name: 'Bookshelf', footprint: area(1.8, 0.4), fixed: true },
  'language-shelf': {
    name: 'Bookshelf for one language',
    footprint: area(0.7, 0.4),
    fixed: true,
  },
  'low-cabinet': { name: 'Low cabinet', footprint: area(1.6, 0.45) },
  'filing-cabinet': { name: 'Filing cabinet', footprint: area(0.55, 0.6) },
  safe: { name: 'Safe', footprint: area(0.7, 0.7) },
  printer: { name: 'Office printer', footprint: area(0.6, 0.45), fixed: true },
  'material-rack': { name: 'Material rack', footprint: area(2, 0.55) },
  'tool-board': { name: 'Tool board', footprint: area(2.4, 0.4) },
  'feature-wall': {
    name: 'Reception wall with moss world map',
    footprint: area(5.2, 0.5),
    fixed: true,
  },
  'reception-desk': {
    name: 'Reception desk with wooden slats',
    footprint: area(3.4, 1),
  },
  'kitchen-run': {
    name: 'Kitchen worktop with sink and cabinets',
    footprint: area(4.4, 0.7),
    fixed: true,
  },
  fridge: { name: 'Refrigerator', footprint: area(0.75, 0.7), fixed: true },
  microwave: { name: 'Microwave', footprint: area(0.55, 0.42), fixed: true },
  'kitchen-island': {
    name: 'Kitchen island with hanging lamps',
    footprint: area(2.8, 1),
  },
  'espresso-machine': {
    name: 'Espresso machine',
    footprint: area(0.9, 0.6),
    fixed: true,
  },
  'table-tennis': { name: 'Table tennis table', footprint: area(2.74, 1.53) },
  foosball: { name: 'Table football', footprint: area(1.5, 1.1) },
  ball: { name: 'Basketball', footprint: area(0.3, 0.3) },
  'media-wall': {
    name: 'Television (off) with game console',
    footprint: area(2.4, 0.5),
    fixed: true,
  },
  'glass-partition': {
    name: 'Glass partition with yellow frame',
    footprint: area(3.6, 0.12),
  },
  'game-carpet': {
    name: 'Soft carpet area',
    footprint: null,
    rug: area(4.2, 3.2),
  },
  'sports-floor': {
    name: 'Wooden sports floor',
    footprint: null,
    rug: area(5.2, 4.4),
  },
  'wall-mural': { name: 'Geometric mural', footprint: null, fixed: true },
  'world-map': { name: 'World map', footprint: null, fixed: true },
  'clock-panel': { name: 'Five world clocks', footprint: null, fixed: true },
  'art-circuit': {
    name: 'AI Core emblem: circuit lines (decorative)',
    footprint: null,
    fixed: true,
  },
  'art-code': {
    name: 'Development emblem: code brackets',
    footprint: null,
    fixed: true,
  },
  'cooling-unit': {
    name: 'Cooling unit',
    footprint: area(1, 0.9),
    fixed: true,
  },
  vase: { name: 'Vase of flowers', footprint: area(0.3, 0.3), fixed: true },
  globe: { name: 'Globe', footprint: area(0.55, 0.55) },
  'floor-lamp': { name: 'Floor lamp', footprint: area(0.45, 0.45) },
  rug: { name: 'Rug', footprint: null, rug: area(3.4, 2.6) },
} as const satisfies Record<string, FurnitureFacts>;

export type AssetId = keyof typeof FURNITURE;

/** For the crate that is drawn in place of an asset that no longer exists. */
export const MISSING_FURNITURE: FurnitureFacts = {
  name: 'Missing item',
  footprint: area(0.8, 0.8),
};

export const isAssetId = (id: string): id is AssetId =>
  Object.hasOwn(FURNITURE, id);

export const factsOf = (id: string): FurnitureFacts =>
  isAssetId(id) ? FURNITURE[id] : MISSING_FURNITURE;
