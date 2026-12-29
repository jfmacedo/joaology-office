import { describe, expect, it } from 'vitest';
import { isHealthResponse } from './health.ts';

describe('isHealthResponse', () => {
  it('accepts a valid response', () => {
    expect(isHealthResponse({ status: 'ok' })).toBe(true);
  });

  it.each([null, undefined, 'ok', [], {}, { status: 'down' }])(
    'rejects %j',
    (value) => {
      expect(isHealthResponse(value)).toBe(false);
    },
  );
});
