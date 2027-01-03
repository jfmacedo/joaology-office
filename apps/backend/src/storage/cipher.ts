import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

/** AES-256-GCM hides the content and also notices every change to it. */
const ALGORITHM = 'aes-256-gcm';
export const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
/** First byte of everything encrypted, so that the method can change later. */
const FORMAT = 1;

/** Never says what was inside or which key was used. */
export class DecryptionError extends Error {
  constructor() {
    super('Encrypted data was changed or belongs to another key');
  }
}

export const createKey = () => randomBytes(KEY_BYTES);

/** The same place always gives the same bytes, and no two places do. */
const placeBytes = (place: readonly string[]) =>
  Buffer.from(JSON.stringify(['joaology-office', ...place]));

/** A separate key for each use, made from one with full strength. */
export function deriveKey(secret: Buffer, use: string, salt = ''): Buffer {
  return Buffer.from(
    hkdfSync('sha256', secret, salt, `joaology-office ${use}`, KEY_BYTES),
  );
}

/** The place, such as table, row and column, is needed again to open it. */
export function encrypt(
  key: Buffer,
  place: readonly string[],
  content: Buffer,
): Buffer {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, nonce, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(placeBytes(place));
  const body = Buffer.concat([cipher.update(content), cipher.final()]);
  return Buffer.concat([Buffer.of(FORMAT), nonce, cipher.getAuthTag(), body]);
}

export function decrypt(
  key: Buffer,
  place: readonly string[],
  sealed: Uint8Array,
): Buffer {
  const bytes = Buffer.from(sealed);
  const start = 1 + NONCE_BYTES + TAG_BYTES;
  if (bytes.length < start || bytes[0] !== FORMAT) throw new DecryptionError();
  try {
    const decipher = createDecipheriv(
      ALGORITHM,
      key,
      bytes.subarray(1, 1 + NONCE_BYTES),
      { authTagLength: TAG_BYTES },
    );
    decipher.setAAD(placeBytes(place));
    decipher.setAuthTag(bytes.subarray(1 + NONCE_BYTES, start));
    return Buffer.concat([
      decipher.update(bytes.subarray(start)),
      decipher.final(),
    ]);
  } catch {
    throw new DecryptionError();
  }
}

/** Protects the texts in the database and the copies of it. */
export function createCipher(keyId: string, dataKey: Buffer) {
  const fields = deriveKey(dataKey, 'fields');
  const files = deriveKey(dataKey, 'files');
  const backups = deriveKey(dataKey, 'backups');
  return {
    /** Names the key without telling anything about it. */
    keyId,
    seal: (place: readonly string[], text: string) =>
      encrypt(fields, place, Buffer.from(text)),
    open(place: readonly string[], sealed: unknown): string {
      if (!(sealed instanceof Uint8Array)) throw new DecryptionError();
      return decrypt(fields, place, sealed).toString();
    },
    sealFile: (name: string, content: Buffer) =>
      encrypt(files, [name], content),
    openFile: (name: string, sealed: Buffer) => decrypt(files, [name], sealed),
    sealBackup: (place: readonly string[], content: Buffer) =>
      encrypt(backups, place, content),
    openBackup: (place: readonly string[], sealed: Buffer) =>
      decrypt(backups, place, sealed),
  };
}

export type Cipher = ReturnType<typeof createCipher>;
