/**
 * Password hashing and a test-side TOTP generator (ARCH-02c spike, throwaway).
 *
 * argon2id comes from `node:crypto` (built into Node 26), so SEC-03 needs no extra dependency.
 * Better Auth's default is scrypt; these two functions are plugged into
 * `emailAndPassword.password` to replace it.
 */
import { argon2, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const argon2Async = promisify(argon2);

/** OWASP Password Storage Cheat Sheet minimum for argon2id: 19 MiB memory, 2 passes, 1 lane. */
const ARGON2 = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 } as const;

const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64').replace(/=+$/, '');

/** Hashes a password to a standard PHC string: `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`. */
export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const tag = await argon2Async('argon2id', { message: password, nonce, ...ARGON2 });
  const { memory, passes, parallelism } = ARGON2;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${b64(nonce)}$${b64(tag)}`;
}

/** Verifies a password against a PHC string made by `hashPassword`, in constant time. */
export async function verifyPassword(input: { hash: string; password: string }): Promise<boolean> {
  const match = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(input.hash);
  if (!match) return false;
  const [, memory, passes, parallelism, salt, expected] = match;
  if (!memory || !passes || !parallelism || !salt || !expected) return false;
  const expectedTag = Buffer.from(expected, 'base64');
  const tag = await argon2Async('argon2id', {
    message: input.password,
    nonce: Buffer.from(salt, 'base64'),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: expectedTag.length,
  });
  return tag.length === expectedTag.length && timingSafeEqual(tag, expectedTag);
}

/**
 * The current TOTP code (RFC 6238: HMAC-SHA1, 30-second step, 6 digits) for a secret, synchronously.
 * Test-side only: it stands in for the agent's authenticator app.
 */
export function totpCode(secret: string, atMs: number = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(atMs / 30_000)));
  const digest = createHmac('sha1', Buffer.from(secret, 'utf8')).update(counter).digest();
  const offset = digest.readUInt8(digest.length - 1) & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fff_ffff;
  return (binary % 1_000_000).toString().padStart(6, '0');
}
