// The draft of the office that the CEO is building. Kept free of Three.js. The
// saved office, which the employees use, never changes here.

import { ROOMS } from '@office/shared/office/layout.ts';
import {
  checkItem,
  checkLayout,
  FIXED_ITEMS,
  STANDARD_LAYOUT,
  type LayoutCheck,
  type LayoutItem,
} from '@office/shared/office/rules.ts';
import type { Placement, Turn } from '@office/shared/office/placements.ts';
import { useSyncExternalStore } from 'react';

/** Steps of the grid, in metres. */
export const GRID = { normal: 0.25, fine: 0.05 } as const;
/** How many steps can be undone. */
const LONGEST_HISTORY = 100;
/** The complete check waits until the item rests this long, in milliseconds. */
export const REST = 120;

/** An item that is held over the floor. The draft still has its old place. */
export interface Held {
  item: LayoutItem;
  check: LayoutCheck;
  /** False until it is also known whether everything can be reached. */
  complete: boolean;
}

export interface BuildState {
  items: readonly LayoutItem[];
  /** Earlier and later drafts, the nearest one last. */
  past: readonly (readonly LayoutItem[])[];
  future: readonly (readonly LayoutItem[])[];
  selectedId: string | null;
  held: Held | null;
  fine: boolean;
}

const NEW: BuildState = {
  items: STANDARD_LAYOUT,
  past: [],
  future: [],
  selectedId: null,
  held: null,
  fine: false,
};

const toCentimetre = (value: number) => Math.round(value * 100) / 100;
const snap = (value: number, step: number) =>
  toCentimetre(Math.round(value / step) * step);

/** The room around a point, or undefined in a corridor. */
const roomAt = (x: number, z: number) =>
  ROOMS.find(
    (room) =>
      x >= room.x &&
      x <= room.x + room.width &&
      z >= room.z &&
      z <= room.z + room.depth,
  );

export function createBuildStore() {
  let state = NEW;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const update = (change: Partial<BuildState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  const others = (id: string) => state.items.filter((item) => item.id !== id);

  const checkAll = (item: LayoutItem): Held => ({
    item,
    check: {
      problems: checkLayout([...others(item.id), item]).problems,
      // The full check also finds rugs that already overlapped elsewhere.
      warnings: checkItem(item, others(item.id)).warnings,
    },
    complete: true,
  });

  /** Shows an item at a new place, without changing the draft. */
  function hold(item: LayoutItem) {
    clearTimeout(timer);
    const check = checkItem(item, others(item.id));
    update({ held: { item, check, complete: check.problems.length > 0 } });
    if (check.problems.length > 0) return;
    timer = setTimeout(() => {
      if (state.held?.item === item) update({ held: checkAll(item) });
    }, REST);
  }

  const cancel = () => {
    clearTimeout(timer);
    if (state.held) update({ held: null });
  };

  /** The held item, or the selected one if it can be moved. */
  const current = () =>
    state.held?.item ?? state.items.find(({ id }) => id === state.selectedId);

  function moveTo(x: number, z: number) {
    const item = state.held?.item;
    if (!item || (item.x === x && item.z === z)) return;
    hold({ ...item, x, z, roomId: roomAt(x, z)?.id ?? item.roomId });
  }

  const step = () => (state.fine ? GRID.fine : GRID.normal);

  function travel(from: 'past' | 'future', to: 'past' | 'future') {
    cancel();
    const items = state[from].at(-1);
    if (!items) return;
    update({
      items,
      [from]: state[from].slice(0, -1),
      [to]: [...state[to], state.items],
    });
  }

  return {
    get: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    select: (selectedId: string | null) => {
      cancel();
      if (selectedId !== state.selectedId) update({ selectedId });
    },
    /** Picks up the selected item, which stays where it is at first. */
    lift: () => {
      const item = current();
      if (item && !state.held) hold(item);
    },
    /** Moves the held item to the nearest point of the grid. */
    point: (x: number, z: number) => {
      moveTo(snap(x, step()), snap(z, step()));
    },
    /** One step of the grid, in whole directions of the floor plan. */
    nudge: (right: number, down: number) => {
      const item = current();
      if (!item) return;
      if (!state.held) hold(item);
      // The other direction stays exact for furniture that is off the grid.
      const along = (value: number, direction: number) =>
        direction === 0 ? value : snap(value + direction * step(), step());
      moveTo(along(item.x, right), along(item.z, down));
    },
    rotate: () => {
      const item = current();
      if (item) hold({ ...item, turn: ((item.turn + 1) % 4) as Turn });
    },
    /** Puts the held item down, if all rules allow it. */
    place: (): boolean => {
      const { held, items, past } = state;
      if (!held) return false;
      clearTimeout(timer);
      const checked = held.complete ? held : checkAll(held.item);
      if (checked.check.problems.length > 0) {
        update({ held: checked });
        return false;
      }
      const { item } = checked;
      const before = items.find(({ id }) => id === item.id);
      const same =
        before?.x === item.x &&
        before.z === item.z &&
        before.turn === item.turn;
      update({
        held: null,
        ...(!same && {
          // In its old position in the list, so that undoing restores it.
          items: items.map((one) => (one.id === item.id ? item : one)),
          past: [...past, items].slice(-LONGEST_HISTORY),
          future: [],
        }),
      });
      return true;
    },
    cancel,
    undo: () => {
      travel('past', 'future');
    },
    redo: () => {
      travel('future', 'past');
    },
    /** Back to the saved office. This can't be undone. */
    discard: () => {
      cancel();
      update({ ...NEW, fine: state.fine });
    },
    setFine: (fine: boolean) => {
      update({ fine });
    },
    reset: () => {
      cancel();
      update(NEW);
    },
  };
}

export const buildStore = createBuildStore();

export const hasChanges = ({ items }: BuildState) => items !== STANDARD_LAYOUT;

/** Fixed or movable furniture of the draft, by its ID. */
export const findItem = (
  { items }: Pick<BuildState, 'items'>,
  id: string | null,
): LayoutItem | Placement | undefined =>
  items.find((item) => item.id === id) ??
  FIXED_ITEMS.find((item) => item.id === id);

export const useBuild = (): BuildState =>
  useSyncExternalStore(buildStore.subscribe, buildStore.get, buildStore.get);
