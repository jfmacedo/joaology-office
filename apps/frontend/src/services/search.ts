import {
  CSRF_HEADER,
  isSearchResult,
  SEARCH_PATH,
  type SearchResult,
  type SearchScope,
} from '@office/shared';

export type SearchFailure = 'signed_out' | 'unreachable' | 'aborted';

/** Asks the backend. The words are in the body, and so in no address. */
export async function search(
  text: string,
  scope: SearchScope,
  csrfToken: string,
  signal: AbortSignal,
): Promise<SearchResult | SearchFailure> {
  try {
    const response = await fetch(SEARCH_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
      body: JSON.stringify({ text, scope }),
      signal,
    });
    if (response.status === 401 || response.status === 403) return 'signed_out';
    const body: unknown = await response.json();
    return response.ok && isSearchResult(body) ? body : 'unreachable';
  } catch {
    return signal.aborted ? 'aborted' : 'unreachable';
  }
}
