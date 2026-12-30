import { loadChoice, saveChoice } from '../config/storage.ts';
import type { Detail } from './furniture/geometry.ts';

export const QUALITY_LEVELS = ['low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITY_LEVELS)[number];

export interface QualitySettings {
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
    maxPixelRatio: 1,
    shadowSize: 1024,
    detail: 'simple',
    signScale: 0.625,
  },
  medium: {
    maxPixelRatio: 1.5,
    shadowSize: 2048,
    detail: 'full',
    signScale: 1,
  },
  high: {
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

export function loadQuality(storage?: () => Storage): Quality {
  return loadChoice(STORAGE_KEY, isQuality, DEFAULT_QUALITY, storage);
}

export function saveQuality(quality: Quality, storage?: () => Storage): void {
  saveChoice(STORAGE_KEY, quality, storage);
}
