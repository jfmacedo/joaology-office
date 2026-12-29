/** Where one sign is drawn on a shared picture, in pixels. */
export interface SheetArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Space between signs, so that they do not mix when seen from far away. */
export const SHEET_MARGIN = 16;

interface Size {
  width: number;
  height: number;
}

interface Sheet extends Size {
  areas: SheetArea[];
}

/** Arranges signs in rows, tallest first. Later signs fill gaps in rows. */
function arrangeInRows(sizes: readonly Size[], sheetWidth: number): Sheet {
  const areas: SheetArea[] = [];
  const rows: { x: number; y: number; height: number }[] = [];
  let height = 0;
  const order = sizes
    .map((size, index) => ({ ...size, index }))
    .sort((a, b) => b.height - a.height);
  for (const size of order) {
    const outerWidth = size.width + 2 * SHEET_MARGIN;
    const outerHeight = size.height + 2 * SHEET_MARGIN;
    let row = rows.find(({ x }) => x + outerWidth <= sheetWidth);
    if (!row) {
      row = { x: 0, y: height, height: outerHeight };
      rows.push(row);
      height += outerHeight;
    }
    areas[size.index] = {
      x: row.x + SHEET_MARGIN,
      y: row.y + SHEET_MARGIN,
      width: size.width,
      height: size.height,
    };
    row.x += outerWidth;
  }
  return { areas, width: Math.max(...rows.map(({ x }) => x)), height };
}

/** Every WebGL 2 graphics card can hold pictures of this size. */
export const MAX_SHEET = 4096;
const WIDTH_STEP = 64;

/** Arranges signs on one shared picture that wastes little space. */
export function arrangeSheet(sizes: readonly Size[]): Sheet {
  const widest = Math.max(...sizes.map(({ width }) => width));
  let best: Sheet | null = null;
  for (
    let width = widest + 2 * SHEET_MARGIN;
    width <= MAX_SHEET;
    width += WIDTH_STEP
  ) {
    const sheet = arrangeInRows(sizes, width);
    if (sheet.height > MAX_SHEET) continue;
    if (!best || sheet.width * sheet.height < best.width * best.height) {
      best = sheet;
    }
  }
  if (!best) throw new Error('The signs do not fit on one picture.');
  return best;
}
