import { DAMAGED_ENTRIES_HEADER, isExportRequest } from '@office/shared';
import { Router } from 'express';
import type { Auth, Session } from '../auth/auth.ts';
import type { Privacy } from '../privacy/privacy.ts';
import { fail } from './http.ts';

/** Only for use below the session and CSRF checks. No agent can reach it. */
export function createPrivacyRoutes(
  privacy: Privacy,
  auth: Pick<Auth, 'confirm' | 'isOpen'>,
): Router {
  const router = Router();

  router.get('/', (_request, response) => {
    response.json(privacy.overview());
  });

  // The password again, because the file is readable for everybody.
  router.post('/export', async (request, response) => {
    const wanted: unknown = request.body;
    if (!isExportRequest(wanted)) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const refused = await auth.confirm(wanted.password);
    if (refused) {
      fail(response, refused);
      return;
    }
    // Signed out while the password was checked.
    if (!auth.isOpen((response.locals.session as Session).id)) {
      fail(response, { error: 'not_authenticated' });
      return;
    }
    const { text, damaged } = privacy.export(wanted.kinds);
    response
      .set({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment',
        [DAMAGED_ENTRIES_HEADER]: String(damaged),
      })
      .send(text);
  });

  return router;
}
