import { HEALTH_PATH, isHealthResponse } from '@office/shared';

/** Returns true only if the backend answers with a valid health response. */
export async function checkBackend(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(HEALTH_PATH, signal ? { signal } : {});
    return response.ok && isHealthResponse(await response.json());
  } catch {
    return false;
  }
}
