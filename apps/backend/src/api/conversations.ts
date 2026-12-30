import {
  CHAT_LANGUAGES,
  LONGEST_QUESTION,
  type ChatEvent,
  type Employee,
} from '@office/shared';
import { Router, type Response } from 'express';
import { findAgent } from '../agents/instructions.ts';
import type { Conversations } from '../conversations/conversations.ts';
import { fail, readTexts } from './http.ts';

interface ChatRoutesOptions {
  conversations: Conversations;
  /** Checked while an answer is written, which can take minutes. */
  isSignedIn: (response: Response) => boolean;
}

/** Talking to an employee. Only for use below the session check. */
export function createChatRoutes({
  conversations,
  isSignedIn,
}: ChatRoutesOptions): Router {
  const router = Router();
  const agentOf = (response: Response) => response.locals.agent as Employee;

  router.param('agentId', (_request, response, next, agentId: string) => {
    const agent = findAgent(agentId);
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

  router.post('/:agentId/messages', async (request, response) => {
    const texts = readTexts(request, ['text', 'language'], LONGEST_QUESTION);
    const language = CHAT_LANGUAGES.find((one) => one === texts?.language);
    const question = texts?.text.trim();
    if (!question || !language) {
      fail(response, { error: 'invalid_request' });
      return;
    }
    const agent = agentOf(response);
    let open = true;
    const leave = () => {
      if (!open) return;
      open = false;
      conversations.stop(agent.id);
    };
    // The page was closed or reloaded, so nobody waits for the answer.
    response.once('close', leave);
    // One JSON object on each line, as soon as it is known.
    response.type('application/x-ndjson');
    await conversations.ask(agent, question, language, (event: ChatEvent) => {
      if (!open) return;
      if (isSignedIn(response)) {
        response.write(`${JSON.stringify(event)}\n`);
      } else {
        leave();
        response.end();
      }
    });
    open = false;
    response.end();
  });

  return router;
}
