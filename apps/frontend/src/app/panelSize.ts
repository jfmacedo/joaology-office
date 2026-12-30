export interface PanelLimits {
  min: number;
  max: number;
  start: number;
}

export type PanelSide = 'left' | 'right';

/** Pixels for one press of an arrow key. */
const STEP = 16;

export function limitWidth(width: number, { min, max }: PanelLimits): number {
  return Math.round(Math.min(Math.max(width, min), max));
}

/** The width after dragging the inner edge of a panel sideways. */
export function draggedWidth(
  side: PanelSide,
  from: number,
  distance: number,
  limits: PanelLimits,
): number {
  return limitWidth(from + (side === 'left' ? distance : -distance), limits);
}

/** The width after a key press, or undefined for keys that do nothing. */
export function widthForKey(
  side: PanelSide,
  width: number,
  key: string,
  limits: PanelLimits,
): number | undefined {
  switch (key) {
    case 'ArrowLeft':
      return draggedWidth(side, width, -STEP, limits);
    case 'ArrowRight':
      return draggedWidth(side, width, STEP, limits);
    case 'Home':
      return limits.min;
    case 'End':
      return limits.max;
    default:
      return undefined;
  }
}
