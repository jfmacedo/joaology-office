import { describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import styles from './styles.css?raw';
import { DEFAULT_BRAND, PALETTES } from './config/brand.ts';
import { DEFAULT_THEME, THEMES, type Theme } from './theme.ts';

function coloursOf(theme: Theme): Record<string, string> {
  const block = styles.split(`[data-theme='${theme}'] {`)[1]?.split('}')[0];
  return Object.fromEntries(
    [...(block ?? '').matchAll(/--([\w-]+): (#[\da-f]{6,8});/g)].map(
      ([, name = '', colour = '']) => [name, colour] as const,
    ),
  );
}

/** The colours of a theme with those of the brand instead. */
function brandedColours(theme: Theme, palette: string) {
  const block = styles
    .split(`[data-theme='${theme}'][data-palette='${palette}'] {`)[1]
    ?.split('}')[0];
  const own = [...(block ?? '').matchAll(/--([\w-]+): (#[\da-f]{6});/g)].map(
    ([, name = '', colour = '']) => [name, colour] as const,
  );
  const all: Record<string, string | undefined> = {
    ...coloursOf(theme),
    ...Object.fromEntries(own),
  };
  return { own, all };
}

function luminance(colour: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const value = parseInt(colour.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one = '', other = ''): number {
  const [dark = 0, light = 0] = [luminance(one), luminance(other)].sort(
    (a, b) => a - b,
  );
  return (light + 0.05) / (dark + 0.05);
}

describe('themes', () => {
  it('starts with the default theme, without a flash', () => {
    expect(page).toContain(`data-theme="${DEFAULT_THEME}"`);
  });

  it('defines the same colours in every theme', () => {
    const [first, ...others] = THEMES.map((theme) =>
      Object.keys(coloursOf(theme)),
    );
    expect(first).not.toHaveLength(0);
    for (const names of others) expect(names).toEqual(first);
  });

  it.each(THEMES)('has readable text in %s', (theme) => {
    const colours = coloursOf(theme);
    for (const surface of ['background', 'sidebar', 'panel', 'control']) {
      for (const text of ['text', 'text-secondary', 'status-text']) {
        expect(
          contrast(colours[text], colours[surface]),
          `${text} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      for (const mark of ['accent', 'success', 'warning', 'error', 'focus']) {
        expect(
          contrast(colours[mark], colours[surface]),
          `${mark} on ${surface}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
    expect(
      contrast(colours['on-accent'], colours['accent-fill']),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEMES)('has readable room labels over anything in %s', (theme) => {
    const { label = '', text } = coloursOf(theme);
    const parts = [1, 3, 5, 7].map((at) =>
      parseInt(label.slice(at, at + 2), 16),
    );
    const [r = 0, g = 0, b = 0, alpha = 0] = parts;
    for (const behind of [0, 255]) {
      const mixed = [r, g, b].map((value) =>
        Math.round(value + (behind - value) * (1 - alpha / 255))
          .toString(16)
          .padStart(2, '0'),
      );
      expect(contrast(text, `#${mixed.join('')}`)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(
    THEMES.flatMap((theme) => PALETTES.map((name) => [theme, name] as const)),
  )('has readable brand colours in %s %s', (theme, palette) => {
    const { own, all } = brandedColours(theme, palette);
    expect(own).toHaveLength(palette === DEFAULT_BRAND.palette ? 0 : 3);
    for (const surface of ['background', 'sidebar', 'panel', 'control']) {
      for (const mark of ['accent', 'focus']) {
        expect(
          contrast(all[mark], all[surface]),
          `${mark} on ${surface}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
    expect(
      contrast(all['on-accent'], all['accent-fill']),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
