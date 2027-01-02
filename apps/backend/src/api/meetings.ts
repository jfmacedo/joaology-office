import { PROPOSE_PATH } from '@office/shared';
import { Router, type Response } from 'express';
import {
  readAnother,
  readMeetingChange,
  readMode,
  readNewMeeting,
  readPositions,
  readProposalRequest,
  readRemark,
} from '../meetings/input.ts';
import type { MeetingRefusal, Meetings } from '../meetings/meetings.ts';
import { readVersion } from '../tasks/input.ts';
import { fail } from './http.ts';

/**
 * Only for use below the session and CSRF checks. No employee and no text of a
 * model can reach it, so nobody but the CEO starts a meeting.
 */
export function createMeetingRoutes(meetings: Meetings): Router {
  const router = Router();
  const answer = (response: Response, result: object | MeetingRefusal) => {
    if (typeof result === 'string') fail(response, { error: result });
    else response.json(result);
  };

  router
    .route('/')
    .get((request, response) => {
      const { before, ...others } = request.query;
      if (
        Object.keys(others).length > 0 ||
        (before !== undefined && typeof before !== 'string')
      ) {
        fail(response, { error: 'invalid_request' });
      } else response.json(meetings.list(before));
    })
    .post((request, response) => {
      const meeting = readNewMeeting(request.body);
      if (!meeting) fail(response, { error: 'invalid_request' });
      else answer(response, meetings.add(meeting));
    });

  // Answered when the employee has finished, which can take a minute.
  router.post(PROPOSE_PATH, async (request, response) => {
    const wanted = readProposalRequest(request.body);
    if (!wanted) fail(response, { error: 'invalid_request' });
    else answer(response, await meetings.propose(wanted));
  });

  router
    .route('/:meetingId')
    .get((request, response) => {
      answer(
        response,
        meetings.details(request.params.meetingId) ?? 'not_found',
      );
    })
    .patch((request, response) => {
      const change = readMeetingChange(request.body);
      if (!change) fail(response, { error: 'invalid_request' });
      else answer(response, meetings.change(request.params.meetingId, change));
    });

  router.post('/:meetingId/start', (request, response) => {
    const version = readVersion(request.body);
    if (version === undefined) fail(response, { error: 'invalid_request' });
    else answer(response, meetings.begin(request.params.meetingId, version));
  });

  router.post('/:meetingId/stop', (request, response) => {
    const { meetingId } = request.params;
    // It may only be thought about, and then there is no meeting yet.
    if (meetings.stopProposal(meetingId)) response.status(204).end();
    else answer(response, meetings.pauseOne(meetingId));
  });

  router.post('/:meetingId/finish', (request, response) => {
    answer(response, meetings.finish(request.params.meetingId));
  });

  router.post('/:meetingId/cancel', (request, response) => {
    answer(response, meetings.cancel(request.params.meetingId));
  });

  router.post('/:meetingId/attendance', (request, response) => {
    const mode = readMode(request.body);
    if (!mode) fail(response, { error: 'invalid_request' });
    else answer(response, meetings.attend(request.params.meetingId, mode));
  });

  router.post('/:meetingId/remarks', (request, response) => {
    const remark = readRemark(request.body);
    if (!remark) fail(response, { error: 'invalid_request' });
    else answer(response, meetings.remark(request.params.meetingId, remark));
  });

  router.post('/:meetingId/answers', (request, response) => {
    const wanted = readAnother(request.body);
    if (!wanted) fail(response, { error: 'invalid_request' });
    else
      answer(response, meetings.askAnother(request.params.meetingId, wanted));
  });

  router.post('/:meetingId/skip', (request, response) => {
    const version = readVersion(request.body);
    if (version === undefined) fail(response, { error: 'invalid_request' });
    else {
      answer(response, meetings.skipAnswer(request.params.meetingId, version));
    }
  });

  router.post('/:meetingId/tasks', (request, response) => {
    const positions = readPositions(request.body);
    if (!positions) fail(response, { error: 'invalid_request' });
    else
      answer(response, meetings.addTasks(request.params.meetingId, positions));
  });

  return router;
}
