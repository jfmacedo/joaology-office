// An original, simplified world map. Each row covers 6 degrees of latitude,
// from 81 north downwards, and each column 6 degrees of longitude from 180
// west. Numbers are the first and last land column of each stretch.
const LAND: readonly (readonly (readonly [from: number, to: number])[])[] = [
  [
    [13, 18],
    [20, 26],
    [32, 33],
    [46, 46],
  ],
  [
    [10, 17],
    [21, 25],
    [39, 39],
    [42, 53],
  ],
  [
    [2, 6],
    [7, 18],
    [21, 23],
    [26, 27],
    [32, 35],
    [36, 59],
  ],
  [
    [3, 5],
    [7, 13],
    [17, 18],
    [31, 32],
    [34, 57],
  ],
  [
    [8, 16],
    [17, 20],
    [28, 29],
    [31, 53],
    [56, 56],
  ],
  [
    [9, 19],
    [30, 53],
  ],
  [
    [9, 18],
    [28, 30],
    [32, 32],
    [33, 37],
    [39, 51],
    [53, 53],
  ],
  [
    [10, 17],
    [29, 31],
    [35, 50],
    [52, 53],
  ],
  [
    [11, 16],
    [28, 35],
    [36, 49],
  ],
  [
    [12, 13],
    [16, 16],
    [27, 35],
    [36, 39],
    [41, 44],
    [45, 49],
  ],
  [
    [13, 15],
    [18, 18],
    [27, 36],
    [37, 39],
    [42, 43],
    [45, 47],
    [50, 50],
  ],
  [
    [15, 16],
    [17, 19],
    [27, 37],
    [42, 43],
    [46, 47],
    [50, 50],
  ],
  [
    [17, 21],
    [28, 37],
    [43, 43],
    [46, 46],
    [49, 49],
  ],
  [
    [17, 21],
    [31, 37],
    [46, 47],
    [48, 49],
    [50, 50],
    [52, 52],
  ],
  [
    [17, 23],
    [32, 36],
    [47, 48],
    [53, 54],
  ],
  [
    [17, 23],
    [32, 36],
    [38, 38],
    [51, 53],
  ],
  [
    [18, 23],
    [32, 36],
    [37, 38],
    [50, 54],
  ],
  [
    [18, 22],
    [32, 35],
    [37, 37],
    [49, 55],
  ],
  [
    [18, 21],
    [33, 35],
    [49, 55],
  ],
  [
    [18, 20],
    [33, 33],
    [53, 54],
    [59, 59],
  ],
  [
    [18, 19],
    [54, 54],
    [58, 58],
  ],
  [[17, 18]],
  [[18, 18]],
];

export const MAP_COLUMNS = 60;
export const MAP_ROWS = LAND.length;

export interface MapPoint {
  column: number;
  row: number;
}

/** Every grid cell that is land. */
export const LAND_CELLS: readonly MapPoint[] = LAND.flatMap((stretches, row) =>
  stretches.flatMap(([from, to]) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({
      column: from + i,
      row,
    })),
  ),
);

/** Position of a place on the grid, with whole numbers at cell centres. */
export function mapPoint(latitude: number, longitude: number): MapPoint {
  return {
    column: (longitude + 180) / 6 - 0.5,
    row: (81 - latitude) / 6 - 0.5,
  };
}

export const DUBLIN = mapPoint(53.35, -6.26);
