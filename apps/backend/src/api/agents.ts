import { Router } from 'express';
import {
  readPermissionChange,
  readProfileChange,
  readProfileRestore,
  type Roster,
} from '../agents/roster.ts';
import { fail } from './http.ts';

/**
 * The CEO's view of the stored employees. Only for use below the session and
 * CSRF checks. No agent can reach it.
 */
export function createAgentRoutes(roster: Roster): Router {
  const router = Router();

  router.get('/', (_request, response) => {
    response.json({
      agents: roster.all().map((profile) => ({
        ...profile,
        permissions: roster.grantsOf(profile.id),
      })),
    });
  });

  router.patch('/:agentId', (request, response) => {
    const change = readProfileChange(request.body);
    if (!change) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const result = roster.change(request.params.agentId, change);
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  });

  router.get('/:agentId/versions', (request, response) => {
    const versions = roster.versionsOf(request.params.agentId);
    if (versions) response.json({ versions });
    else fail(response, { error: 'not_found' });
  });

  router.post('/:agentId/restore', (request, response) => {
    const wanted = readProfileRestore(request.body);
    if (!wanted) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const result = roster.restore(request.params.agentId, wanted);
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  });

  router
    .route('/:agentId/permissions')
    .get((request, response) => {
      const view = roster.permissionsOf(request.params.agentId);
      if (view) response.json(view);
      else fail(response, { error: 'not_found' });
    })
    .put((request, response) => {
      const change = readPermissionChange(request.body);
      if (!change) {
        fail(response, { error: 'invalid_request' });
        return;
      }
      const result = roster.setPermissions(request.params.agentId, change);
      if (typeof result === 'string') fail(response, { error: result });
      else response.json(result);
    });

  return router;
}
