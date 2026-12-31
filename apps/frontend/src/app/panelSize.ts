export interface PanelLimits {
  min: number;
  max: number;
  start: number;
}

export const PANEL_LIMITS = {
  directory: { min: 200, max: 380, start: 240 },
  profile: { min: 230, max: 440, start: 272 },
  activity: { min: 112, max: 420, start: 152 },
} as const satisfies Record<string, PanelLimits>;

/** Where a panel is. Its inner edge faces the office. */
export type PanelSide = 'left' | 'right' | 'bottom';

/** Pixels for one press of an arrow key. */
const STEP = 16;

export function limitSize(size: number, { min, max }: PanelLimits): number {
  return Math.round(Math.min(Math.max(size, min), max));
}

/** The size after dragging the inner edge to the right, or down. */
export function draggedSize(
  side: PanelSide,
  from: number,
  distance: number,
  limits: PanelLimits,
): number {
  return limitSize(from + (side === 'left' ? distance : -distance), limits);
}

/** The size after a key press, or undefined for keys that do nothing. */
export function sizeForKey(
  side: PanelSide,
  size: number,
  key: string,
  limits: PanelLimits,
): number | undefined {
  const [back, forward] =
    side === 'bottom' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  switch (key) {
    case back:
      return draggedSize(side, size, -STEP, limits);
    case forward:
      return draggedSize(side, size, STEP, limits);
    case 'Home':
      return limits.min;
    case 'End':
      return limits.max;
    default:
      return undefined;
  }
}
