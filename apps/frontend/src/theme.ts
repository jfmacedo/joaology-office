// The page colours of each theme are in styles.css.

export const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];

/** index.html starts with the same theme, so the page doesn't flash. */
export const DEFAULT_THEME: Theme = 'dark';

export const THEME_LABELS: Record<Theme, string> = {
  dark: 'Dark',
  light: 'Light',
};

/** The empty space around the 3D office. The office itself never changes. */
export const BACKDROP: Record<Theme, string> = {
  dark: '#161a26',
  light: '#e9e2d8',
};
