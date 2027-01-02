import {
  APPROVALS_PATH,
  CSRF_HEADER,
  PAUSE_EVERYWHERE_PATH,
  PAUSE_PATH,
  RESUME_PATH,
  type ApprovalDecision,
  type ApprovalRequest,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type ControlFailure =
  'signed_out' | 'unreachable' | 'outdated' | 'paused' | 'unconfirmed';

const FAILURES: Partial<Record<number, ControlFailure>> = {
  401: 'signed_out',
  // The page belongs to an older session.
  403: 'signed_out',
  409: 'outdated',
  423: 'paused',
  503: 'unconfirmed',
};

/** Returns why it didn't work. Success is shown by the live events. */
async function send(
  path: string,
  csrfToken: string,
  body: Readonly<Record<string, string>> = {},
): Promise<ControlFailure | undefined> {
  try {
    const { ok, status } = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify(body),
    });
    return ok ? undefined : (FAILURES[status] ?? 'unreachable');
  } catch {
    return 'unreachable';
  }
}

export const pauseOffice = (csrfToken: string) => send(PAUSE_PATH, csrfToken);

/** This page is signed out too. */
export const pauseEverywhere = (csrfToken: string) =>
  send(PAUSE_EVERYWHERE_PATH, csrfToken);

/** Ends the pause that was shown, and not a newer one. */
export const resumeOffice = (id: string, csrfToken: string) =>
  send(RESUME_PATH, csrfToken, { id });

export const requestTestApproval = (csrfToken: string) =>
  send(`${APPROVALS_PATH}/test`, csrfToken);

/** Decides about exactly what was shown. */
export const decideApproval = (
  { id, digest }: ApprovalRequest,
  decision: ApprovalDecision,
  csrfToken: string,
) => send(`${APPROVALS_PATH}/${id}/decision`, csrfToken, { decision, digest });
