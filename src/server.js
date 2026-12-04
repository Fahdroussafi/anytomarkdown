import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { createStore } from './db.js';
import { createMailer } from './mailer.js';
import * as defaultPaypal from './paypal.js';
import { JobManager } from './workers/queue.js';
import { registerPageRoutes } from './routes/pages.js';
import { registerConvertRoutes } from './routes/convert.js';
import { registerBillingRoutes } from './routes/billing.js';
import { registerAuthRoutes } from './routes/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

export function buildServer(overrides = {}) {
  loadEnvFile(path.join(ROOT_DIR, '.env'));

  const config = {
    port: Number(overrides.port ?? process.env.PORT ?? 8055),
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    publicUrl: (overrides.publicUrl ?? process.env.PUBLIC_URL ?? 'http://127.0.0.1:8055').replace(/\/$/, ''),
    freeDailyLimit: Number(overrides.freeDailyLimit ?? process.env.FREE_DAILY_LIMIT ?? 10),
    maxFileMbFree: Number(overrides.maxFileMbFree ?? process.env.MAX_FILE_MB_FREE ?? 25),
    maxFileMbPro: Number(overrides.maxFileMbPro ?? process.env.MAX_FILE_MB_PRO ?? 500),
    jobTtlMs: Number(overrides.jobTtlMs ?? process.env.JOB_TTL_MS ?? 15 * 60 * 1000),
    maxHeavyConcurrency: Number(overrides.maxHeavyConcurrency ?? process.env.MAX_HEAVY_CONCURRENCY ?? 2),
    dbPath: overrides.dbPath ?? process.env.DB_PATH ?? path.join(ROOT_DIR, 'data', 'flipkit.json'),
    adminToken: overrides.adminToken ?? process.env.ADMIN_TOKEN ?? '',
    paypalEnv: overrides.paypalEnv ?? process.env.PAYPAL_ENV ?? 'live',
    paypalClientId: overrides.paypalClientId ?? process.env.PAYPAL_CLIENT_ID ?? '',
    paypalClientSecret: overrides.paypalClientSecret ?? process.env.PAYPAL_CLIENT_SECRET ?? '',
    paypalWebhookId: overrides.paypalWebhookId ?? process.env.PAYPAL_WEBHOOK_ID ?? '',
    paypalPlanMonthly: overrides.paypalPlanMonthly ?? process.env.PAYPAL_PLAN_MONTHLY ?? '',
    paypalPlanAnnual: overrides.paypalPlanAnnual ?? process.env.PAYPAL_PLAN_ANNUAL ?? '',
    smtpHost: overrides.smtpHost ?? process.env.SMTP_HOST ?? '',
    smtpPort: Number(overrides.smtpPort ?? process.env.SMTP_PORT ?? 465),
    smtpUser: overrides.smtpUser ?? process.env.SMTP_USER ?? '',
    smtpPass: overrides.smtpPass ?? process.env.SMTP_PASS ?? '',
    smtpFrom: overrides.smtpFrom ?? process.env.SMTP_FROM ?? 'AnyToMarkdown <noreply@anytomarkdown.com>',
    supportEmail: overrides.supportEmail ?? process.env.SUPPORT_EMAIL ?? '',
    adsenseClient: overrides.adsenseClient ?? process.env.ADSENSE_CLIENT ?? '',
    adSlotTop: overrides.adSlotTop ?? process.env.AD_SLOT_TOP ?? '',
    adSlotBottom: overrides.adSlotBottom ?? process.env.AD_SLOT_BOTTOM ?? '',
    adHtmlTop: overrides.adHtmlTop ?? process.env.AD_HTML_TOP ?? '',
    adHtmlBottom: overrides.adHtmlBottom ?? process.env.AD_HTML_BOTTOM ?? '',
  };

  const app = Fastify({
    logger: overrides.logger ?? { level: 'info' },
    trustProxy: overrides.trustProxy ?? '127.0.0.1',
    bodyLimit: 1024 * 1024,
  });

  const store = createStore(config.dbPath);
  const mailer = overrides.mailer || createMailer(config);
  const paypal = overrides.paypal ? { ...defaultPaypal, ...overrides.paypal } : defaultPaypal;
  const jobs = new JobManager({
    maxHeavyConcurrency: config.maxHeavyConcurrency,
    ttlMs: config.jobTtlMs,
  });

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    return payload;
  });

  app.register(cookie);
  app.register(rateLimit, {
    global: true,
    max: overrides.rateLimitMax ?? Number(process.env.RATE_LIMIT_MAX ?? 120),
    timeWindow: '1 minute',
    keyGenerator: (req) => req.ip,
  });
  app.register(multipart, {
    limits: {
      files: 1,
      fileSize: Math.max(config.maxFileMbFree, config.maxFileMbPro) * 1024 * 1024,
    },
  });

  app.register(fastifyStatic, {
    root: path.join(__dirname, 'public'),
    prefix: '/',
    decorateReply: false,
  });

  // Self-hosted browser ESM modules (no external CDN dependency)
  const vendorFiles = {
    '/vendor/fflate.js': path.join(ROOT_DIR, 'node_modules', 'fflate', 'esm', 'browser.js'),
    '/vendor/pdf-lib.js': path.join(ROOT_DIR, 'node_modules', 'pdf-lib', 'dist', 'pdf-lib.esm.min.js'),
    '/vendor/js-yaml.js': path.join(ROOT_DIR, 'node_modules', 'js-yaml', 'dist', 'js-yaml.mjs'),
    '/vendor/marked.js': path.join(ROOT_DIR, 'node_modules', 'marked', 'lib', 'marked.esm.js'),
  };
  for (const [route, filePath] of Object.entries(vendorFiles)) {
    app.get(route, (_req, reply) => {
      reply.type('application/javascript; charset=utf-8');
      reply.header('Cache-Control', 'public, max-age=86400');
      return fs.createReadStream(filePath);
    });
  }

  app.after(() => {
    app.get('/health', { config: { rateLimit: false } }, () => ({ ok: true, service: 'flipkit' }));

    registerPageRoutes(app, { store, config, mailer });
    registerConvertRoutes(app, { store, jobs, config });
    registerBillingRoutes(app, { store, config, paypal });
    registerAuthRoutes(app, { store, config, mailer, paypal });
  });

  app.addHook('onClose', async () => {
    jobs.stop();
    store.close();
  });

  return { app, store, jobs, config };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { app, config } = buildServer();
  app.listen({ port: config.port, host: config.host }).catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
}
