import { FIGURES_PATH, isFigures, type Figures } from '@office/shared';

/** Undefined if the backend gave no valid answer. */
export async function loadFigures(since: number): Promise<Figures | undefined> {
  try {
    const response = await fetch(`${FIGURES_PATH}?since=${String(since)}`, {
      cache: 'no-store',
    });
    if (!response.ok) return undefined;
    const body: unknown = await response.json();
    return isFigures(body) && body.since === since ? body : undefined;
  } catch {
    return undefined;
  }
}
