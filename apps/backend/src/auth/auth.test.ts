import { describe, expect, it } from 'vitest';
import { openTestStorage } from '../testing.ts';
import { PASSWORD } from '../testing.ts';
import { createAttempts } from './attempts.ts';
import { createAuth, removePassword } from './auth.ts';
import { hashPassword, verifyPassword } from './password.ts';

describe('password hash', () => {
  it('is salted, slow to guess and holds no password', async () => {
    const [one, two] = await Promise.all([
      hashPassword(PASSWORD),
      hashPassword(PASSWORD),
    ]);
    expect(one).toMatch(/^scrypt\$131072\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
    expect(one).not.toBe(two);
    expect(one).not.toContain(PASSWORD);
    expect(await verifyPassword(PASSWORD, one)).toBe(true);
    expect(await verifyPassword(`${PASSWORD} `, one)).toBe(false);
  });

  it('accepts the same text typed in another way', async () => {
    const hash = await hashPassword('sa\u0303o synthetic');
    expect(await verifyPassword('s\u00e3o synthetic', hash)).toBe(true);
  });

  it('never accepts a damaged hash', async () => {
    await expect(verifyPassword(PASSWORD, '')).rejects.toThrow('damaged');
  });
});

describe('attempts', () => {
  it('wait longer each time, up to a limit', () => {
    let time = 0;
    const attempts = createAttempts(() => time);
    for (let i = 0; i < 5; i++) expect(attempts.start()).toBe(0);
    const waits = Array.from({ length: 8 }, () => {
      const wait = attempts.start();
      time += wait * 1000;
      attempts.start();
      return wait;
    });
    expect(waits).toEqual([30, 60, 120, 240, 480, 900, 900, 900]);
    attempts.succeeded();
    expect(attempts.start()).toBe(0);
  });
});

describe('stored data', () => {
  it('contains neither the password, the session nor the code', async () => {
    const { database } = openTestStorage();
    const codes: string[] = [];
    const auth = createAuth({ database, onSetupCode: (c) => codes.push(c) });
    auth.needsSetup();
    const result = await auth.setUp(codes[0]!.toLowerCase(), PASSWORD);
    if (!result.ok) throw new Error(result.error);
    const stored = JSON.stringify([
      database.prepare('SELECT * FROM users').all(),
      database.prepare('SELECT * FROM sessions').all(),
    ]);
    for (const secret of [
      PASSWORD,
      result.token,
      result.session.csrfToken,
      codes[0]!,
    ]) {
      expect(stored).not.toContain(secret);
    }
    // Signed in after a restart too, and signed out after a reset.
    const restarted = createAuth({
      database,
      onSetupCode: (c) => codes.push(c),
    });
    expect(restarted.state(result.token).status).toBe('signed_in');
    expect(removePassword(database)).toBe(true);
    expect(removePassword(database)).toBe(false);
    expect(restarted.state(result.token).status).toBe('setup_required');
    expect(codes).toHaveLength(2);
    expect(codes[1]).not.toBe(codes[0]);
    database.close();
  });
});
