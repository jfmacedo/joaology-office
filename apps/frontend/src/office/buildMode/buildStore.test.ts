import {
  checkLayout,
  FIXED_ITEMS,
  isLayout,
  STANDARD_LAYOUT,
} from '@office/shared/office/rules.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBuildStore, findItem, hasChanges, REST } from './buildStore.ts';

// A pouf in Development with free floor around it.
const POUF = 'development-pouf-3';
const original = STANDARD_LAYOUT.find(({ id }) => id === POUF)!;

let store: ReturnType<typeof createBuildStore>;
beforeEach(() => {
  vi.useFakeTimers();
  store = createBuildStore();
});
afterEach(() => {
  vi.useRealTimers();
});

const placed = () => store.get().items.find(({ id }) => id === POUF)!;
const rules = () =>
  store.get().held?.check.problems.map(({ rule }) => rule) ?? [];
function movePouf(x: number, z: number) {
  store.select(POUF);
  store.lift();
  store.point(x, z);
  return store.place();
}

describe('moving', () => {
  it('shows a preview and changes the draft only when placed', () => {
    store.select(POUF);
    store.lift();
    store.point(25, 14.5);
    expect(store.get().held?.item).toMatchObject({ x: 25, z: 14.5 });
    expect(placed()).toBe(original);
    expect(hasChanges(store.get())).toBe(false);
    expect(store.place()).toBe(true);
    expect(store.get().held).toBeNull();
    expect(placed()).toEqual({ ...original, x: 25, z: 14.5 });
    expect(hasChanges(store.get())).toBe(true);
  });

  it('snaps to 25 cm, or 5 cm with the fine grid, in whole centimetres', () => {
    store.select(POUF);
    store.lift();
    store.point(25.13, 14.37);
    expect(store.get().held?.item).toMatchObject({ x: 25.25, z: 14.25 });
    store.setFine(true);
    store.point(25.13, 14.37);
    expect(store.get().held?.item).toMatchObject({ x: 25.15, z: 14.35 });
    expect(isLayout([store.get().held!.item])).toBe(true);
  });

  it('moves one step by keyboard and keeps the other direction exact', () => {
    store.select(POUF);
    store.nudge(1, 0);
    expect(store.get().held?.item).toMatchObject({ x: 26.5, z: original.z });
    store.nudge(0, -1);
    expect(store.get().held?.item).toMatchObject({ x: 26.5, z: 14 });
  });

  it('leaves furniture off the grid alone when it is only lifted', () => {
    store.select(POUF);
    store.lift();
    expect(store.place()).toBe(true);
    expect(hasChanges(store.get())).toBe(false);
    expect(store.get().past).toHaveLength(0);
  });

  it('turns by quarters, back to the start after four', () => {
    store.select(POUF);
    const turns = [1, 2, 3, 4].map(() => {
      store.rotate();
      return store.get().held?.item.turn;
    });
    expect(turns).toEqual([1, 2, 3, 0]);
  });

  it('cancels to exactly the earlier place', () => {
    store.select(POUF);
    store.rotate();
    store.point(25, 14.5);
    store.cancel();
    expect(store.get().held).toBeNull();
    expect(store.get().items).toBe(STANDARD_LAYOUT);
    expect(store.get().selectedId).toBe(POUF);
  });

  it('takes the item to another room', () => {
    expect(movePouf(30, 29.5)).toBe(true);
    expect(placed().roomId).toBe('collaboration');
  });
});

describe('invalid places', () => {
  it('reports at once and refuses to place', () => {
    store.select(POUF);
    store.lift();
    // The doorway of Development.
    store.point(23.25, 9.6);
    expect(rules()).toContain('blocks-entrance');
    expect(store.place()).toBe(false);
    expect(store.get().held).not.toBeNull();
    expect(placed()).toBe(original);
  });

  it('says so in a corridor, where nothing can stand', () => {
    store.select(POUF);
    store.lift();
    store.point(20, 8);
    expect(rules()).toContain('outside-room');
  });

  it('finds a closed-off workstation once the item rests', () => {
    store.select(POUF);
    store.lift();
    // Where the employee of the second desk stands.
    store.setFine(true);
    store.point(22.7, 11.8);
    expect(store.get().held).toMatchObject({ complete: false });
    vi.advanceTimersByTime(REST);
    expect(store.get().held?.complete).toBe(true);
    expect(store.get().held?.check.problems).toContainEqual({
      rule: 'place-unreachable',
      items: [],
      target: 'development-2',
    });
  });

  it('also checks that when placed before the item rests', () => {
    store.setFine(true);
    expect(movePouf(22.7, 11.8)).toBe(false);
    expect(rules()).toContain('place-unreachable');
  });

  it('only warns about overlapping rugs', () => {
    store.select('research-rug-round-1');
    store.lift();
    store.point(31, 12.5);
    expect(store.get().held?.check.problems).toEqual([]);
    expect(store.get().held?.check.warnings).toHaveLength(1);
    expect(store.place()).toBe(true);
  });
});

describe('fixed furniture', () => {
  it('can be selected but never lifted, moved or turned', () => {
    for (const { id } of FIXED_ITEMS) {
      store.select(id);
      store.lift();
      store.nudge(1, 0);
      store.rotate();
      store.point(25, 14.5);
      expect(store.place(), id).toBe(false);
      expect(store.get().held, id).toBeNull();
      expect(findItem(store.get(), id)?.id).toBe(id);
    }
    expect(store.get().items).toBe(STANDARD_LAYOUT);
  });
});

describe('history', () => {
  it('undoes and redoes step by step', () => {
    movePouf(25, 14.5);
    movePouf(25.5, 14.5);
    const last = store.get().items;
    store.undo();
    expect(placed().x).toBe(25);
    store.undo();
    expect(store.get().items).toBe(STANDARD_LAYOUT);
    expect(hasChanges(store.get())).toBe(false);
    store.undo();
    store.redo();
    store.redo();
    expect(store.get().items).toBe(last);
    store.redo();
    expect(store.get().items).toBe(last);
  });

  it('forgets what was undone after a new change', () => {
    movePouf(25, 14.5);
    store.undo();
    movePouf(25.5, 14.5);
    expect(store.get().future).toHaveLength(0);
    store.redo();
    expect(placed().x).toBe(25.5);
  });

  it('puts a held item back before undoing', () => {
    movePouf(25, 14.5);
    store.rotate();
    store.undo();
    expect(store.get().held).toBeNull();
    expect(placed()).toBe(original);
  });

  it('keeps the latest 100 steps', () => {
    for (let i = 0; i < 105; i++) movePouf(i % 2 ? 25 : 25.5, 14.5);
    expect(store.get().past).toHaveLength(100);
  });

  it('discards everything at once', () => {
    movePouf(25, 14.5);
    movePouf(25.5, 14.5);
    store.undo();
    store.discard();
    expect(store.get()).toMatchObject({
      items: STANDARD_LAYOUT,
      past: [],
      future: [],
      selectedId: null,
      held: null,
    });
  });

  it('keeps every draft valid', () => {
    movePouf(25, 14.5);
    movePouf(23.25, 9.6);
    movePouf(30, 29.5);
    expect(checkLayout(store.get().items).problems).toEqual([]);
    expect(isLayout(store.get().items)).toBe(true);
  });
});

it('does not check an item that was put back meanwhile', () => {
  store.select(POUF);
  store.lift();
  store.reset();
  vi.advanceTimersByTime(REST);
  expect(store.get().held).toBeNull();
});
