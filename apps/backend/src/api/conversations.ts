import {
  CHAT_LANGUAGES,
  LONGEST_QUESTION,
  type ConversationSummary,
} from '@office/shared';
import { Router, type Response } from 'express';
import type {
  ConversationRefusal,
  Conversations,
} from '../conversations/conversations.ts';
import {
  readConversationChange,
  readNewConversation,
} from '../conversations/input.ts';
import { fail, readTexts } from './http.ts';

/** Talking to the employees. Only for use below the session check. */
export function createChatRoutes(
  conversations: Conversations,
  isPaused: () => boolean,
): Router {
  const router = Router();
  const answer = (
    response: Response,
    result: ConversationSummary | ConversationRefusal,
  ) => {
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  };

  router
    .route('/')
    .get((_request, response) => {
      response.json(conversations.list());
    })
    .post((request, response) => {
      const given = readNewConversation(request.body);
      if (!given) fail(response, { error: 'invalid_request' });
      else answer(response, conversations.create(given));
    })
    .delete((_request, response) => {
      conversations.removeAll();
      response.status(204).end();
    });

  router
    .route('/:conversationId')
    .get(async (request, response) => {
      const { before } = request.query;
      const turnId = before === undefined ? undefined : Number(before);
      if (turnId !== undefined && !Number.isSafeInteger(turnId)) {
        fail(response, { error: 'invalid_request' });
        return;
      }
      const result = await conversations.view(
        request.params.conversationId,
        turnId,
      );
      if (typeof result === 'string') fail(response, { error: result });
      else response.json(result);
    })
    .patch((request, response) => {
      const change = readConversationChange(request.body);
      if (!change) fail(response, { error: 'invalid_request' });
      else {
        answer(
          response,
          conversations.change(request.params.conversationId, change),
        );
      }
    })
    .delete((request, response) => {
      if (conversations.remove(request.params.conversationId)) {
        response.status(204).end();
      } else fail(response, { error: 'not_found' });
    });

  router.post('/:conversationId/stop', (request, response) => {
    conversations.stop(request.params.conversationId);
    response.status(204).end();
  });

  router.post('/:conversationId/messages', (request, response) => {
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
    const { conversationId } = request.params;
    const result = conversations.ask(conversationId, question, language);
    if (typeof result === 'string') {
      fail(response, { error: result });
      return;
    }
    // The answer follows through the live events.
    response.status(202).end();
  });

  return router;
}
