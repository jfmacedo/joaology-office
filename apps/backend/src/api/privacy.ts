import {
  DAMAGED_ENTRIES_HEADER,
  isDeletionRequest,
  isDeletionTarget,
  isExportRequest,
} from '@office/shared';
import { Router, type Response } from 'express';
import type { Auth, Session } from '../auth/auth.ts';
import type { Deletion } from '../privacy/deletion.ts';
import type { Privacy } from '../privacy/privacy.ts';
import { fail } from './http.ts';

/** Only for use below the session and CSRF checks. No agent can reach it. */
export function createPrivacyRoutes(
  privacy: Privacy,
  deletion: Deletion,
  auth: Pick<Auth, 'confirm' | 'isOpen'>,
): Router {
  const router = Router();

  /** Whether it is the CEO who asks. Otherwise it has answered. */
  async function isConfirmed(response: Response, password: string) {
    const refused = await auth.confirm(password);
    if (refused) {
      fail(response, refused);
      return false;
    }
    // Signed out while the password was checked.
    if (!auth.isOpen((response.locals.session as Session).id)) {
      fail(response, { error: 'not_authenticated' });
      return false;
    }
    return true;
  }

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
    if (!(await isConfirmed(response, wanted.password))) return;
    const { text, damaged } = privacy.export(wanted.kinds);
    response
      .set({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment',
        [DAMAGED_ENTRIES_HEADER]: String(damaged),
      })
      .send(text);
  });

  router.post('/deletion/preview', (request, response) => {
    const target: unknown = request.body;
    if (!isDeletionTarget(target)) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const preview = deletion.preview(target);
    if (typeof preview === 'string') fail(response, { error: preview });
    else response.json(preview);
  });

  // The password again, because nothing can bring it back.
  router.post('/deletion', async (request, response) => {
    const wanted: unknown = request.body;
    if (!isDeletionRequest(wanted)) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    if (!(await isConfirmed(response, wanted.password))) return;
    const refusal = deletion.delete(wanted);
    if (refusal) fail(response, { error: refusal });
    else response.status(204).end();
  });

  return router;
}
