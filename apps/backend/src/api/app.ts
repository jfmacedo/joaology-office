import { HEALTH_PATH, type HealthResponse } from '@office/shared';
import express, { type Express } from 'express';

/**
 * Creates the API without starting it.
 * Only the health check exists. Authentication must be added before any
 * endpoint that reads or changes data.
 */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get(HEALTH_PATH, (_request, response) => {
    const body: HealthResponse = { status: 'ok' };
    response.json(body);
  });

  app.use((_request, response) => {
    response.status(404).json({ error: 'not_found' });
  });

  return app;
}
