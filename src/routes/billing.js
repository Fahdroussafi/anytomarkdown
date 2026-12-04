import { getEffectivePass, resolveAuthUser, resolveQuotaKey, setPassCookie } from '../device.js';
import * as defaultPaypal from '../paypal.js';

async function requireVerifiedUser(req, reply, { store, config }) {
  const user = await resolveAuthUser(req, reply, { store, config });
  if (!user) {
    reply.code(401).send({ error: 'Sign in or create an account to purchase' });
    return null;
  }
  if (!user.emailVerified) {
    reply.code(403).send({ error: 'Confirm your email address before purchasing' });
    return null;
  }
  return user;
}

function parseFutureMs(iso) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms > Date.now() ? ms : null;
}

function fmtDate(ms) {
  return ms ? new Date(ms).toISOString().slice(0, 10) : 'expiration';
}

export function registerBillingRoutes(app, { store, config, paypal = defaultPaypal }) {
  app.get('/api/quota', async (req, reply) => {
    const { user, pass: activePass } = await getEffectivePass(req, reply, { store, config });
    const quotaKey = resolveQuotaKey(req, reply, { store, config });
    const used = store.getDailyCount(quotaKey);
    return {
      plan: activePass ? activePass.plan : 'free',
      unlimited: Boolean(activePass),
      expiresAt: activePass?.expiresAt || null,
      autoRenew: Boolean(activePass?.autoRenew),
      passStatus: activePass?.status || null,
      cancelledPermanently: Boolean(activePass?.cancelledPermanently),
      paymentFailed: Boolean(activePass?.paymentFailed),
      dailyLimit: config.freeDailyLimit,
      used,
      remaining: activePass ? config.freeDailyLimit : Math.max(0, config.freeDailyLimit - used),
      maxFileMb: activePass ? activePass.maxFileMb : config.maxFileMbFree,
      paypalStatus: config.paypalClientId ? config.paypalEnv : 'placeholder',
      user: user ? { email: user.email, name: user.name, emailVerified: user.emailVerified } : null,
      stats: store.getStats(),
    };
  });

  app.post('/api/paypal/check-plan', async (req, reply) => {
    const user = await requireVerifiedUser(req, reply, { store, config });
    if (!user) return;
    const plan = String(req.body?.plan || '').trim();
    const check = store.canPurchasePlan(user.id, plan);
    if (!check.allowed) {
      return reply.code(409).send({
        error: check.reason,
        code: check.code,
        expiresAt: check.expiresAt || null,
      });
    }
    return reply.send({ ok: true, action: check.action });
  });

  app.post('/api/paypal/create-order', async (req, reply) => {
    const user = await requireVerifiedUser(req, reply, { store, config });
    if (!user) return;
    const check = store.canPurchasePlan(user.id, '24h-pass');
    if (!check.allowed) {
      return reply.code(409).send({
        error: check.reason,
        code: check.code,
        expiresAt: check.expiresAt || null,
      });
    }
    const order = await paypal.createOrder24hPass(config);
    return reply.send({ ok: true, id: order.id });
  });

  app.post('/api/paypal/capture-order', async (req, reply) => {
    const user = await requireVerifiedUser(req, reply, { store, config });
    if (!user) return;
    const orderId = String(req.body?.orderID || '').trim();
    if (!orderId) return reply.code(400).send({ error: 'Missing orderID' });

    const existingPass = store.getPassByOrderId(orderId);
    const isIdempotentRetry = Boolean(existingPass && (!existingPass.userId || existingPass.userId === user.id));
    if (!isIdempotentRetry) {
      const check = store.canPurchasePlan(user.id, '24h-pass');
      if (!check.allowed) {
        return reply.code(409).send({
          error: check.reason,
          code: check.code,
          expiresAt: check.expiresAt || null,
        });
      }
    }

    const captured = await paypal.captureOrder(config, orderId);
    if (captured.status !== 'COMPLETED') {
      return reply.code(400).send({ error: `Order status is ${captured.status}` });
    }
    const unit = captured.purchase_units?.[0];
    const cap = unit?.payments?.captures?.[0];
    if (cap?.amount?.currency_code !== 'USD' || Number(cap?.amount?.value) < 3) {
      return reply.code(400).send({ error: 'Unexpected payment amount' });
    }

    const durationMs = 24 * 60 * 60 * 1000;
    const pass = store.activatePass({
      userId: user.id,
      plan: '24h-pass',
      paypalOrderId: captured.id,
      durationMs,
      autoRenew: false,
      maxFileMb: 250,
    });
    store.recordOrder({
      userId: user.id,
      type: 'purchase',
      plan: '24h-pass',
      amount: cap.amount.value,
      currency: cap.amount.currency_code,
      status: 'paid',
      paypalOrderId: captured.id,
    });
    setPassCookie(reply, pass.id, { store, config, maxAgeSec: 24 * 60 * 60 });
    return reply.send({
      ok: true,
      plan: pass.plan,
      expiresAt: pass.expiresAt,
      maxFileMb: pass.maxFileMb,
      linkedEmail: user.email,
    });
  });

  app.post('/api/paypal/activate-subscription', async (req, reply) => {
    const user = await requireVerifiedUser(req, reply, { store, config });
    if (!user) return;
    const subId = String(req.body?.subscriptionID || '').trim();
    if (!subId) return reply.code(400).send({ error: 'Missing subscriptionID' });

    const sub = await paypal.getSubscription(config, subId);
    if (!['ACTIVE', 'APPROVED'].includes(sub.status)) {
      return reply.code(400).send({ error: `Subscription status is ${sub.status}` });
    }
    const isAnnual = config.paypalPlanAnnual && sub.plan_id === config.paypalPlanAnnual;
    const isMonthly = config.paypalPlanMonthly && sub.plan_id === config.paypalPlanMonthly;
    if (!isAnnual && !isMonthly) {
      return reply.code(400).send({ error: 'Unrecognized subscription plan' });
    }
    const targetPlan = isAnnual ? 'pro-annual' : 'pro-monthly';

    const check = store.canPurchasePlan(user.id, targetPlan);
    const isSameSubReplay = Boolean(check.currentPass && check.currentPass.paypalSubId === sub.id);
    if (!check.allowed && !isSameSubReplay) {
      await paypal.cancelSubscription(config, sub.id, 'Plan change blocked while current plan active').catch(() => {});
      return reply.code(409).send({
        error: check.reason,
        code: check.code,
        expiresAt: check.expiresAt || null,
      });
    }

    const keyInfo = store.preserveOrCreateProApiKey(user.id, targetPlan, user.email);
    const fallbackDurationMs = (isAnnual ? 370 : 35) * 24 * 60 * 60 * 1000;
    const nextBillingMs = parseFutureMs(sub.billing_info?.next_billing_time);
    const pass = store.activatePass({
      userId: user.id,
      plan: targetPlan,
      paypalSubId: sub.id,
      durationMs: fallbackDurationMs,
      expiresAt: nextBillingMs,
      autoRenew: true,
      maxFileMb: config.maxFileMbPro,
      apiKeyHash: keyInfo.keyHash,
    });

    if (['upgrade', 'resubscribe'].includes(check.action) && check.currentPass) {
      if (check.currentPass.paypalSubId && check.currentPass.paypalSubId !== sub.id && !check.currentPass.cancelledPermanently) {
        await paypal.cancelSubscription(config, check.currentPass.paypalSubId, `Upgraded to ${targetPlan}`).catch(() => {});
      }
      store.markPassUpgraded(check.currentPass.id);
    }

    store.recordOrder({
      userId: user.id,
      type: check.action === 'upgrade' ? 'upgrade' : 'subscription',
      plan: targetPlan,
      amount: isAnnual ? '48.00' : '7.00',
      currency: 'USD',
      status: 'active',
      paypalSubId: sub.id,
    });

    setPassCookie(reply, pass.id, { store, config, maxAgeSec: 365 * 24 * 60 * 60 });
    return reply.send({
      ok: true,
      plan: pass.plan,
      expiresAt: pass.expiresAt,
      autoRenew: pass.autoRenew,
      maxFileMb: pass.maxFileMb,
      apiKey: keyInfo.apiKey,
      existingKeyPreserved: keyInfo.preserved,
      upgradedFrom: check.action === 'upgrade' ? check.currentPass?.plan : null,
      linkedEmail: user.email,
    });
  });

  app.post(
    '/api/billing/auto-renew',
    { config: { rateLimit: { max: 15, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const user = await requireVerifiedUser(req, reply, { store, config });
      if (!user) return;
      const enabled = Boolean(req.body?.enabled);
      const pass = store.getActivePassForUser(user.id);
      if (!pass || !pass.paypalSubId) {
        return reply.code(400).send({
          error: 'No active recurring subscription found. 24-Hour Pass does not auto-renew.',
        });
      }
      if (pass.cancelledPermanently) {
        return reply.code(400).send({
          error: `Subscription was permanently cancelled and cannot be resumed. Subscribe again after ${fmtDate(pass.expiresAt)}.`,
        });
      }
      if (Boolean(pass.autoRenew) === enabled) {
        return reply.send({
          ok: true,
          autoRenew: enabled,
          status: pass.status,
          expiresAt: pass.expiresAt,
          message: enabled ? 'Auto-billing is already enabled.' : 'Auto-billing is already paused.',
        });
      }

      if (!enabled) {
        await paypal.suspendSubscription(config, pass.paypalSubId, 'User disabled auto-billing in AnyToMarkdown settings');
        store.setPassAutoRenew(pass.id, { autoRenew: false, status: 'paused' });
        store.recordOrder({
          userId: user.id,
          type: 'auto_billing_off',
          plan: pass.plan,
          amount: '0.00',
          status: 'paused',
          paypalSubId: pass.paypalSubId,
          externalEventId: `ui-pause-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        });
        return reply.send({
          ok: true,
          autoRenew: false,
          status: 'paused',
          expiresAt: pass.expiresAt,
          message: `Auto-billing disabled. You keep full Pro access until ${fmtDate(pass.expiresAt)}.`,
        });
      }

      await paypal.activateSubscription(config, pass.paypalSubId, 'User re-enabled auto-billing in AnyToMarkdown settings');
      store.setPassAutoRenew(pass.id, { autoRenew: true, status: 'active', paymentFailed: false });
      store.recordOrder({
        userId: user.id,
        type: 'auto_billing_on',
        plan: pass.plan,
        amount: '0.00',
        status: 'active',
        paypalSubId: pass.paypalSubId,
        externalEventId: `ui-resume-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      });
      return reply.send({
        ok: true,
        autoRenew: true,
        status: 'active',
        expiresAt: pass.expiresAt,
        message: 'Auto-billing enabled. Your subscription will renew automatically.',
      });
    }
  );

  app.post(
    '/api/billing/cancel-subscription',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const user = await requireVerifiedUser(req, reply, { store, config });
      if (!user) return;
      const pass = store.getActivePassForUser(user.id);
      if (!pass || !pass.paypalSubId) {
        return reply.code(400).send({ error: 'No active recurring subscription found.' });
      }
      if (pass.cancelledPermanently) {
        return reply.send({
          ok: true,
          autoRenew: false,
          status: 'cancelled',
          cancelledPermanently: true,
          expiresAt: pass.expiresAt,
          message: `Subscription already cancelled. Access remains active until ${fmtDate(pass.expiresAt)}.`,
        });
      }
      await paypal.cancelSubscription(config, pass.paypalSubId, 'User cancelled subscription in AnyToMarkdown settings');
      store.setPassAutoRenew(pass.id, {
        autoRenew: false,
        status: 'cancelled',
        cancelledPermanently: true,
      });
      store.recordOrder({
        userId: user.id,
        type: 'cancelled',
        plan: pass.plan,
        amount: '0.00',
        status: 'cancelled',
        paypalSubId: pass.paypalSubId,
        externalEventId: `ui-cancel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      });
      return reply.send({
        ok: true,
        autoRenew: false,
        status: 'cancelled',
        cancelledPermanently: true,
        expiresAt: pass.expiresAt,
        message: `Subscription cancelled. You keep Pro access until ${fmtDate(pass.expiresAt)}.`,
      });
    }
  );

  app.get('/api/account/orders', async (req, reply) => {
    const user = await resolveAuthUser(req, reply, { store, config });
    if (!user) return reply.code(401).send({ error: 'Sign in first' });
    const activePass = store.getActivePassForUser(user.id);
    return reply.send({
      ok: true,
      pass: activePass
        ? {
            plan: activePass.plan,
            status: activePass.status,
            autoRenew: Boolean(activePass.autoRenew),
            cancelledPermanently: Boolean(activePass.cancelledPermanently),
            paymentFailed: Boolean(activePass.paymentFailed),
            expiresAt: activePass.expiresAt,
            maxFileMb: activePass.maxFileMb,
            recurring: Boolean(activePass.paypalSubId),
          }
        : null,
      orders: store.getOrdersForUser(user.id),
    });
  });

  app.post('/api/paypal/webhook', async (req, reply) => {
    const event = req.body;
    const valid = await paypal.verifyWebhookSignature(config, req.headers, event);
    if (!valid) {
      return reply.code(400).send({ error: 'Invalid PayPal webhook signature' });
    }
    const type = String(event?.event_type || '');
    const eventId = String(event?.id || '');
    const res = event?.resource || {};
    const subId = res.billing_agreement_id || (type.startsWith('BILLING.SUBSCRIPTION.') ? res.id : '') || '';

    if (type === 'BILLING.SUBSCRIPTION.SUSPENDED' && subId) {
      store.applySubscriptionEvent(subId, { status: 'paused', autoRenew: false });
    } else if (type === 'BILLING.SUBSCRIPTION.CANCELLED' && subId) {
      store.applySubscriptionEvent(subId, {
        status: 'cancelled',
        autoRenew: false,
        cancelledPermanently: true,
      });
    } else if (type === 'BILLING.SUBSCRIPTION.EXPIRED' && subId) {
      store.applySubscriptionEvent(subId, {
        status: 'expired',
        autoRenew: false,
        disableApiKey: true,
      });
    } else if (type === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED' && subId) {
      store.applySubscriptionEvent(subId, { paymentFailed: true });
    } else if (type === 'BILLING.SUBSCRIPTION.ACTIVATED' && subId) {
      const nextMs = parseFutureMs(res.billing_info?.next_billing_time);
      store.applySubscriptionEvent(subId, {
        status: 'active',
        autoRenew: true,
        cancelledPermanently: false,
        paymentFailed: false,
        expiresAt: nextMs,
        disableApiKey: false,
      });
    } else if (type === 'PAYMENT.SALE.COMPLETED' && subId) {
      const existing = store.getPassBySubId(subId);
      const isAnnual = existing?.plan === 'pro-annual';
      let nextMs = parseFutureMs(res.billing_info?.next_billing_time);
      if (!nextMs) {
        nextMs = Date.now() + (isAnnual ? 370 : 35) * 24 * 60 * 60 * 1000;
      }
      const updated = store.applySubscriptionEvent(subId, {
        status: 'active',
        autoRenew: true,
        paymentFailed: false,
        expiresAt: nextMs,
        disableApiKey: false,
      });
      if (updated) {
        const amt = res.amount?.total || res.amount?.value || (isAnnual ? '48.00' : '7.00');
        store.recordOrder({
          userId: updated.userId,
          type: 'renewal',
          plan: updated.plan,
          amount: amt,
          currency: res.amount?.currency || res.amount?.currency_code || 'USD',
          status: 'paid',
          paypalSubId: subId,
          externalEventId: eventId || String(res.id || ''),
        });
      }
    } else if (type === 'PAYMENT.SALE.REFUNDED' || type === 'PAYMENT.SALE.REVERSED') {
      const refunded = store.refundPassByOrderOrSub({
        paypalOrderId: res.parent_payment || '',
        paypalSubId: res.billing_agreement_id || '',
      });
      if (refunded) {
        const amt = res.amount?.total || res.amount?.value || '0.00';
        store.recordOrder({
          userId: refunded.userId,
          type: 'refund',
          plan: refunded.plan,
          amount: amt,
          currency: res.amount?.currency || res.amount?.currency_code || 'USD',
          status: 'refunded',
          paypalOrderId: res.parent_payment || '',
          paypalSubId: res.billing_agreement_id || '',
          externalEventId: eventId || String(res.id || ''),
        });
      }
    }
    return reply.send({ ok: true });
  });

  app.post(
    '/api/telemetry',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    (req, reply) => {
      const body = req.body || {};
      const count = Math.min(50, Math.max(1, Number(body.count) || 1));
      const bytesIn = Math.min(500 * 1024 * 1024, Math.max(0, Number(body.bytesIn) || 0));
      const bytesOut = Math.min(500 * 1024 * 1024, Math.max(0, Number(body.bytesOut) || 0));
      store.recordConversionStats({ count, bytesIn, bytesOut });
      return reply.send({ ok: true, stats: store.getStats() });
    }
  );

  app.post(
    '/api/waitlist',
    { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } },
    (req, reply) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const plan = String(req.body?.plan || 'pro-paypal').trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180) {
        return reply.code(400).send({ error: 'Enter a valid email address' });
      }
      store.addWaitlist(plan, email);
      return reply.send({
        ok: true,
        message: 'Saved! We will email you when PayPal 24h Pass & Pro unlock goes live.',
      });
    }
  );

  app.post(
    '/api/admin/keys',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    (req, reply) => {
      if (!config.adminToken || req.headers['x-admin-token'] !== config.adminToken) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const label = String(req.body?.label || 'pro-key');
      const monthlyLimit = Math.max(100, Number(req.body?.monthlyLimit) || 2500);
      const created = store.createApiKey({ label, monthlyLimit });
      return reply.send({ ok: true, ...created });
    }
  );
}
