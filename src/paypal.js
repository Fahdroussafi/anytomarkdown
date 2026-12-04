/**
 * Minimal PayPal REST v1/v2 client using native fetch (zero external SDK deps).
 */

const tokenCache = new Map();

function getBaseUrl(config) {
  return config.paypalEnv === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
}

export async function getAccessToken(config) {
  if (!config.paypalClientId || !config.paypalClientSecret) {
    const err = new Error('PayPal is not configured on this server');
    err.statusCode = 503;
    throw err;
  }
  const cacheKey = `${config.paypalEnv}:${config.paypalClientId}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - 60_000) {
    return cached.token;
  }

  const auth = Buffer.from(`${config.paypalClientId}:${config.paypalClientSecret}`).toString('base64');
  const res = await fetch(`${getBaseUrl(config)}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`PayPal auth failed (${res.status}): ${txt.slice(0, 200)}`);
  }
  const data = await res.json();
  tokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3200) * 1000,
  });
  return data.access_token;
}

export async function createOrder24hPass(config) {
  const token = await getAccessToken(config);
  const res = await fetch(`${getBaseUrl(config)}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          custom_id: '24h-pass',
          description: 'AnyToMarkdown 24-Hour Unlimited Cloud Pass',
          amount: { currency_code: 'USD', value: '3.00' },
        },
      ],
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.id) {
    throw new Error(data.message || 'Could not create PayPal order');
  }
  return data;
}

export async function captureOrder(config, orderId) {
  const token = await getAccessToken(config);
  const safeId = encodeURIComponent(String(orderId || '').trim());
  const res = await fetch(`${getBaseUrl(config)}/v2/checkout/orders/${safeId}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.message || 'PayPal capture failed');
    err.statusCode = 400;
    throw err;
  }
  return data;
}

export async function getSubscription(config, subId) {
  const token = await getAccessToken(config);
  const safeId = encodeURIComponent(String(subId || '').trim());
  const res = await fetch(`${getBaseUrl(config)}/v1/billing/subscriptions/${safeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.message || 'Could not verify PayPal subscription');
    err.statusCode = 400;
    throw err;
  }
  return data;
}

async function postSubscriptionAction(config, subId, action, reason) {
  const token = await getAccessToken(config);
  const safeId = encodeURIComponent(String(subId || '').trim());
  const res = await fetch(`${getBaseUrl(config)}/v1/billing/subscriptions/${safeId}/${action}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reason: String(reason || '').slice(0, 127) }),
  });
  if (res.ok) return { ok: true };
  let msg = `PayPal subscription ${action} failed (${res.status})`;
  try {
    const data = await res.json();
    if (data?.message) msg = data.message;
  } catch {
    // 204/empty body already handled above; ignore non-JSON error body
  }
  const err = new Error(msg);
  err.statusCode = res.status >= 400 && res.status < 500 ? 400 : 502;
  throw err;
}

export async function suspendSubscription(config, subId, reason = 'User disabled auto-renewal') {
  return postSubscriptionAction(config, subId, 'suspend', reason);
}

export async function activateSubscription(config, subId, reason = 'User re-enabled auto-renewal') {
  return postSubscriptionAction(config, subId, 'activate', reason);
}

export async function cancelSubscription(config, subId, reason = 'User cancelled subscription') {
  return postSubscriptionAction(config, subId, 'cancel', reason);
}

export async function verifyWebhookSignature(config, headers, eventBody) {
  if (!config.paypalWebhookId) return false;
  const token = await getAccessToken(config);
  const res = await fetch(`${getBaseUrl(config)}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      transmission_id: headers['paypal-transmission-id'],
      transmission_time: headers['paypal-transmission-time'],
      cert_url: headers['paypal-cert-url'],
      auth_algo: headers['paypal-auth-algo'],
      transmission_sig: headers['paypal-transmission-sig'],
      webhook_id: config.paypalWebhookId,
      webhook_event: eventBody,
    }),
  });
  if (!res.ok) return false;
  const data = await res.json();
  return data.verification_status === 'SUCCESS';
}
