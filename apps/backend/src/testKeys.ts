import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { KeyStore } from './storage/keychain.ts';

/**
 * Stands in for the Keychain in tests with several processes. It protects
 * nothing, so it only ever holds keys that a test has made.
 */
export function createKeyFile(path: string): KeyStore {
  const load = () =>
    existsSync(path)
      ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>)
      : {};
  const save = (keys: Record<string, string>) => {
    writeFileSync(path, JSON.stringify(keys), { mode: 0o600 });
  };
  return {
    read(id) {
      const key = load()[id];
      return key === undefined ? undefined : Buffer.from(key, 'base64');
    },
    add(id, key) {
      const keys = load();
      if (Object.hasOwn(keys, id)) throw new Error('The key exists already');
      save({ ...keys, [id]: key.toString('base64') });
    },
    remove(id) {
      save(
        Object.fromEntries(
          Object.entries(load()).filter(([known]) => known !== id),
        ),
      );
    },
  };
}
