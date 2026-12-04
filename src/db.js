import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const PLAN_META = {
  free: { rank: 0, label: 'Free', amount: '0.00', currency: 'USD', maxFileMb: 25, recurring: false },
  '24h-pass': { rank: 1, label: '24-Hour Pass', amount: '3.00', currency: 'USD', maxFileMb: 250, recurring: false },
  'pro-monthly': { rank: 2, label: 'Pro Monthly', amount: '7.00', currency: 'USD', maxFileMb: 500, recurring: true },
  'pro-annual': { rank: 3, label: 'Pro Annual', amount: '48.00', currency: 'USD', maxFileMb: 500, recurring: true },
};

const GRANTING_PASS_STATUSES = new Set(['active', 'paused', 'cancelled']);

function isPassGrantingAccess(pass, now = Date.now()) {
  return Boolean(pass && GRANTING_PASS_STATUSES.has(pass.status) && (!pass.expiresAt || now < pass.expiresAt));
}

export function createStore(dbPath) {
  const jsonPath = dbPath.endsWith('.db') ? dbPath.replace(/\.db$/, '.json') : dbPath;
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });

  let state = {
    cookieSecret: '',
    jwtSecret: '',
    dailyUsage: {}, // { "YYYY-MM-DD": { keyHash: count } }
    users: {}, // { [userId]: { id, email, name, passwordHash, emailVerified, tokenVersion, createdAt, lastLoginAt } }
    refreshTokens: {}, // { [sha256]: { userId, familyId, expiresAt, revoked } }
    emailTokens: {}, // { [sha256]: { userId, type, expiresAt } }
    passes: {}, // { [passId]: { id, userId, plan, status, autoRenew, cancelledPermanently, paymentFailed, paypalOrderId, paypalSubId, maxFileMb, apiKeyHash, expiresAt, createdAt } }
    orders: [], // [{ id, userId, type, plan, planLabel, amount, currency, status, paypalOrderId, paypalSubId, externalEventId, createdAt }]
    contactMessages: [],
    apiKeys: [],
    stats: {
      totalConversions: 0,
      bytesProcessed: 0,
      bytesSaved: 0,
    },
    waitlist: [],
  };

  if (fs.existsSync(jsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      state = {
        cookieSecret: typeof parsed.cookieSecret === 'string' ? parsed.cookieSecret : '',
        jwtSecret: typeof parsed.jwtSecret === 'string' ? parsed.jwtSecret : '',
        dailyUsage: parsed.dailyUsage || {},
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        refreshTokens: parsed.refreshTokens && typeof parsed.refreshTokens === 'object' ? parsed.refreshTokens : {},
        emailTokens: parsed.emailTokens && typeof parsed.emailTokens === 'object' ? parsed.emailTokens : {},
        passes: parsed.passes && typeof parsed.passes === 'object' ? parsed.passes : {},
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
        apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
        stats: {
          totalConversions: parsed.stats?.totalConversions || 0,
          bytesProcessed: parsed.stats?.bytesProcessed || 0,
          bytesSaved: parsed.stats?.bytesSaved || 0,
        },
        waitlist: Array.isArray(parsed.waitlist) ? parsed.waitlist : [],
      };
    } catch {
      // Fall back to fresh state if file is unreadable
    }
  }

  let dirty = false;
  if (!state.cookieSecret) {
    state.cookieSecret = crypto.randomBytes(32).toString('hex');
    dirty = true;
  }
  if (!state.jwtSecret) {
    state.jwtSecret = crypto.randomBytes(32).toString('hex');
    dirty = true;
  }
  function flushSync() {
    if (!dirty) return;
    dirty = false;
    const tmp = `${jsonPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, jsonPath);
  }

  const timer = setInterval(() => {
    try {
      flushSync();
    } catch {
      // Ignore periodic flush errors
    }
  }, 3000);
  timer.unref();

  const todayStr = () => new Date().toISOString().slice(0, 10);
  const monthStr = () => new Date().toISOString().slice(0, 7);

  function hashValue(val) {
    return crypto.createHash('sha256').update(String(val)).digest('hex');
  }

  function pruneOldDays(today) {
    for (const day of Object.keys(state.dailyUsage)) {
      if (day < today) delete state.dailyUsage[day];
    }
  }

  function getDailyCount(ip) {
    const today = todayStr();
    return state.dailyUsage[today]?.[hashValue(ip || 'unknown')] || 0;
  }

  function incrementDailyCount(ip, by = 1) {
    const today = todayStr();
    pruneOldDays(today);
    const ipHash = hashValue(ip || 'unknown');
    if (!state.dailyUsage[today]) state.dailyUsage[today] = {};
    state.dailyUsage[today][ipHash] = (state.dailyUsage[today][ipHash] || 0) + by;
    dirty = true;
    flushSync();
    return state.dailyUsage[today][ipHash];
  }

  function recordConversionStats({ count = 1, bytesIn = 0, bytesOut = 0 }) {
    const saved = bytesIn > bytesOut ? bytesIn - bytesOut : 0;
    state.stats.totalConversions += count;
    state.stats.bytesProcessed += bytesIn;
    state.stats.bytesSaved += saved;
    dirty = true;
  }

  function getStats() {
    return { ...state.stats };
  }

  function createApiKey({ label = 'api-key', plan = 'pro', monthlyLimit = 2500, userId = '' } = {}) {
    const raw = `fk_live_${crypto.randomBytes(18).toString('hex')}`;
    const keyHash = hashValue(raw);
    const keyPrefix = raw.slice(0, 14);
    state.apiKeys.push({
      keyHash,
      keyPrefix,
      userId,
      label,
      plan,
      monthlyLimit,
      usedMonth: 0,
      monthKey: monthStr(),
      active: true,
      createdAt: new Date().toISOString(),
    });
    dirty = true;
    flushSync();
    return { apiKey: raw, keyHash, keyPrefix, plan, monthlyLimit };
  }

  function consumeApiKey(rawKey) {
    if (!rawKey || !rawKey.startsWith('fk_')) return { ok: false, reason: 'invalid_key' };
    const keyHash = hashValue(rawKey);
    const row = state.apiKeys.find((k) => k.keyHash === keyHash && k.active);
    if (!row) return { ok: false, reason: 'invalid_key' };

    if (row.userId) {
      const activePass = getActivePassForUser(row.userId);
      if (!activePass || !String(activePass.plan || '').startsWith('pro')) {
        return { ok: false, reason: 'subscription_expired' };
      }
    }

    const curMonth = monthStr();
    const used = row.monthKey === curMonth ? row.usedMonth : 0;
    if (used >= row.monthlyLimit) {
      return { ok: false, reason: 'quota_exceeded', limit: row.monthlyLimit };
    }

    row.usedMonth = used + 1;
    row.monthKey = curMonth;
    dirty = true;
    flushSync();
    return { ok: true, plan: row.plan, remaining: row.monthlyLimit - row.usedMonth };
  }

  function addWaitlist(plan, email) {
    const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 180);
    if (!cleanEmail || state.waitlist.length >= 5000) return;
    if (state.waitlist.some((w) => w.email === cleanEmail)) return;
    state.waitlist.push({
      plan: String(plan || 'pro').slice(0, 40),
      email: cleanEmail,
      createdAt: new Date().toISOString(),
    });
    dirty = true;
    flushSync();
  }

  function addContactMessage({ name, email, topic, message, ipHash = '' }) {
    const entry = {
      id: crypto.randomUUID(),
      name: String(name || '').trim().slice(0, 120),
      email: String(email || '').trim().toLowerCase().slice(0, 180),
      topic: String(topic || 'General Support').trim().slice(0, 80),
      message: String(message || '').trim().slice(0, 3000),
      ipHash: ipHash ? hashValue(ipHash) : '',
      createdAt: new Date().toISOString(),
    };
    state.contactMessages.push(entry);
    if (state.contactMessages.length > 2000) {
      state.contactMessages = state.contactMessages.slice(-2000);
    }
    dirty = true;
    flushSync();
    return entry;
  }

  function sanitizeUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      emailVerified: Boolean(u.emailVerified),
      tokenVersion: u.tokenVersion || 1,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    };
  }

  function createUser({ email, name = '', passwordHash }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !passwordHash) throw new Error('Email and password required');
    if (Object.values(state.users).some((u) => u.email === cleanEmail)) {
      const err = new Error('An account with this email already exists');
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const user = {
      id,
      email: cleanEmail,
      name: String(name || cleanEmail.split('@')[0]).trim().slice(0, 120) || cleanEmail.split('@')[0],
      passwordHash,
      emailVerified: false,
      tokenVersion: 1,
      createdAt: now,
      lastLoginAt: now,
    };
    state.users[id] = user;
    dirty = true;
    flushSync();
    return sanitizeUser(user);
  }

  function findUserByEmailWithHash(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) return null;
    const u = Object.values(state.users).find((row) => row.email === cleanEmail);
    return u ? { ...u } : null;
  }

  function getUser(userId) {
    if (!userId || !state.users[userId]) return null;
    return sanitizeUser(state.users[userId]);
  }

  function touchUserLogin(userId) {
    const u = state.users[userId];
    if (!u) return;
    u.lastLoginAt = new Date().toISOString();
    dirty = true;
    flushSync();
  }

  function markEmailVerified(userId) {
    const u = state.users[userId];
    if (!u) return null;
    u.emailVerified = true;
    dirty = true;
    flushSync();
    return sanitizeUser(u);
  }

  function revokeAllUserRefreshTokens(userId) {
    for (const [k, row] of Object.entries(state.refreshTokens)) {
      if (row.userId === userId || row.expiresAt <= Date.now()) {
        delete state.refreshTokens[k];
      }
    }
    dirty = true;
  }

  function updateUserPassword(userId, newPasswordHash) {
    const u = state.users[userId];
    if (!u) return null;
    u.passwordHash = newPasswordHash;
    u.tokenVersion = (u.tokenVersion || 1) + 1;
    revokeAllUserRefreshTokens(userId);
    flushSync();
    return sanitizeUser(u);
  }

  function updateUserProfile(userId, { name }) {
    const u = state.users[userId];
    if (!u) return null;
    const cleanName = String(name || '').trim().slice(0, 120);
    if (!cleanName) return null;
    u.name = cleanName;
    dirty = true;
    flushSync();
    return sanitizeUser(u);
  }

  function deleteUserAccount(userId) {
    if (!state.users[userId]) return { ok: false };
    delete state.users[userId];
    for (const [k, row] of Object.entries(state.refreshTokens)) {
      if (row.userId === userId) delete state.refreshTokens[k];
    }
    for (const [k, row] of Object.entries(state.emailTokens)) {
      if (row.userId === userId) delete state.emailTokens[k];
    }
    for (const keyRow of state.apiKeys) {
      if (keyRow.userId === userId && keyRow.active) {
        keyRow.active = false;
      }
    }
    const now = Date.now();
    for (const pass of Object.values(state.passes)) {
      if (pass.userId === userId) {
        pass.status = 'cancelled';
        pass.autoRenew = false;
        pass.cancelledPermanently = true;
        pass.expiresAt = now;
      }
    }
    dirty = true;
    flushSync();
    return { ok: true };
  }

  function bumpTokenVersion(userId) {
    const u = state.users[userId];
    if (!u) return null;
    u.tokenVersion = (u.tokenVersion || 1) + 1;
    revokeAllUserRefreshTokens(userId);
    flushSync();
    return sanitizeUser(u);
  }

  function createRefreshToken(userId, familyId = crypto.randomUUID(), ttlMs = 30 * 24 * 60 * 60 * 1000) {
    const now = Date.now();
    for (const [k, r] of Object.entries(state.refreshTokens)) {
      if (r.expiresAt <= now) delete state.refreshTokens[k];
    }
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashValue(token);
    state.refreshTokens[tokenHash] = {
      userId,
      familyId,
      expiresAt: now + ttlMs,
      revoked: false,
    };
    dirty = true;
    flushSync();
    return { token, familyId };
  }

  function rotateRefreshToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') return { ok: false };
    const tokenHash = hashValue(rawToken);
    const row = state.refreshTokens[tokenHash];
    const now = Date.now();
    if (!row || row.expiresAt <= now) {
      if (row) {
        delete state.refreshTokens[tokenHash];
        dirty = true;
        flushSync();
      }
      return { ok: false };
    }
    if (row.revoked) {
      // Refresh token replay/reuse detected: revoke entire token family immediately
      for (const [k, r] of Object.entries(state.refreshTokens)) {
        if (r.familyId === row.familyId) delete state.refreshTokens[k];
      }
      dirty = true;
      flushSync();
      return { ok: false, reuseDetected: true };
    }
    row.revoked = true;
    const next = createRefreshToken(row.userId, row.familyId);
    return { ok: true, userId: row.userId, nextToken: next.token };
  }

  function revokeRefreshToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') return;
    const tokenHash = hashValue(rawToken);
    if (state.refreshTokens[tokenHash]) {
      delete state.refreshTokens[tokenHash];
      dirty = true;
      flushSync();
    }
  }

  function createEmailToken(userId, type, ttlMs) {
    const now = Date.now();
    for (const [k, row] of Object.entries(state.emailTokens)) {
      if (row.expiresAt <= now || (row.userId === userId && row.type === type)) {
        delete state.emailTokens[k];
      }
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    state.emailTokens[hashValue(rawToken)] = {
      userId,
      type,
      expiresAt: now + ttlMs,
    };
    dirty = true;
    flushSync();
    return rawToken;
  }

  function consumeEmailToken(rawToken, expectedType) {
    if (!rawToken || typeof rawToken !== 'string') return null;
    const h = hashValue(rawToken.trim());
    const row = state.emailTokens[h];
    if (!row || row.type !== expectedType || row.expiresAt <= Date.now()) {
      if (row && row.expiresAt <= Date.now()) {
        delete state.emailTokens[h];
        dirty = true;
        flushSync();
      }
      return null;
    }
    delete state.emailTokens[h];
    dirty = true;
    flushSync();
    return row.userId;
  }

  function activatePass({
    userId = '',
    plan,
    paypalOrderId = '',
    paypalSubId = '',
    durationMs = 24 * 60 * 60 * 1000,
    expiresAt = null,
    autoRenew = undefined,
    maxFileMb = 250,
    apiKeyHash = '',
  }) {
    const targetExpiresAt = Number(expiresAt) > Date.now() ? Number(expiresAt) : Date.now() + durationMs;
    const renewFlag = autoRenew === undefined ? Boolean(paypalSubId) : Boolean(autoRenew);

    if (paypalOrderId) {
      const existing = Object.values(state.passes).find((p) => p.paypalOrderId === paypalOrderId);
      if (existing) {
        if (userId && !existing.userId) {
          existing.userId = userId;
          dirty = true;
          flushSync();
        }
        return existing;
      }
    }
    if (paypalSubId) {
      const existing = Object.values(state.passes).find((p) => p.paypalSubId === paypalSubId);
      if (existing) {
        existing.status = 'active';
        existing.autoRenew = renewFlag;
        existing.cancelledPermanently = false;
        existing.paymentFailed = false;
        existing.expiresAt = Math.max(existing.expiresAt || 0, targetExpiresAt);
        if (userId && !existing.userId) existing.userId = userId;
        if (apiKeyHash) existing.apiKeyHash = apiKeyHash;
        dirty = true;
        flushSync();
        return existing;
      }
    }
    const id = crypto.randomUUID();
    const pass = {
      id,
      userId,
      plan,
      status: 'active',
      autoRenew: renewFlag,
      cancelledPermanently: false,
      paymentFailed: false,
      paypalOrderId,
      paypalSubId,
      maxFileMb,
      apiKeyHash,
      expiresAt: targetExpiresAt,
      createdAt: new Date().toISOString(),
    };
    state.passes[id] = pass;
    dirty = true;
    flushSync();
    return pass;
  }

  function getActivePass(passId) {
    if (!passId) return null;
    const pass = state.passes[passId];
    return isPassGrantingAccess(pass) ? pass : null;
  }

  function getActivePassForUser(userId) {
    if (!userId) return null;
    const now = Date.now();
    let best = null;
    for (const pass of Object.values(state.passes)) {
      if (pass.userId !== userId || !isPassGrantingAccess(pass, now)) continue;
      const rank = PLAN_META[pass.plan]?.rank || 0;
      const bestRank = best ? PLAN_META[best.plan]?.rank || 0 : -1;
      if (!best || rank > bestRank || (rank === bestRank && (pass.expiresAt || 0) > (best.expiresAt || 0))) {
        best = pass;
      }
    }
    return best;
  }

  function canPurchasePlan(userId, targetPlan) {
    const targetMeta = PLAN_META[targetPlan];
    if (!targetMeta || targetMeta.rank === 0) {
      return { allowed: false, code: 'invalid_plan', reason: 'Unrecognized plan selected.' };
    }
    const current = getActivePassForUser(userId);
    if (!current) {
      return { allowed: true, action: 'new', currentPass: null };
    }
    const curMeta = PLAN_META[current.plan] || { rank: 0, label: current.plan };
    const expDate = current.expiresAt ? new Date(current.expiresAt).toISOString().slice(0, 10) : 'expiration';
    if (targetMeta.rank === curMeta.rank) {
      if (current.cancelledPermanently) {
        return { allowed: true, action: 'resubscribe', currentPass: current };
      }
      return {
        allowed: false,
        code: 'already_active',
        reason: `You already have an active ${curMeta.label} plan until ${expDate}.`,
        currentPass: current,
        expiresAt: current.expiresAt,
      };
    }
    if (targetMeta.rank < curMeta.rank) {
      return {
        allowed: false,
        code: 'downgrade_locked',
        reason: `Cannot downgrade from ${curMeta.label} to ${targetMeta.label} while active. Your current plan expires on ${expDate}.`,
        currentPass: current,
        expiresAt: current.expiresAt,
      };
    }
    return { allowed: true, action: 'upgrade', currentPass: current };
  }

  function setPassAutoRenew(passId, { autoRenew, status, cancelledPermanently, paymentFailed } = {}) {
    const pass = state.passes[passId];
    if (!pass) return null;
    if (autoRenew !== undefined) pass.autoRenew = Boolean(autoRenew);
    if (status !== undefined) pass.status = status;
    if (cancelledPermanently !== undefined) pass.cancelledPermanently = Boolean(cancelledPermanently);
    if (paymentFailed !== undefined) pass.paymentFailed = Boolean(paymentFailed);
    dirty = true;
    flushSync();
    return pass;
  }

  function markPassUpgraded(passId) {
    const pass = state.passes[passId];
    if (!pass) return null;
    pass.status = 'upgraded';
    pass.autoRenew = false;
    pass.cancelledPermanently = true;
    dirty = true;
    flushSync();
    return pass;
  }

  function getPassBySubId(subId) {
    if (!subId) return null;
    return Object.values(state.passes).find((p) => p.paypalSubId === subId) || null;
  }

  function getPassByOrderId(orderId) {
    if (!orderId) return null;
    return Object.values(state.passes).find((p) => p.paypalOrderId === orderId) || null;
  }

  function preserveOrCreateProApiKey(userId, plan, label = '') {
    if (userId) {
      const existing = state.apiKeys.find((k) => k.userId === userId && k.active);
      if (existing) {
        existing.plan = plan;
        dirty = true;
        flushSync();
        return {
          keyHash: existing.keyHash,
          keyPrefix: existing.keyPrefix,
          apiKey: null,
          plan: existing.plan,
          monthlyLimit: existing.monthlyLimit,
          preserved: true,
        };
      }
    }
    const created = createApiKey({
      label: label || `user-${String(userId || '').slice(0, 8)}`,
      plan,
      monthlyLimit: 2500,
      userId,
    });
    return { ...created, preserved: false };
  }

  function linkPassToUser(passId, userId) {
    if (!passId || !userId) return false;
    const pass = state.passes[passId];
    if (!pass || pass.userId) return false;
    pass.userId = userId;
    if (pass.apiKeyHash) {
      const keyRow = state.apiKeys.find((k) => k.keyHash === pass.apiKeyHash);
      if (keyRow && !keyRow.userId) keyRow.userId = userId;
    }
    dirty = true;
    flushSync();
    return true;
  }

  function getUserApiKeyInfo(userId) {
    if (!userId) return null;
    const row = state.apiKeys.find((k) => k.userId === userId && k.active);
    if (!row) return null;
    const curMonth = monthStr();
    return {
      keyPrefix: row.keyPrefix,
      plan: row.plan,
      usedMonth: row.monthKey === curMonth ? row.usedMonth : 0,
      monthlyLimit: row.monthlyLimit,
    };
  }

  function rotateUserApiKey(userId) {
    const pass = getActivePassForUser(userId);
    if (!pass || !String(pass.plan || '').startsWith('pro')) {
      return null;
    }
    for (const row of state.apiKeys) {
      if ((row.userId === userId || (pass.apiKeyHash && row.keyHash === pass.apiKeyHash)) && row.active) {
        row.active = false;
      }
    }
    const created = createApiKey({
      label: `user-${userId.slice(0, 8)}`,
      plan: pass.plan,
      monthlyLimit: 2500,
      userId,
    });
    pass.apiKeyHash = created.keyHash;
    dirty = true;
    flushSync();
    return created;
  }

  function applySubscriptionEvent(
    subId,
    { status, autoRenew, cancelledPermanently, paymentFailed, expiresAt, disableApiKey } = {}
  ) {
    if (!subId) return null;
    let updatedPass = null;
    for (const pass of Object.values(state.passes)) {
      if (pass.paypalSubId !== subId) continue;
      if (status !== undefined) pass.status = status;
      if (autoRenew !== undefined) pass.autoRenew = Boolean(autoRenew);
      if (cancelledPermanently !== undefined) pass.cancelledPermanently = Boolean(cancelledPermanently);
      if (paymentFailed !== undefined) pass.paymentFailed = Boolean(paymentFailed);
      if (Number(expiresAt) > 0) pass.expiresAt = Math.max(pass.expiresAt || 0, Number(expiresAt));
      if (disableApiKey !== undefined && pass.apiKeyHash) {
        const keyRow = state.apiKeys.find((k) => k.keyHash === pass.apiKeyHash);
        if (keyRow) keyRow.active = !disableApiKey;
      }
      updatedPass = pass;
    }
    if (updatedPass) {
      dirty = true;
      flushSync();
    }
    return updatedPass;
  }

  function refundPassByOrderOrSub({ paypalOrderId = '', paypalSubId = '' } = {}) {
    if (!paypalOrderId && !paypalSubId) return null;
    let refunded = null;
    const now = Date.now();
    for (const pass of Object.values(state.passes)) {
      if ((paypalOrderId && pass.paypalOrderId === paypalOrderId) || (paypalSubId && pass.paypalSubId === paypalSubId)) {
        pass.status = 'refunded';
        pass.autoRenew = false;
        pass.cancelledPermanently = true;
        pass.expiresAt = now;
        if (pass.apiKeyHash) {
          const keyRow = state.apiKeys.find((k) => k.keyHash === pass.apiKeyHash);
          if (keyRow) keyRow.active = false;
        }
        refunded = pass;
      }
    }
    if (refunded) {
      dirty = true;
      flushSync();
    }
    return refunded;
  }

  function revokePassBySubId(subId) {
    return Boolean(
      applySubscriptionEvent(subId, {
        status: 'revoked',
        autoRenew: false,
        cancelledPermanently: true,
        disableApiKey: true,
      })
    );
  }

  function extendPassBySubId(subId, durationMs = 35 * 24 * 60 * 60 * 1000) {
    return Boolean(
      applySubscriptionEvent(subId, {
        status: 'active',
        autoRenew: true,
        paymentFailed: false,
        expiresAt: Date.now() + durationMs,
        disableApiKey: false,
      })
    );
  }

  function recordOrder({
    userId = '',
    type,
    plan,
    amount,
    currency = 'USD',
    status = 'paid',
    paypalOrderId = '',
    paypalSubId = '',
    externalEventId = '',
  }) {
    if (externalEventId && state.orders.some((o) => o.externalEventId === externalEventId)) {
      return state.orders.find((o) => o.externalEventId === externalEventId);
    }
    if (paypalOrderId && type === 'purchase' && state.orders.some((o) => o.paypalOrderId === paypalOrderId && o.type === 'purchase')) {
      return state.orders.find((o) => o.paypalOrderId === paypalOrderId && o.type === 'purchase');
    }
    if (
      paypalSubId &&
      ['subscription', 'upgrade'].includes(type) &&
      state.orders.some((o) => o.paypalSubId === paypalSubId && o.type === type)
    ) {
      return state.orders.find((o) => o.paypalSubId === paypalSubId && o.type === type);
    }

    const order = {
      id: crypto.randomUUID(),
      userId,
      type,
      plan,
      planLabel: PLAN_META[plan]?.label || plan,
      amount: String(amount ?? PLAN_META[plan]?.amount ?? '0.00'),
      currency,
      status,
      paypalOrderId,
      paypalSubId,
      externalEventId,
      createdAt: new Date().toISOString(),
    };
    state.orders.push(order);
    if (state.orders.length > 5000) {
      state.orders = state.orders.slice(-5000);
    }
    dirty = true;
    flushSync();
    return order;
  }

  function getOrdersForUser(userId) {
    if (!userId) return [];
    return state.orders
      .filter((o) => o.userId === userId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function getCookieSecret() {
    return state.cookieSecret;
  }

  function getJwtSecret() {
    return state.jwtSecret;
  }

  function close() {
    clearInterval(timer);
    flushSync();
  }

  return {
    getCookieSecret,
    getJwtSecret,
    getDailyCount,
    incrementDailyCount,
    recordConversionStats,
    getStats,
    createUser,
    findUserByEmailWithHash,
    getUser,
    touchUserLogin,
    markEmailVerified,
    updateUserProfile,
    deleteUserAccount,
    updateUserPassword,
    bumpTokenVersion,
    createRefreshToken,
    rotateRefreshToken,
    revokeRefreshToken,
    revokeAllUserRefreshTokens,
    createEmailToken,
    consumeEmailToken,
    createApiKey,
    consumeApiKey,
    getUserApiKeyInfo,
    rotateUserApiKey,
    preserveOrCreateProApiKey,
    activatePass,
    getActivePass,
    getActivePassForUser,
    getPassBySubId,
    getPassByOrderId,
    canPurchasePlan,
    setPassAutoRenew,
    markPassUpgraded,
    linkPassToUser,
    applySubscriptionEvent,
    refundPassByOrderOrSub,
    revokePassBySubId,
    extendPassBySubId,
    recordOrder,
    getOrdersForUser,
    addWaitlist,
    addContactMessage,
    close,
  };
}
