import type { IncomingHttpHeaders } from 'node:http';

export const SESSION_COOKIE = 'office_session';

const LOCAL_HOST = /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/;

/**
 * Whether a request names this computer. A foreign website can point its own
 * name at 127.0.0.1, but then the browser still sends that name.
 */
export function hasLocalHost({ host }: IncomingHttpHeaders): boolean {
  return host !== undefined && LOCAL_HOST.test(host);
}

/**
 * Whether the interface sent this, and not another website. Browsers don't
 * send an origin for simple reading, so it is only required for the rest.
 */
export function hasTrustedOrigin(
  headers: IncomingHttpHeaders,
  trusted: readonly string[],
  required: boolean,
): boolean {
  const { origin } = headers;
  const site = headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin' && site !== 'none') {
    return false;
  }
  return origin === undefined ? !required : trusted.includes(origin);
}

/** The secret of the session, from the cookie. */
export function sessionToken({
  cookie = '',
}: IncomingHttpHeaders): string | undefined {
  const start = `${SESSION_COOKIE}=`;
  return cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(start))
    ?.slice(start.length);
}
