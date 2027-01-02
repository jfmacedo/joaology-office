import {
  DAMAGED_ENTRIES_HEADER,
  isCopiesRequest,
  isDeletionRequest,
  isDeletionTarget,
  isExportRequest,
  isRetentionRequest,
  isRetentionRules,
  type ApiErrorCode,
} from '@office/shared';
import { Router, type Response } from 'express';
import type { Auth, Session } from '../auth/auth.ts';
import type { Deletion } from '../privacy/deletion.ts';
import type { Privacy } from '../privacy/privacy.ts';
import type { Retention } from '../privacy/retention.ts';
import type { UpgradeCopies } from '../privacy/upgradeCopies.ts';
import { fail } from './http.ts';

/** Only for use below the session and CSRF checks. No agent can reach it. */
export function createPrivacyRoutes(
  privacy: Privacy,
  deletion: Deletion,
  auth: Pick<Auth, 'confirm' | 'isOpen'>,
  /** Missing without a folder for backups. */
  cleanup?: { retention: Retention; copies: UpgradeCopies },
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

  if (!cleanup) return router;
  const { retention, copies } = cleanup;
  const done = (response: Response, refusal: ApiErrorCode | undefined) => {
    if (refusal) fail(response, { error: refusal });
    else response.status(204).end();
  };

  router.post('/retention/preview', async (request, response) => {
    const rules: unknown = request.body;
    if (isRetentionRules(rules)) response.json(await retention.preview(rules));
    else fail(response, { error: 'invalid_request' });
  });

  router
    .route('/retention')
    .get((_request, response) => {
      response.json(retention.state());
    })
    // The password again, because data goes by itself from then on.
    .post(async (request, response) => {
      const wanted: unknown = request.body;
      if (!isRetentionRequest(wanted)) {
        fail(response, { error: 'invalid_request' });
        return;
      }
      if (!(await isConfirmed(response, wanted.password))) return;
      done(response, await retention.activate(wanted));
    })
    // Without the password, because then everything stays.
    .delete((_request, response) => {
      retention.turnOff();
      done(response, undefined);
    });

  router.post('/copies/preview', (_request, response) => {
    response.json(copies.preview());
  });

  router.post('/copies', async (request, response) => {
    const wanted: unknown = request.body;
    if (!isCopiesRequest(wanted)) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    if (!(await isConfirmed(response, wanted.password))) return;
    done(response, copies.delete(wanted));
  });

  return router;
}
