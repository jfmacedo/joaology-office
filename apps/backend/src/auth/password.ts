import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/**
 * scrypt is built into Node. These are the values that OWASP recommends: each
 * guess needs 128 MB of memory. They are stored with the hash, so they can be
 * raised later.
 */
const COST = 2 ** 17;
const BLOCK_SIZE = 8;
const PARALLEL = 1;
const HASH_BYTES = 32;

function derive(
  password: string,
  salt: Buffer,
  { N, r, p }: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      // The same text can be typed as different characters.
      password.normalize('NFKC'),
      salt,
      HASH_BYTES,
      { N, r, p, maxmem: 256 * N * r },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLEL,
  });
  return [
    'scrypt',
    COST,
    BLOCK_SIZE,
    PARALLEL,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [name, N, r, p, salt = '', hash = ''] = stored.split('$');
  const expected = Buffer.from(hash, 'base64url');
  if (name !== 'scrypt' || expected.length !== HASH_BYTES) {
    throw new Error('The stored password hash is damaged');
  }
  const key = await derive(password, Buffer.from(salt, 'base64url'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(key, expected);
}
