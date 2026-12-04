import crypto from 'node:crypto';
import { signAccessJwt, verifyAccessJwt } from './auth-crypto.js';

const DEVICE_COOKIE = 'fk_device';
const PASS_COOKIE = 'fk_pass';
const ACCESS_COOKIE = 'fk_access';
const REFRESH_COOKIE = 'fk_refresh';

function signToken(id, secret) {
  const sig = crypto.createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
  return `${id}.${sig}`;
}

function verifyToken(raw, secret) {
  if (!raw || typeof raw !== 'string') return null;
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!/^[a-zA-Z0-9_-]{16,128}$/.test(id) || !/^[a-f0-9]{32}$/i.test(sig)) return null;
  const expected = crypto.createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return id;
}

function cookieOpts(config, maxAgeSec) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: String(config?.publicUrl || '').startsWith('https://'),
    maxAge: maxAgeSec,
  };
}

export function resolveQuotaKey(req, reply, { store, config, issueOnMissing = true } = {}) {
  const secret = store.getCookieSecret();
  const existingId = verifyToken(req.cookies?.[DEVICE_COOKIE], secret);
  if (existingId) {
    return `dev:${existingId}`;
  }

  if (issueOnMissing && reply?.setCookie) {
    const newId = crypto.randomUUID();
    reply.setCookie(DEVICE_COOKIE, signToken(newId, secret), cookieOpts(config, 365 * 24 * 60 * 60));
    if (req.method === 'GET' || req.method === 'HEAD') {
      return `dev:${newId}`;
    }
  }

  return `ip:${req.ip || 'unknown'}`;
}

export function setPassCookie(reply, passId, { store, config, maxAgeSec = 365 * 24 * 60 * 60 } = {}) {
  const secret = store.getCookieSecret();
  reply.setCookie(PASS_COOKIE, signToken(passId, secret), cookieOpts(config, maxAgeSec));
}

export function getPassFromReq(req, store) {
  const secret = store.getCookieSecret();
  const passId = verifyToken(req.cookies?.[PASS_COOKIE], secret);
  return passId ? store.getActivePass(passId) : null;
}

export async function issueAccessCookie(reply, user, { store, config }) {
  const jwt = await signAccessJwt(user, store.getJwtSecret());
  reply.setCookie(ACCESS_COOKIE, jwt, cookieOpts(config, 15 * 60));
}

export async function issueAuthCookies(reply, user, { store, config }) {
  await issueAccessCookie(reply, user, { store, config });
  const { token: refreshToken } = store.createRefreshToken(user.id);
  reply.setCookie(REFRESH_COOKIE, refreshToken, cookieOpts(config, 30 * 24 * 60 * 60));
}

export function clearAuthCookies(reply, { config } = {}) {
  const opts = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: String(config?.publicUrl || '').startsWith('https://'),
  };
  reply.clearCookie(ACCESS_COOKIE, opts);
  reply.clearCookie(REFRESH_COOKIE, opts);
  reply.clearCookie(PASS_COOKIE, opts);
}

export async function resolveAuthUser(req, reply, { store, config }) {
  if (req._fkAuthResolved) return req._fkAuthUser;
  req._fkAuthResolved = true;
  req._fkAuthUser = null;

  const accessRaw = req.cookies?.[ACCESS_COOKIE];
  if (accessRaw) {
    const payload = await verifyAccessJwt(accessRaw, store.getJwtSecret());
    if (payload?.sub) {
      const user = store.getUser(payload.sub);
      if (user && user.tokenVersion === payload.ver) {
        req._fkAuthUser = user;
        return user;
      }
    }
  }

  const refreshRaw = req.cookies?.[REFRESH_COOKIE];
  if (refreshRaw) {
    const rot = store.rotateRefreshToken(refreshRaw);
    if (rot.ok && rot.userId) {
      const user = store.getUser(rot.userId);
      if (user) {
        if (reply?.setCookie) {
          await issueAccessCookie(reply, user, { store, config });
          reply.setCookie(REFRESH_COOKIE, rot.nextToken, cookieOpts(config, 30 * 24 * 60 * 60));
        }
        req._fkAuthUser = user;
        return user;
      }
    } else if (rot.reuseDetected && reply?.clearCookie) {
      clearAuthCookies(reply, { config });
    }
  }

  return null;
}

export async function getEffectivePass(req, reply, { store, config }) {
  const user = await resolveAuthUser(req, reply, { store, config });
  if (user) {
    const userPass = store.getActivePassForUser(user.id);
    if (userPass) return { user, pass: userPass };
  }
  const cookiePass = getPassFromReq(req, store);
  if (cookiePass && (!cookiePass.userId || (user && cookiePass.userId === user.id))) {
    return { user, pass: cookiePass };
  }
  return { user, pass: null };
}
