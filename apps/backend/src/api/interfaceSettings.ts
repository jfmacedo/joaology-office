import {
  isInterfaceValues,
  LONGEST_INTERFACE_SETTINGS,
  type InterfaceSettings,
} from '@office/shared';
import { Router, text } from 'express';
import type { Storage } from '../storage/database.ts';
import { fail } from './http.ts';

const PLACE = ['interface_settings', 'content'];

/** What the CEO has chosen in the browser, encrypted like other texts. */
export function createInterfaceSettings(
  { database, cipher }: Storage,
  now: () => number = Date.now,
) {
  return {
    read(): InterfaceSettings {
      const row = database
        .prepare('SELECT content, restored FROM interface_settings')
        .get();
      try {
        const values: unknown = row
          ? JSON.parse(cipher.open(PLACE, row.content))
          : null;
        if (isInterfaceValues(values)) {
          return { values, restored: row?.restored === 1 };
        }
      } catch {
        // The browser has its own, and saves them again.
      }
      return { values: null, restored: false };
    },
    save(values: InterfaceSettings['values']) {
      database
        .prepare(
          `INSERT INTO interface_settings (id, content, restored, updated_at)
           VALUES (1, ?, 0, ?)
           ON CONFLICT (id) DO UPDATE SET content = excluded.content,
             restored = 0, updated_at = excluded.updated_at`,
        )
        .run(cipher.seal(PLACE, JSON.stringify(values)), now());
    },
  };
}

/** Only for use below the session and CSRF checks. */
export function createInterfaceSettingsRoutes(storage: Storage): Router {
  const settings = createInterfaceSettings(storage);
  const router = Router();
  router.get('/', (_request, response) => {
    response.json(settings.read());
  });
  // As text, because a logo is longer than other requests may be.
  router.put(
    '/',
    text({ limit: LONGEST_INTERFACE_SETTINGS }),
    (request, response) => {
      let values: unknown;
      try {
        values = JSON.parse(String(request.body));
      } catch {
        values = undefined;
      }
      if (!isInterfaceValues(values)) {
        fail(response, { error: 'invalid_request' });
        return;
      }
      settings.save(values);
      response.status(204).end();
    },
  );
  return router;
}
