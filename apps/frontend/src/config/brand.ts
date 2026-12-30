export const PALETTES = ['violet', 'blue', 'teal', 'pink', 'graphite'] as const;
export type Palette = (typeof PALETTES)[number];

/** How the office presents itself. Never used to identify anything. */
export interface Brand {
  /** Name of the office, in the top bar and on the reception wall. */
  name: string;
  /** Company shown on screens inside the office. */
  company: string;
  /** Empty if there is none. */
  slogan: string;
  /** The colours are in styles.css. */
  palette: Palette;
  /** A small picture as a data URL, or null for the original symbol. */
  logo: string | null;
}

export const DEFAULT_BRAND: Brand = {
  name: 'Joaology Office',
  company: 'Joaology Group',
  slogan: '',
  palette: 'violet',
  logo: null,
};

/** Longest texts that still fit where they are shown. */
export const BRAND_LENGTH = { name: 30, company: 30, slogan: 60 } as const;

const MAX_LOGO_LENGTH = 200_000;
/** Only pictures made by loadLogo. SVG could contain scripts. */
const LOGO = /^data:image\/png;base64,[A-Za-z\d+/]+={0,2}$/;

function cleanText(value: unknown, length: number): string {
  if (typeof value !== 'string') return '';
  const oneLine = value.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();
  return Array.from(oneLine).slice(0, length).join('').trim();
}

/** Makes a usable brand of anything. Wrong or missing parts get defaults. */
export function cleanBrand(value: unknown): Brand {
  const given = (
    typeof value === 'object' && value !== null ? value : {}
  ) as Partial<Record<keyof Brand, unknown>>;
  const { logo } = given;
  return {
    name: cleanText(given.name, BRAND_LENGTH.name) || DEFAULT_BRAND.name,
    company:
      cleanText(given.company, BRAND_LENGTH.company) || DEFAULT_BRAND.company,
    slogan: cleanText(given.slogan, BRAND_LENGTH.slogan),
    palette:
      PALETTES.find((palette) => palette === given.palette) ??
      DEFAULT_BRAND.palette,
    logo:
      typeof logo === 'string' &&
      logo.length <= MAX_LOGO_LENGTH &&
      LOGO.test(logo)
        ? logo
        : null,
  };
}

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_LOGO_FILE = 5_000_000;
const LOGO_SIZE = 128;

/**
 * Draws a chosen picture again in a small size. This also leaves out hidden
 * details in the file, such as where a photo was taken. Nothing is uploaded.
 */
export async function loadLogo(file: File): Promise<string> {
  if (!LOGO_TYPES.includes(file.type) || file.size > MAX_LOGO_FILE) {
    throw new Error('Unsupported logo file');
  }
  const picture = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = LOGO_SIZE;
    canvas.height = LOGO_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Cannot draw the logo');
    const scale = LOGO_SIZE / Math.max(picture.width, picture.height);
    const width = picture.width * scale;
    const height = picture.height * scale;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      picture,
      (LOGO_SIZE - width) / 2,
      (LOGO_SIZE - height) / 2,
      width,
      height,
    );
    return canvas.toDataURL('image/png');
  } finally {
    picture.close();
  }
}
