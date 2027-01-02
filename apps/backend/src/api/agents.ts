import { Router } from 'express';
import { readProfileChange, type Roster } from '../agents/roster.ts';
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

  return router;
}
