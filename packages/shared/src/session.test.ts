import { describe, expect, it } from 'vitest';
import { isApiError, isSessionState } from './session.ts';

describe('answers of the API', () => {
  it('accepts valid ones', () => {
    expect(isSessionState({ status: 'signed_out' })).toBe(true);
    expect(isSessionState({ status: 'setup_required' })).toBe(true);
    expect(
      isSessionState({ status: 'signed_in', csrfToken: 'x', expiresAt: 1 }),
    ).toBe(true);
    expect(isApiError({ error: 'too_many_attempts', retryAfter: 5 })).toBe(
      true,
    );
  });

  it.each([
    null,
    'signed_in',
    {},
    { status: 'signed_in' },
    { status: 'admin' },
  ])('rejects the state %j', (value) => {
    expect(isSessionState(value)).toBe(false);
  });

  it.each([
    null,
    {},
    { error: '<b>' },
    { error: 'not_found', retryAfter: '5' },
  ])('rejects the error %j', (value) => {
    expect(isApiError(value)).toBe(false);
  });
});
