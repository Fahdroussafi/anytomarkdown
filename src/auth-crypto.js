import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH = '00'.repeat(64);
const JWT_ISSUER = 'flipkit';
const JWT_AUDIENCE = 'flipkit-web';

function scryptAsync(password, saltHex) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, saltHex, 64, SCRYPT_PARAMS, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export function validatePasswordStrength(password) {
  const pw = String(password ?? '').normalize('NFKC');
  if (pw.length < 8 || pw.length > 128) {
    const err = new Error('Password must be 8–128 characters');
    err.statusCode = 400;
    throw err;
  }
  return pw;
}

export async function hashPassword(password) {
  const pw = validatePasswordStrength(password);
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(pw, saltHex);
  return `scrypt$${saltHex}$${derived.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, hashHex] = parts;
  const pw = String(password ?? '').normalize('NFKC');
  if (!pw || pw.length > 128) return false;
  const derived = await scryptAsync(pw, saltHex);
  const expected = Buffer.from(hashHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

/**
 * Constant-time mitigation when an email does not exist during login.
 */
export async function verifyDummyPassword(password) {
  const pw = String(password ?? '').normalize('NFKC').slice(0, 128) || 'dummy-pass';
  const derived = await scryptAsync(pw, DUMMY_SALT);
  const expected = Buffer.from(DUMMY_HASH, 'hex');
  crypto.timingSafeEqual(derived, expected);
}

export async function signAccessJwt(user, secret) {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({
    ver: user.tokenVersion || 1,
    email: user.email,
    verified: Boolean(user.emailVerified),
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(user.id)
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(key);
}

export async function verifyAccessJwt(token, secret) {
  if (!token || typeof token !== 'string') return null;
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ['HS256'],
    });
    return payload;
  } catch {
    return null;
  }
}
