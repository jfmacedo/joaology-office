import {
  APPROVAL_DECISIONS,
  APPROVALS_PATH,
  PAUSE_PATH,
  RESUME_PATH,
} from '@office/shared';
import { Router } from 'express';
import type { Session } from '../auth/auth.ts';
import type { Approvals } from '../supervision/approvals.ts';
import type { OfficeControl } from '../supervision/control.ts';
import { fail, readTexts } from './http.ts';

export interface Supervision {
  control: OfficeControl;
  approvals: Approvals;
}

/** The CEO's controls. Only for use below the session and CSRF checks. */
export function createSupervisionRoutes({
  control,
  approvals,
}: Supervision): Router {
  const router = Router();

  router.post(PAUSE_PATH, (_request, response) => {
    control.pause();
    response.status(204).end();
  });

  router.post(RESUME_PATH, (request, response) => {
    const texts = readTexts(request, ['id']);
    if (!texts) fail(response, { error: 'invalid_request' });
    else {
      const refusal = control.resume(texts.id);
      if (refusal) fail(response, { error: refusal });
      else response.status(204).end();
    }
  });

  router.post(`${APPROVALS_PATH}/test`, (_request, response) => {
    if (approvals.proposeTest().outcome === 'denied') {
      fail(response, { error: 'office_paused' });
      return;
    }
    response.status(204).end();
  });

  router.post(`${APPROVALS_PATH}/:id/decision`, (request, response) => {
    const texts = readTexts(request, ['decision', 'digest']);
    const decision = APPROVAL_DECISIONS.find((one) => one === texts?.decision);
    if (!texts || !decision) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const { id: sessionId } = response.locals.session as Session;
    const { id } = request.params;
    if (!approvals.decide(id, texts.digest, decision, sessionId)) {
      fail(response, { error: 'outdated' });
      return;
    }
    response.status(204).end();
  });

  return router;
}
