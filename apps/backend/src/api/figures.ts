import { Router } from 'express';
import type { FigureCounter } from '../figures/figures.ts';
import { fail } from './http.ts';

/** Only for use below the session check. Reads, and changes nothing. */
export function createFigureRoutes(figures: Pick<FigureCounter, 'since'>) {
  const router = Router();
  router.get('/', ({ query }, response) => {
    const { since, ...others } = query;
    if (
      typeof since !== 'string' ||
      !/^\d{1,15}$/.test(since) ||
      Object.keys(others).length > 0
    ) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    response.json(figures.since(Number(since)));
  });
  return router;
}
