import { Router } from 'express';
import {
  readSettingsChange,
  type ModelSettingsControl,
} from '../ai/modelSettings.ts';
import { fail } from './http.ts';

/**
 * Which model answers for whom. Only for use below the session and CSRF
 * checks. No agent and no text of a model can reach it. It names no secrets,
 * because there are none in the settings.
 */
export function createAiSettingsRoutes(models: ModelSettingsControl): Router {
  const router = Router();
  router
    .route('/')
    .get(async (_request, response) => {
      response.json(await models.view());
    })
    .put(async (request, response) => {
      const change = readSettingsChange(request.body);
      if (!change) {
        fail(response, { error: 'invalid_request' });
        return;
      }
      const result = await models.change(change);
      if (typeof result === 'string') fail(response, { error: result });
      else response.json(result);
    });
  return router;
}
