import {
  CHAT_LANGUAGES,
  LONGEST_QUESTION,
  type AgentProfile,
} from '@office/shared';
import { Router, type Response } from 'express';
import type { Roster } from '../agents/roster.ts';
import type { Conversations } from '../conversations/conversations.ts';
import { fail, readTexts } from './http.ts';

/** Talking to an employee. Only for use below the session check. */
export function createChatRoutes(
  conversations: Conversations,
  roster: Pick<Roster, 'find'>,
  isPaused: () => boolean,
): Router {
  const router = Router();
  const agentOf = (response: Response) => response.locals.agent as AgentProfile;

  router.param('agentId', (_request, response, next, agentId: string) => {
    const agent = roster.find(agentId);
    if (!agent) {
      fail(response, { error: 'not_found' });
      return;
    }
    response.locals.agent = agent;
    next();
  });

  router
    .route('/:agentId')
    .get(async (_request, response) => {
      response.json(await conversations.view(agentOf(response)));
    })
    .delete((_request, response) => {
      conversations.clear(agentOf(response).id);
      response.status(204).end();
    });

  router.post('/:agentId/stop', (_request, response) => {
    conversations.stop(agentOf(response).id);
    response.status(204).end();
  });

  router.post('/:agentId/messages', (request, response) => {
    const texts = readTexts(request, ['text', 'language'], LONGEST_QUESTION);
    const language = CHAT_LANGUAGES.find((one) => one === texts?.language);
    const question = texts?.text.trim();
    if (!question || !language) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    // The queue refuses it too. This way the message stays in the field.
    if (isPaused()) {
      fail(response, { error: 'office_paused' });
      return;
    }
    if (!conversations.ask(agentOf(response), question, language)) {
      fail(response, { error: 'already_answering' });
      return;
    }
    // The answer follows through the live events.
    response.status(202).end();
  });

  return router;
}
