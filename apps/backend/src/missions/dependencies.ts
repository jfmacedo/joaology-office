/** What needs what. Both are positions in a plan, or IDs of tasks. */
export type Needs<Key> = ReadonlyMap<Key, readonly Key[]>;

/**
 * Whether all of it can be done one after the other: everything that is needed
 * exists, nothing is needed twice, and nothing needs itself, also not by way of
 * others. Such a circle would wait forever.
 */
export function canBeOrdered<Key>(needs: Needs<Key>): boolean {
  for (const needed of needs.values()) {
    if (new Set(needed).size !== needed.length) return false;
    if (!needed.every((one) => needs.has(one))) return false;
  }
  const done = new Set<Key>();
  for (;;) {
    const ready = [...needs].filter(
      ([one, needed]) => !done.has(one) && needed.every((at) => done.has(at)),
    );
    if (ready.length === 0) return done.size === needs.size;
    for (const [one] of ready) done.add(one);
  }
}
