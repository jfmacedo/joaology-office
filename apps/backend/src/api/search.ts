import { SEARCH_LENGTH, SEARCH_SCOPES } from '@office/shared';
import { Router } from 'express';
import type { Search } from '../search/search.ts';
import { fail, readTexts } from './http.ts';

/** Only for use below the session check. */
export function createSearchRoutes(search: Search): Router {
  const router = Router();
  router.post('/', async (request, response) => {
    const texts = readTexts(request, ['text', 'scope'], SEARCH_LENGTH.max);
    const scope = SEARCH_SCOPES.find((one) => one === texts?.scope);
    const text = texts?.text.trim() ?? '';
    if (!scope || text.length < SEARCH_LENGTH.min) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const controller = new AbortController();
    // The CEO typed on, or closed the page.
    response.once('close', () => {
      controller.abort();
    });
    try {
      response.json(await search.find(text, scope, controller.signal));
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    }
  });
  return router;
}
