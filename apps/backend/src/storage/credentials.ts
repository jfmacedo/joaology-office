import type { DatabaseSync } from 'node:sqlite';
import type { Cipher } from './cipher.ts';

/**
 * Sign-in data of outside services, always encrypted. Nothing uses it until a
 * provider is added with the owner's approval (P24). It is never logged, sent
 * to the interface or given to an agent.
 */
export function createCredentials(
  database: DatabaseSync,
  cipher: Cipher,
  now: () => number = Date.now,
) {
  const place = (id: string) => ['credentials', id, 'secret'];
  return {
    save(id: string, secret: string) {
      if (!secret) throw new Error('Nothing to save');
      database
        .prepare(
          `INSERT INTO credentials (id, secret, updated_at) VALUES (?, ?, ?)
           ON CONFLICT (id) DO UPDATE
           SET secret = excluded.secret, updated_at = excluded.updated_at`,
        )
        .run(id, cipher.seal(place(id), secret), now());
    },
    read(id: string): string | undefined {
      const row = database
        .prepare('SELECT secret FROM credentials WHERE id = ?')
        .get(id);
      return row && cipher.open(place(id), row.secret);
    },
    remove(id: string) {
      database.prepare('DELETE FROM credentials WHERE id = ?').run(id);
    },
  };
}
