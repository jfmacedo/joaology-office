import {
  isBackupSettings,
  LONGEST_DESTINATION,
  type ApiErrorCode,
  type BackupChoices,
} from '@office/shared';
import { Router, type Response } from 'express';
import type { Auth } from '../auth/auth.ts';
import type { Backups } from '../backups/backups.ts';
import { fail, readTexts } from './http.ts';

function readChoices(body: unknown): BackupChoices | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { destination, ...settings } = body as Partial<Record<string, unknown>>;
  if (
    Object.keys(settings).length !== 4 ||
    !isBackupSettings(settings) ||
    (destination !== null &&
      (typeof destination !== 'string' ||
        destination === '' ||
        destination.length > LONGEST_DESTINATION))
  ) {
    return undefined;
  }
  return { ...settings, destination };
}

/** Only for use below the session and CSRF checks. No agent can reach it. */
export function createBackupRoutes(
  backups: Backups,
  auth: Pick<Auth, 'confirm'>,
): Router {
  const router = Router();
  const answer = (
    response: Response,
    problem: ApiErrorCode | undefined,
    status = 204,
  ) => {
    if (problem) fail(response, { error: problem });
    else response.status(status).end();
  };

  router
    .route('/')
    .get(async (_request, response) => {
      response.json(await backups.overview());
    })
    .post((_request, response) => {
      answer(response, backups.create(), 202);
    });

  router.put('/settings', async (request, response) => {
    const choices = readChoices(request.body);
    answer(
      response,
      choices ? await backups.choose(choices) : 'invalid_request',
    );
  });

  router.post('/:backupId/verify', async (request, response) => {
    answer(response, await backups.verify(request.params.backupId));
  });

  router.post('/:backupId/test', async (request, response) => {
    answer(response, await backups.test(request.params.backupId));
  });

  // The password again, because this replaces everything.
  router.post('/:backupId/restore', async (request, response) => {
    const texts = readTexts(request, ['password']);
    if (!texts) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const refused = await auth.confirm(texts.password);
    if (refused) fail(response, refused);
    else answer(response, await backups.restore(request.params.backupId), 202);
  });

  router.delete('/:backupId', async (request, response) => {
    answer(response, await backups.remove(request.params.backupId));
  });

  return router;
}
