import type { Memory } from '@office/shared';
import { Router, type Response } from 'express';
import {
  readAgentId,
  readMemoryChange,
  readMode,
  readNewMemory,
  readSuggestionRequest,
} from '../memories/input.ts';
import type { Memories, MemoryRefusal } from '../memories/memories.ts';
import { fail } from './http.ts';

/**
 * What the employees remember. Only for use below the session and CSRF checks:
 * no agent and no text of a model can reach it.
 */
export function createMemoryRoutes(memories: Memories): Router {
  const router = Router();
  const answer = (response: Response, result: Memory | MemoryRefusal) => {
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  };

  router
    .route('/')
    .get((_request, response) => {
      response.json(memories.list());
    })
    .post((request, response) => {
      const memory = readNewMemory(request.body);
      if (!memory) fail(response, { error: 'invalid_request' });
      else answer(response, memories.add(memory));
    });

  router.put('/mode', (request, response) => {
    const mode = readMode(request.body);
    const problem = mode ? memories.chooseMode(mode) : 'invalid_request';
    if (problem) fail(response, { error: problem });
    else response.status(204).end();
  });

  // Answered when the employee has finished, which can take a minute.
  router.post('/suggest', async (request, response) => {
    const wanted = readSuggestionRequest(request.body);
    if (!wanted) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const result = await memories.suggest(wanted);
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  });

  router.post('/suggest/stop', (request, response) => {
    const agentId = readAgentId(request.body);
    if (agentId === undefined) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    memories.stop(agentId);
    response.status(204).end();
  });

  router.delete('/suggestions/:suggestionId', (request, response) => {
    if (memories.refuseSuggestion(request.params.suggestionId)) {
      response.status(204).end();
    } else fail(response, { error: 'not_found' });
  });

  router
    .route('/:memoryId')
    .patch((request, response) => {
      const change = readMemoryChange(request.body);
      if (!change) fail(response, { error: 'invalid_request' });
      else answer(response, memories.change(request.params.memoryId, change));
    })
    .delete((request, response) => {
      if (memories.remove(request.params.memoryId)) response.status(204).end();
      else fail(response, { error: 'not_found' });
    });

  return router;
}
