import {
  FILE_DETAILS_HEADER,
  LARGEST_FILE,
  typeOfFile,
  type NewFile,
  type OfficeFile,
} from '@office/shared';
import express, {
  Router,
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { FileRefusal, Files } from '../files/files.ts';
import { readFileChange, readNewFile, readResultFile } from '../files/input.ts';
import { fail } from './http.ts';

/** The browser may only save it, and never show or run it as a page. */
const CONTENT_HEADERS = {
  'Content-Type': 'application/octet-stream',
  'Content-Disposition': 'attachment',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** Before the content is read, so that nothing is received in vain. */
const readDetails: RequestHandler = (request, response, next) => {
  const file = readNewFile(request.get(FILE_DETAILS_HEADER));
  if (!file) fail(response, { error: 'invalid_request' });
  else if (!typeOfFile(file.path))
    fail(response, { error: 'unsupported_file' });
  else {
    response.locals.file = file;
    next();
  }
};

const handleUploadError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  const isTooLarge =
    error instanceof Error &&
    'type' in error &&
    error.type === 'entity.too.large';
  if (isTooLarge) fail(response, { error: 'file_too_large' });
  else next(error);
};

/**
 * The CEO's files. Only for use below the session and CSRF checks. No agent
 * and no text of a model can reach it.
 */
export function createFileRoutes(files: Files): Router {
  const router = Router();
  const answer = (response: Response, result: OfficeFile | FileRefusal) => {
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  };

  router.get('/', (_request, response) => {
    response.json(files.list());
  });

  router.post(
    '/',
    readDetails,
    express.raw({
      type: 'application/octet-stream',
      limit: LARGEST_FILE,
      inflate: false,
    }),
    handleUploadError,
    (request: Request, response: Response) => {
      const content: unknown = request.body;
      if (!Buffer.isBuffer(content)) {
        fail(response, { error: 'invalid_request' });
        return;
      }
      answer(response, files.add(response.locals.file as NewFile, content));
    },
  );

  router.post('/from-task', (request, response) => {
    const file = readResultFile(request.body);
    if (!file) fail(response, { error: 'invalid_request' });
    else answer(response, files.addResult(file));
  });

  router.get('/:fileId/content', (request, response) => {
    const content = files.content(request.params.fileId);
    if (typeof content === 'string') {
      fail(response, { error: content });
      return;
    }
    response.set({
      ...CONTENT_HEADERS,
      'Content-Length': String(content.length),
    });
    response.end(content);
  });

  router
    .route('/:fileId')
    .patch((request, response) => {
      const change = readFileChange(request.body);
      if (!change) fail(response, { error: 'invalid_request' });
      else answer(response, files.change(request.params.fileId, change));
    })
    .delete((request, response) => {
      if (files.remove(request.params.fileId)) response.status(204).end();
      else fail(response, { error: 'not_found' });
    });

  return router;
}
