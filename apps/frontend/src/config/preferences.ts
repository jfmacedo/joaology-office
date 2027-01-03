import { PANEL_LIMITS, limitSize, type PanelLimits } from '../app/panelSize.ts';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '../i18n/locales.ts';
import {
  DEFAULT_QUALITY,
  QUALITY_LEVELS,
  type Quality,
} from '../office/quality.ts';
import { DEFAULT_THEME, THEMES, type Theme } from '../theme.ts';
import { cleanBrand, DEFAULT_BRAND, type Brand } from './brand.ts';

export const MOTIONS = ['system', 'reduced', 'full'] as const;
export type Motion = (typeof MOTIONS)[number];

/**
 * What the owner has chosen, kept in this browser. Never add secrets or
 * personal data. Null means automatic: it depends on the window or the system.
 */
export interface Preferences {
  language: Locale;
  theme: Theme;
  quality: Quality;
  motion: Motion;
  idleMovement: boolean | null;
  names: boolean;
  guides: boolean;
  sidebarOpen: boolean | null;
  directoryOpen: boolean | null;
  directorySize: number;
  profileOpen: boolean | null;
  profileSize: number;
  activityOpen: boolean | null;
  activitySize: number;
  /** There is no sound yet. These wait for it. */
  muted: boolean;
  /** 0 to 100. */
  volume: number;
  unreadCount: boolean;
  brand: Brand;
}

export type PreferenceName = keyof Preferences;

interface Definition<Value> {
  key: string;
  initial: Value;
  /** Undefined if the saved text makes no sense. */
  read: (saved: string) => Value | undefined;
  write: (value: Value) => string;
}

function oneOf<Choice extends string>(
  key: string,
  choices: readonly Choice[],
  initial: Choice,
): Definition<Choice> {
  return {
    key,
    initial,
    read: (saved) => choices.find((choice) => choice === saved),
    write: String,
  };
}

function yesOrNo<Initial extends boolean | null>(
  key: string,
  initial: Initial,
): Definition<boolean | Initial> {
  return {
    key,
    initial,
    read: (saved) =>
      saved === 'true' ? true : saved === 'false' ? false : undefined,
    write: String,
  };
}

function size(key: string, limits: PanelLimits): Definition<number> {
  return {
    key,
    initial: limits.start,
    read: (saved) =>
      /^\d{1,4}$/.test(saved) ? limitSize(Number(saved), limits) : undefined,
    write: String,
  };
}

const DEFINITIONS: {
  [Name in PreferenceName]: Definition<Preferences[Name]>;
} = {
  language: oneOf('office.language', LOCALES, DEFAULT_LOCALE),
  theme: oneOf('office.theme', THEMES, DEFAULT_THEME),
  quality: oneOf('office.graphics-quality', QUALITY_LEVELS, DEFAULT_QUALITY),
  motion: oneOf('office.motion', MOTIONS, 'system'),
  idleMovement: yesOrNo('office.idle-movement', null),
  names: yesOrNo<boolean>('office.names', false),
  guides: yesOrNo<boolean>('office.guides', false),
  sidebarOpen: yesOrNo('office.sidebar', null),
  directoryOpen: yesOrNo('office.directory', null),
  directorySize: size('office.directory-size', PANEL_LIMITS.directory),
  profileOpen: yesOrNo('office.profile', null),
  profileSize: size('office.profile-size', PANEL_LIMITS.profile),
  activityOpen: yesOrNo('office.activity', null),
  activitySize: size('office.activity-size', PANEL_LIMITS.activity),
  muted: yesOrNo<boolean>('office.muted', false),
  volume: size('office.volume', { min: 0, max: 100, start: 50 }),
  unreadCount: yesOrNo<boolean>('office.unread-count', true),
  brand: {
    key: 'office.brand',
    initial: DEFAULT_BRAND,
    read: (saved) => cleanBrand(JSON.parse(saved)),
    write: (brand) => JSON.stringify(brand),
  },
};

const NAMES = Object.keys(DEFINITIONS) as PreferenceName[];

/** Everything except the brand, which has its own way back. */
export const SETTINGS = NAMES.filter((name) => name !== 'brand');

export function createPreferences(storage: () => Storage) {
  const load = <Name extends PreferenceName>(name: Name): Preferences[Name] => {
    const { key, initial, read } = DEFINITIONS[name];
    try {
      const saved = storage().getItem(key);
      return saved === null ? initial : (read(saved) ?? initial);
    } catch {
      // Storage can be blocked, and saved text can be damaged.
      return initial;
    }
  };
  const values = Object.fromEntries(
    NAMES.map((name) => [name, load(name)]),
  ) as unknown as Preferences;
  const listeners = new Set<() => void>();
  const announce = () => {
    for (const listener of listeners) listener();
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: <Name extends PreferenceName>(name: Name): Preferences[Name] =>
      values[name],
    /** False if it could not be saved. It then lasts until the page closes. */
    set: <Name extends PreferenceName>(
      name: Name,
      value: Preferences[Name],
    ): boolean => {
      const { key, write } = DEFINITIONS[name];
      values[name] = value;
      announce();
      try {
        if (value === null) storage().removeItem(key);
        else storage().setItem(key, write(value));
        return true;
      } catch {
        return false;
      }
    },
    /** Exactly what is saved, and nothing for what was never chosen. */
    saved: (): Record<string, string> => {
      const found: Record<string, string> = {};
      try {
        for (const { key } of Object.values(DEFINITIONS)) {
          const text = storage().getItem(key);
          if (text !== null) found[key] = text;
        }
      } catch {
        // Storage can be blocked.
      }
      return found;
    },
    /** Replaces every choice. Each is checked like a saved one. */
    takeOver: (saved: Readonly<Record<string, string>>) => {
      const takeOne = <Name extends PreferenceName>(name: Name) => {
        const { key, read, write } = DEFINITIONS[name];
        try {
          const text = saved[key];
          const value = text === undefined ? undefined : read(text);
          if (value === undefined || value === null) storage().removeItem(key);
          else storage().setItem(key, write(value));
        } catch {
          // The one before stays.
        }
        values[name] = load(name);
      };
      NAMES.forEach(takeOne);
      announce();
    },
    restore: (names: readonly PreferenceName[]) => {
      const restoreOne = <Name extends PreferenceName>(name: Name) => {
        const { key, initial } = DEFINITIONS[name];
        values[name] = initial;
        try {
          storage().removeItem(key);
        } catch {
          // Then nothing was saved either.
        }
      };
      names.forEach(restoreOne);
      announce();
    },
  };
}

export const preferences = createPreferences(() => window.localStorage);
