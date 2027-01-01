/** Names such as localhost are refused, because they can be redirected. */
const LOOPBACK = ['127.0.0.1', '[::1]'];

/** An address of this computer, such as http://127.0.0.1:11434. */
export function readLocalUrl(text: string): URL {
  const url = URL.canParse(text) ? new URL(text) : undefined;
  if (
    url?.protocol !== 'http:' ||
    !LOOPBACK.includes(url.hostname) ||
    // Nothing else, such as a user name, a path or a query.
    `${url.origin}/` !== url.href
  ) {
    throw new Error(
      'The AI address must be on this computer, such as http://127.0.0.1:11434',
    );
  }
  return url;
}
