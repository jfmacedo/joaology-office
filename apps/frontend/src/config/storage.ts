// Choices kept in this browser. Never store secrets or personal data here.

type StorageSource = () => Storage;
const browserStorage: StorageSource = () => window.localStorage;

/** The choice made earlier in this browser. Storage may be blocked. */
export function loadChoice<Choice extends string>(
  key: string,
  isChoice: (value: unknown) => value is Choice,
  otherwise: Choice,
  storage: StorageSource = browserStorage,
): Choice {
  try {
    const saved = storage().getItem(key);
    return isChoice(saved) ? saved : otherwise;
  } catch {
    return otherwise;
  }
}

export function saveChoice(
  key: string,
  choice: string,
  storage: StorageSource = browserStorage,
): void {
  try {
    storage().setItem(key, choice);
  } catch {
    // The choice then lasts until the page is closed.
  }
}
