export const HEALTH_PATH = '/api/health';

export interface HealthResponse {
  status: 'ok';
}

/** Validates an untrusted response body before it is used. */
export function isHealthResponse(value: unknown): value is HealthResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    value.status === 'ok'
  );
}
