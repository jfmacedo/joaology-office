import {
  DELEGATES_PATH,
  PLAN_PATH,
  REPORT_PATH,
  type Task,
} from '@office/shared';
import { Router, type Response } from 'express';
import {
  readAcceptance,
  readNewTask,
  readPlanId,
  readReportRequest,
  readTaskChange,
  readVersion,
} from '../tasks/input.ts';
import type { TaskRefusal, Tasks } from '../tasks/tasks.ts';
import { fail } from './http.ts';

/**
 * The CEO's tasks. Only for use below the session and CSRF checks. No agent
 * and no text of a model can reach it.
 */
export function createTaskRoutes(tasks: Tasks): Router {
  const router = Router();
  const answer = (response: Response, result: Task | TaskRefusal) => {
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  };

  router
    .route('/')
    .get((_request, response) => {
      response.json({ tasks: tasks.list() });
    })
    .post((request, response) => {
      const task = readNewTask(request.body);
      if (!task) fail(response, { error: 'invalid_request' });
      else answer(response, tasks.add(task));
    });

  // Before the tasks, whose IDs never look like this.
  router.get(DELEGATES_PATH, (_request, response) => {
    response.json({ delegates: tasks.delegates() });
  });

  router
    .route('/:taskId')
    .get((request, response) => {
      const details = tasks.details(request.params.taskId);
      if (details) response.json(details);
      else fail(response, { error: 'not_found' });
    })
    .patch((request, response) => {
      const change = readTaskChange(request.body);
      if (!change) fail(response, { error: 'invalid_request' });
      else answer(response, tasks.change(request.params.taskId, change));
    });

  router.post('/:taskId/start', (request, response) => {
    const version = readVersion(request.body);
    if (version === undefined) fail(response, { error: 'invalid_request' });
    else answer(response, tasks.enqueue(request.params.taskId, version));
  });

  router.post(`/:taskId${REPORT_PATH}`, (request, response) => {
    const wanted = readReportRequest(request.body);
    if (!wanted) fail(response, { error: 'invalid_request' });
    else answer(response, tasks.combine(request.params.taskId, wanted));
  });

  router.post('/:taskId/cancel', (request, response) => {
    answer(response, tasks.cancel(request.params.taskId));
  });

  router.post(`/:taskId${PLAN_PATH}/accept`, (request, response) => {
    const acceptance = readAcceptance(request.body);
    if (!acceptance) fail(response, { error: 'invalid_request' });
    else answer(response, tasks.acceptPlan(request.params.taskId, acceptance));
  });

  router.post(`/:taskId${PLAN_PATH}/reject`, (request, response) => {
    const planId = readPlanId(request.body);
    if (!planId) fail(response, { error: 'invalid_request' });
    else answer(response, tasks.rejectPlan(request.params.taskId, planId));
  });

  return router;
}
