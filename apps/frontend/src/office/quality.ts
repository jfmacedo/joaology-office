import type { Detail } from './furniture/geometry.ts';

export const QUALITY_LEVELS = ['low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITY_LEVELS)[number];

export interface QualitySettings {
  label: string;
  /** Most screen pixels drawn per page pixel, along each side. */
  maxPixelRatio: number;
  /** Width and height of the shadow picture. */
  shadowSize: number;
  detail: Detail;
  /** Sharpness of screens, boards and signs. 1 is the approved look. */
  signScale: number;
}

/** Every level shows the same rooms, furniture and decoration. */
export const QUALITY: Record<Quality, QualitySettings> = {
  low: {
    label: 'Low',
    maxPixelRatio: 1,
    shadowSize: 1024,
    detail: 'simple',
    signScale: 0.625,
  },
  medium: {
    label: 'Medium',
    maxPixelRatio: 1.5,
    shadowSize: 2048,
    detail: 'full',
    signScale: 1,
  },
  high: {
    label: 'High',
    maxPixelRatio: 2,
    shadowSize: 4096,
    detail: 'full',
    signScale: 1.25,
  },
};

/** Looks as approved and runs well on a laptop with integrated graphics. */
export const DEFAULT_QUALITY: Quality = 'medium';

const STORAGE_KEY = 'office.graphics-quality';

export function isQuality(value: unknown): value is Quality {
  return QUALITY_LEVELS.some((level) => level === value);
}

/** The level chosen earlier in this browser. Storage may be blocked. */
export function loadQuality(storage = () => window.localStorage): Quality {
  try {
    const saved = storage().getItem(STORAGE_KEY);
    return isQuality(saved) ? saved : DEFAULT_QUALITY;
  } catch {
    return DEFAULT_QUALITY;
  }
}

export function saveQuality(
  quality: Quality,
  storage = () => window.localStorage,
): void {
  try {
    storage().setItem(STORAGE_KEY, quality);
  } catch {
    // The choice then lasts until the page is closed.
  }
}
