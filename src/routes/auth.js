import * as defaultPaypal from '../paypal.js';
import { hashPassword, verifyDummyPassword, verifyPassword } from '../auth-crypto.js';
import {
  clearAuthCookies,
  getEffectivePass,
  getPassFromReq,
  issueAccessCookie,
  issueAuthCookies,
  resolveAuthUser,
} from '../device.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase().slice(0, 180);
}

export function registerAuthRoutes(app, { store, config, mailer, paypal = defaultPaypal }) {
  app.post(
    '/api/auth/register',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const email = normalizeEmail(req.body?.email);
      const name = String(req.body?.name || '').trim().slice(0, 120);
      const password = req.body?.password;

      if (!EMAIL_RE.test(email)) {
        return reply.code(400).send({ error: 'Enter a valid email address' });
      }

      const passwordHash = await hashPassword(password);
      const user = store.createUser({ email, name, passwordHash });

      const cookiePass = getPassFromReq(req, store);
      if (cookiePass && !cookiePass.userId) {
        store.linkPassToUser(cookiePass.id, user.id);
      }

      const verifyToken = store.createEmailToken(user.id, 'verify', 24 * 60 * 60 * 1000);
      const verifyUrl = `${config.publicUrl}/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
      const mailRes = await mailer.sendVerificationEmail({ to: user.email, name: user.name, verifyUrl }).catch(() => ({
        sent: false,
      }));

      await issueAuthCookies(reply, user, { store, config });
      return reply.send({
        ok: true,
        user,
        emailSent: Boolean(mailRes?.sent),
        needsVerification: true,
      });
    }
  );

  app.post(
    '/api/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password ?? '');
      if (!email || !password) {
        return reply.code(400).send({ error: 'Email and password are required' });
      }

      const record = store.findUserByEmailWithHash(email);
      if (!record || !record.passwordHash) {
        await verifyDummyPassword(password);
        return reply.code(401).send({ error: 'Invalid email or password' });
      }

      const valid = await verifyPassword(password, record.passwordHash);
      if (!valid) {
        return reply.code(401).send({ error: 'Invalid email or password' });
      }

      store.touchUserLogin(record.id);
      const user = store.getUser(record.id);

      const cookiePass = getPassFromReq(req, store);
      if (cookiePass && !cookiePass.userId) {
        store.linkPassToUser(cookiePass.id, user.id);
      }

      await issueAuthCookies(reply, user, { store, config });
      return reply.send({ ok: true, user });
    }
  );

  app.get('/auth/verify-email', async (req, reply) => {
    const token = String(req.query?.token || '').trim();
    const userId = store.consumeEmailToken(token, 'verify');
    if (!userId) {
      return reply.redirect('/?auth=verify-invalid');
    }
    const updated = store.markEmailVerified(userId);
    if (!updated) {
      return reply.redirect('/?auth=verify-invalid');
    }

    const signedIn = await resolveAuthUser(req, reply, { store, config });
    if (signedIn && signedIn.id === updated.id) {
      await issueAccessCookie(reply, updated, { store, config });
    }
    return reply.redirect('/?auth=verified');
  });

  app.post(
    '/api/auth/resend-verification',
    { config: { rateLimit: { max: 3, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const user = await resolveAuthUser(req, reply, { store, config });
      if (!user) return reply.code(401).send({ error: 'Sign in first' });
      if (user.emailVerified) return reply.send({ ok: true, alreadyVerified: true });

      const verifyToken = store.createEmailToken(user.id, 'verify', 24 * 60 * 60 * 1000);
      const verifyUrl = `${config.publicUrl}/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
      const mailRes = await mailer.sendVerificationEmail({ to: user.email, name: user.name, verifyUrl });
      return reply.send({ ok: true, emailSent: Boolean(mailRes?.sent) });
    }
  );

  app.post(
    '/api/auth/forgot-password',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const email = normalizeEmail(req.body?.email);
      if (!EMAIL_RE.test(email)) {
        return reply.code(400).send({ error: 'Enter a valid email address' });
      }
      const record = store.findUserByEmailWithHash(email);
      if (record) {
        const resetToken = store.createEmailToken(record.id, 'reset', 30 * 60 * 1000);
        const resetUrl = `${config.publicUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
        await mailer.sendPasswordResetEmail({ to: record.email, name: record.name, resetUrl }).catch(() => {});
      }
      return reply.send({
        ok: true,
        message: 'If an account exists for that email, a password reset link has been sent.',
      });
    }
  );

  app.post(
    '/api/auth/reset-password',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const token = String(req.body?.token || '').trim();
      const newHash = await hashPassword(req.body?.password);
      const userId = store.consumeEmailToken(token, 'reset');
      if (!userId) {
        return reply.code(400).send({ error: 'Invalid or expired reset link' });
      }
      const updated = store.updateUserPassword(userId, newHash);
      if (!updated) {
        return reply.code(400).send({ error: 'Account not found' });
      }
      clearAuthCookies(reply, { config });
      return reply.send({
        ok: true,
        message: 'Password updated. Please sign in with your new password.',
      });
    }
  );

  app.post('/api/auth/logout', (req, reply) => {
    store.revokeRefreshToken(req.cookies?.fk_refresh);
    clearAuthCookies(reply, { config });
    return reply.send({ ok: true });
  });

  app.post('/api/auth/logout-all', async (req, reply) => {
    const user = await resolveAuthUser(req, reply, { store, config });
    if (!user) return reply.code(401).send({ error: 'Sign in first' });
    store.bumpTokenVersion(user.id);
    clearAuthCookies(reply, { config });
    return reply.send({ ok: true });
  });

  app.get('/api/me', async (req, reply) => {
    const { user, pass: activePass } = await getEffectivePass(req, reply, { store, config });
    return {
      user,
      pass: activePass
        ? {
            plan: activePass.plan,
            status: activePass.status,
            autoRenew: Boolean(activePass.autoRenew),
            cancelledPermanently: Boolean(activePass.cancelledPermanently),
            paymentFailed: Boolean(activePass.paymentFailed),
            recurring: Boolean(activePass.paypalSubId),
            expiresAt: activePass.expiresAt,
            maxFileMb: activePass.maxFileMb,
          }
        : null,
      apiKey: user ? store.getUserApiKeyInfo(user.id) : null,
      smtpConfigured: mailer.isConfigured,
    };
  });

  app.post(
    '/api/account/profile',
    { config: { rateLimit: { max: 15, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const user = await resolveAuthUser(req, reply, { store, config });
      if (!user) return reply.code(401).send({ error: 'Sign in first' });
      const name = String(req.body?.name || '').trim().slice(0, 120);
      if (!name) return reply.code(400).send({ error: 'Display name is required' });
      const updated = store.updateUserProfile(user.id, { name });
      return reply.send({ ok: true, user: updated });
    }
  );

  app.post(
    '/api/account/change-password',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const user = await resolveAuthUser(req, reply, { store, config });
      if (!user) return reply.code(401).send({ error: 'Sign in first' });

      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = req.body?.newPassword;
      if (!currentPassword) {
        return reply.code(400).send({ error: 'Current password is required' });
      }

      const record = store.findUserByEmailWithHash(user.email);
      if (!record || !(await verifyPassword(currentPassword, record.passwordHash))) {
        return reply.code(401).send({ error: 'Current password is incorrect' });
      }

      const newHash = await hashPassword(newPassword);
      const updated = store.updateUserPassword(user.id, newHash);
      await issueAuthCookies(reply, updated, { store, config });
      return reply.send({
        ok: true,
        message: 'Password updated. All other sessions have been signed out.',
      });
    }
  );

  app.post(
    '/api/account/delete',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const user = await resolveAuthUser(req, reply, { store, config });
      if (!user) return reply.code(401).send({ error: 'Sign in first' });

      const password = String(req.body?.password ?? '');
      if (!password) return reply.code(400).send({ error: 'Enter your password to delete account' });

      const record = store.findUserByEmailWithHash(user.email);
      if (!record || !(await verifyPassword(password, record.passwordHash))) {
        return reply.code(401).send({ error: 'Password is incorrect' });
      }

      const activePass = store.getActivePassForUser(user.id);
      if (activePass?.paypalSubId && !activePass.cancelledPermanently) {
        await paypal.cancelSubscription(config, activePass.paypalSubId, 'Account deleted by user').catch(() => {});
      }

      store.deleteUserAccount(user.id);
      clearAuthCookies(reply, { config });
      return reply.send({ ok: true });
    }
  );

  app.post('/api/account/rotate-key', async (req, reply) => {
    const user = await resolveAuthUser(req, reply, { store, config });
    if (!user) return reply.code(401).send({ error: 'Sign in first' });
    if (!user.emailVerified) return reply.code(403).send({ error: 'Confirm your email address first' });

    const created = store.rotateUserApiKey(user.id);
    if (!created) return reply.code(403).send({ error: 'Active Pro subscription required to manage API keys' });

    return reply.send({
      ok: true,
      apiKey: created.apiKey,
      keyPrefix: created.keyPrefix,
      plan: created.plan,
      monthlyLimit: created.monthlyLimit,
    });
  });
}
