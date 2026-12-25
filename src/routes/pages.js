import { PLAN_META } from '../db.js';
import {
  buildPairTechnicalGuide,
  CONVERSION_MAP,
  FEATURED_TOOLS,
  FORMAT_META,
  SEO_PAIRS,
  SEO_PAIR_MAP,
  SPECIAL_TOOL_ROUTES,
  TOOL_CATEGORIES,
} from '../shared/formats.js';
import { renderIcon } from '../shared/icons.js';
import { getEffectivePass, resolveQuotaKey } from '../device.js';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val.toFixed(val >= 10 ? 0 : 1)} ${units[i]}`;
}

function renderMegaMenus() {
  const pdfCols = [
    {
      title: 'Organize PDF',
      links: [
        ['/merge-pdf', 'Merge PDF', 'merge'],
        ['/split-pdf', 'Split PDF', 'split'],
        ['/rotate-pdf', 'Rotate PDF', 'rotate'],
        ['/organize-pdf', 'Organize PDF', 'organize'],
      ],
    },
    {
      title: 'Edit & Sign',
      links: [
        ['/sign-pdf', 'Sign PDF', 'sign'],
        ['/watermark-pdf', 'Watermark PDF', 'watermark'],
        ['/page-numbers', 'Page Numbers', 'hash'],
        ['/crop-pdf', 'Crop PDF', 'crop'],
      ],
    },
    {
      title: 'Optimize & Security',
      links: [
        ['/compress-pdf', 'Compress PDF', 'compress'],
        ['/protect-pdf', 'Protect PDF', 'lock'],
        ['/unlock-pdf', 'Unlock PDF', 'unlock'],
      ],
    },
  ];

  const convCols = [
    {
      title: 'From PDF',
      links: [
        ['/convert/pdf-to-docx', 'PDF to Word', 'word'],
        ['/convert/pdf-to-pptx', 'PDF to PowerPoint', 'slides'],
        ['/convert/pdf-to-jpg', 'PDF to JPG', 'image'],
        ['/convert/pdf-to-md', 'PDF to Markdown', 'markdown'],
      ],
    },
    {
      title: 'To PDF & Office',
      links: [
        ['/convert/docx-to-pdf', 'Word to PDF', 'word'],
        ['/convert/xlsx-to-pdf', 'Excel to PDF', 'sheet'],
        ['/convert/pptx-to-pdf', 'PowerPoint to PDF', 'slides'],
        ['/convert/txt-to-pdf', 'TXT to PDF', 'text'],
      ],
    },
    {
      title: 'Images & HEIC',
      links: [
        ['/convert/heic-to-jpg', 'HEIC to JPG', 'phone'],
        ['/convert/jpg-to-pdf', 'JPG to PDF', 'image'],
        ['/convert/webp-to-png', 'WEBP to PNG', 'image'],
        ['/convert/png-to-ico', 'PNG to ICO', 'image'],
      ],
    },
    {
      title: 'Audio, Video & Data',
      links: [
        ['/convert/mp4-to-mp3', 'MP4 to MP3', 'audio'],
        ['/convert/mp4-to-gif', 'MP4 to GIF', 'video'],
        ['/convert/json-to-csv', 'JSON to CSV', 'data'],
        ['/convert/csv-to-json', 'CSV to JSON', 'data'],
      ],
    },
  ];

  const renderCols = (cols) =>
    cols
      .map(
        (c) => `
      <div class="mega-col">
        <div class="mega-title">${esc(c.title)}</div>
        ${c.links
          .map(
            ([href, label, icon]) =>
              `<a class="mega-link" href="${href}">${renderIcon(icon, 'mega-ic')}<span>${esc(label)}</span></a>`
          )
          .join('')}
      </div>`
      )
      .join('');

  return `
    <div id="menu-pdf" popover class="mega-popover" aria-label="PDF Tools menu">
      <div class="mega-grid">${renderCols(pdfCols)}</div>
    </div>
    <div id="menu-conv" popover class="mega-popover" aria-label="Converters menu">
      <div class="mega-grid">${renderCols(convCols)}</div>
    </div>
    <div id="menu-mobile" popover class="mega-popover mobile-menu-popover" aria-label="Mobile navigation">
      <div class="mega-grid">
        <div class="mega-col">
          <div class="mega-title">PDF Tools</div>
          <a class="mega-link" href="/merge-pdf">${renderIcon('merge', 'mega-ic')}<span>Merge PDF</span></a>
          <a class="mega-link" href="/split-pdf">${renderIcon('split', 'mega-ic')}<span>Split PDF</span></a>
          <a class="mega-link" href="/compress-pdf">${renderIcon('compress', 'mega-ic')}<span>Compress PDF</span></a>
          <a class="mega-link" href="/sign-pdf">${renderIcon('sign', 'mega-ic')}<span>Sign PDF</span></a>
          <a class="mega-link" href="/protect-pdf">${renderIcon('lock', 'mega-ic')}<span>Protect PDF</span></a>
        </div>
        <div class="mega-col">
          <div class="mega-title">Converters</div>
          <a class="mega-link" href="/convert/pdf-to-md">${renderIcon('markdown', 'mega-ic')}<span>PDF to Markdown</span></a>
          <a class="mega-link" href="/convert/pdf-to-docx">${renderIcon('word', 'mega-ic')}<span>PDF to Word</span></a>
          <a class="mega-link" href="/convert/docx-to-pdf">${renderIcon('word', 'mega-ic')}<span>Word to PDF</span></a>
          <a class="mega-link" href="/convert/heic-to-jpg">${renderIcon('phone', 'mega-ic')}<span>HEIC to JPG</span></a>
          <a class="mega-link" href="/convert/mp4-to-mp3">${renderIcon('audio', 'mega-ic')}<span>MP4 to MP3</span></a>
        </div>
        <div class="mega-col">
          <div class="mega-title">More</div>
          <a class="mega-link" href="/pricing">${renderIcon('zap', 'mega-ic')}<span>Pricing</span></a>
          <a class="mega-link" href="/api-docs">${renderIcon('data', 'mega-ic')}<span>REST API</span></a>
          <a class="mega-link" href="/settings">${renderIcon('shield', 'mega-ic')}<span>Account &amp; Settings</span></a>
          <a class="mega-link" href="/about">${renderIcon('archive', 'mega-ic')}<span>About</span></a>
          <a class="mega-link" href="/contact">${renderIcon('text', 'mega-ic')}<span>Contact</span></a>
        </div>
      </div>
    </div>
  `;
}

function renderAccountMenu(user, activePass, apiKeyInfo) {
  if (!user) return '';
  const verifiedUser = Boolean(user.emailVerified);
  const planBadge = activePass ? (activePass.plan === '24h-pass' ? '24h Pass' : 'Pro') : 'Free';
  return `
    <div id="menu-account" popover class="account-popover" aria-label="Account menu">
      <div class="acc-pop-head">
        <div class="acc-avatar">${esc((user.name || user.email || '?')[0].toUpperCase())}</div>
        <div class="acc-meta">
          <div class="acc-name">${esc(user.name || user.email.split('@')[0])}</div>
          <div class="acc-email">${esc(user.email)}</div>
        </div>
        <span class="pill ${verifiedUser ? 'pill-local' : 'pill-warn'}">${verifiedUser ? esc(planBadge) : 'Unverified'}</span>
      </div>
      ${
        apiKeyInfo
          ? `<div class="acc-pop-sub">API Key: <code class="mono">${esc(apiKeyInfo.keyPrefix)}…</code> (${apiKeyInfo.usedMonth}/${apiKeyInfo.monthlyLimit})</div>`
          : ''
      }
      <div class="acc-pop-list">
        <a class="acc-pop-item" href="/settings">Profile &amp; Settings</a>
        <button type="button" class="acc-pop-item" data-open-pricing>Billing, Pass &amp; API Key</button>
        ${!verifiedUser ? '<button type="button" class="acc-pop-item" id="menu-resend-btn">Resend Confirmation Email</button>' : ''}
        <div class="acc-pop-sep"></div>
        <button type="button" class="acc-pop-item" id="logout-btn">Sign out</button>
        <button type="button" class="acc-pop-item acc-pop-danger" id="menu-logout-all-btn">Sign out all devices</button>
      </div>
    </div>`;
}

function renderLayout({
  title,
  description,
  canonical,
  jsonLd,
  bodyHtml,
  bootData,
  paypalEnabled = false,
  adsenseClient = '',
  user = null,
  activePass = null,
  apiKeyInfo = null,
}) {
  const safeJson = JSON.stringify(bootData || {}).replace(/</g, '\\u003c');
  const firstName = user ? (user.name || user.email).split(/\s+/)[0] : '';
  const initial = user ? (user.name || user.email || '?')[0].toUpperCase() : '';
  const planBadge = activePass ? (activePass.plan === '24h-pass' ? '24h Pass' : 'Pro') : '';
  const expText = activePass?.expiresAt
    ? new Date(activePass.expiresAt).toISOString().slice(0, 10)
    : '';
  const verifiedUser = Boolean(user && user.emailVerified);
  const canPurchase = paypalEnabled && verifiedUser;

  const accountBanner = user
    ? `<div class="account-banner">
        <div class="acc-banner-left">
          <div class="acc-avatar">${esc(initial)}</div>
          <div>
            <div class="acc-banner-top">
              <strong>${esc(user.email)}</strong>
              ${
                !user.emailVerified
                  ? '<span class="pill pill-warn">Email unverified</span>'
                  : activePass
                    ? `<span class="pill pill-local">${esc(planBadge)} until ${esc(expText || 'active')}</span>`
                    : '<span class="pill pill-local">Verified</span>'
              }
            </div>
            <div class="muted acc-banner-sub">
              ${
                !user.emailVerified
                  ? 'Confirm your email from your inbox before purchasing.'
                  : apiKeyInfo
                    ? `API Key: <code class="mono">${esc(apiKeyInfo.keyPrefix)}…</code> (${apiKeyInfo.usedMonth}/${apiKeyInfo.monthlyLimit} used)`
                    : 'Purchases and API keys sync across all your devices.'
              }
            </div>
          </div>
        </div>
        <div class="account-actions">
          ${!user.emailVerified ? '<button type="button" class="btn btn-sm btn-secondary" id="resend-verify-btn">Resend Email</button>' : ''}
          ${
            verifiedUser && activePass && String(activePass.plan || '').startsWith('pro')
              ? '<button type="button" class="btn btn-sm btn-secondary" id="rotate-key-btn">New API Key</button>'
              : ''
          }
          <a class="btn btn-sm btn-ghost" href="/settings">Settings</a>
          <button type="button" class="btn btn-sm btn-ghost" id="logout-all-btn">Log out all</button>
          <button type="button" class="btn btn-sm btn-ghost" id="dialog-logout-btn">Sign out</button>
        </div>
      </div>`
    : `<div class="account-banner">
        <div class="muted">Sign in or create a free account so purchases and API keys sync across all devices.</div>
        <div class="account-actions">
          <button type="button" class="btn btn-sm btn-secondary" data-open-auth="login">Sign in</button>
          <button type="button" class="btn btn-sm btn-primary" data-open-auth="register">Create account</button>
        </div>
      </div>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${esc(canonical)}">
  <meta name="theme-color" content="#f6f7fb">
  <script>try{if(localStorage.getItem('flipkit-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}</script>
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="stylesheet" href="/styles.css">
  ${
    !activePass && adsenseClient
      ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(adsenseClient)}" crossorigin="anonymous"></script>`
      : ''
  }
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <div class="topbar-left">
        <a class="brand" href="/">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14l-3.5-3.5M19 15H5l3.5 3.5"/></svg>
          </span>
          <span>AnyToMarkdown</span>
        </a>
        <nav class="nav" aria-label="Main navigation">
          <a href="/merge-pdf" class="nav-hide-sm">Merge PDF</a>
          <a href="/split-pdf" class="nav-hide-sm">Split PDF</a>
          <a href="/compress-pdf" class="nav-hide-sm">Compress PDF</a>
          <button type="button" class="nav-trigger" popovertarget="menu-pdf">PDF Tools ${renderIcon('chevron', 'chev-ic')}</button>
          <button type="button" class="nav-trigger" popovertarget="menu-conv">Converters ${renderIcon('chevron', 'chev-ic')}</button>
        </nav>
      </div>
      <div class="topbar-right">
        <a href="/api-docs" class="nav-link nav-hide-sm">API</a>
        <a href="/pricing" class="nav-link nav-hide-sm">Pricing</a>
        <button type="button" id="theme-toggle" class="icon-btn" aria-label="Toggle dark mode" title="Toggle theme">
          <span class="icon-sun">${renderIcon('sun', 'svg-sm')}</span>
          <span class="icon-moon">${renderIcon('moon', 'svg-sm')}</span>
        </button>
        ${
          user
            ? `<button type="button" class="account-pill" popovertarget="menu-account" aria-label="Account menu">
                <span class="acc-avatar-sm">${esc(initial)}</span>
                <span class="nav-hide-sm">${esc(firstName)}</span>
                ${planBadge ? `<span class="acc-plan-tag">${esc(planBadge)}</span>` : ''}
                ${renderIcon('chevron', 'chev-ic')}
              </button>`
            : '<button type="button" class="btn btn-sm btn-ghost" data-open-auth="login">Sign in</button>'
        }
        <button type="button" class="btn btn-sm btn-primary" data-open-pricing>${planBadge || 'Pro'}</button>
        <button type="button" class="icon-btn nav-mobile-btn" popovertarget="menu-mobile" aria-label="Menu">
          <svg viewBox="0 0 24 24" class="svg-sm" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
        </button>
      </div>
    </div>
    ${renderMegaMenus()}
    ${renderAccountMenu(user, activePass, apiKeyInfo)}
  </header>

  <main>${bodyHtml}</main>
  <div id="auth-toast" class="auth-toast hidden" role="status" aria-live="polite"></div>

  <footer class="footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-brand">
          <strong>AnyToMarkdown</strong>
          <p class="muted">On-device privacy for images &amp; PDF editing. Network-isolated cloud workers for Office docs, PDF &amp; media.</p>
        </div>
        <div class="footer-col">
          <div class="footer-head">Tools</div>
          <a href="/merge-pdf">Merge PDF</a>
          <a href="/split-pdf">Split PDF</a>
          <a href="/compress-pdf">Compress PDF</a>
          <a href="/convert/pdf-to-docx">PDF to Word</a>
          <a href="/convert/heic-to-jpg">HEIC to JPG</a>
        </div>
        <div class="footer-col">
          <div class="footer-head">Product</div>
          <a href="/pricing">Pricing</a>
          <a href="/api-docs">REST API</a>
          <a href="/settings">Account &amp; Settings</a>
          <a href="/about">About AnyToMarkdown</a>
        </div>
        <div class="footer-col">
          <div class="footer-head">Legal &amp; Support</div>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/refund-policy">Refund Policy</a>
          <a href="/contact">Contact Us</a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; 2026 AnyToMarkdown. All rights reserved.</span>
        <span class="muted">Zero watermarks &bull; Cloud files auto-delete after 15 minutes</span>
      </div>
    </div>
  </footer>

  <dialog id="pricing-dialog" closedby="any" aria-labelledby="pricing-dialog-title">
    <div class="dialog-card">
      <div class="dialog-head">
        <div>
          <span class="pill pill-accent">${paypalEnabled ? 'Instant Unlock via PayPal' : 'PayPal Checkout'}</span>
          <h1 id="pricing-dialog-title">Unlock AnyToMarkdown Pro &amp; 24-Hour Pass</h1>
        </div>
        <button type="button" class="icon-btn" data-close-pricing aria-label="Close dialog">✕</button>
      </div>
      <p class="muted">Browser-local tools (Images, PDF Merge/Split/Rotate/Sign/Watermark, JSON/CSV) are always unlimited &amp; free. Upgrade for unlimited cloud jobs, 250–500 MB uploads &amp; REST API access.</p>
      ${accountBanner}
      <div id="paypal-status" class="paypal-result hidden" aria-live="polite"></div>
      <div class="plan-grid">
        <div class="plan-card">
          <div class="plan-title">24-Hour Pass</div>
          <div class="plan-price">\$3 <span>one-time</span></div>
          <ul>
            <li>Unlimited cloud conversions for 24h</li>
            <li>Up to 50 files per batch ZIP</li>
            <li>250 MB max file size</li>
          </ul>
          ${
            canPurchase && !activePass
              ? '<div id="pp-btn-24h" class="pp-btn-wrap"></div>'
              : activePass
                ? `<div class="plan-lock-note">${
                    activePass.plan === '24h-pass'
                      ? `Current plan active until ${esc(expText || 'expiration')}.`
                      : `Downgrade unavailable until ${esc(expText || 'current plan expires')}.`
                  }</div>`
                : user
                  ? '<button type="button" class="btn btn-secondary btn-block" disabled>Confirm Email to Buy</button>'
                  : '<button type="button" class="btn btn-secondary btn-block" data-open-auth="register">Sign in to Unlock</button>'
          }
        </div>
        <div class="plan-card plan-featured">
          <div class="plan-head-row">
            <div class="plan-title">Pro + API</div>
            <div class="billing-toggle" role="group" aria-label="Billing cycle">
              <button type="button" class="billing-btn active" data-billing-cycle="monthly">Monthly</button>
              <button type="button" class="billing-btn" data-billing-cycle="annual">Yearly -43%</button>
            </div>
          </div>
          <div class="plan-price" id="dialog-pro-price">\$7 <span>/ month</span></div>
          <ul>
            <li>Unlimited DOCX, PDF, HEIC, FFmpeg jobs</li>
            <li>500 MB max file size</li>
            <li>2,500 REST API calls / month</li>
          </ul>
          ${
            canPurchase
              ? `<div id="pp-btn-pro" class="pp-btn-wrap"></div>
                 <div id="pp-pro-lock-note" class="plan-lock-note hidden"></div>`
              : user
                ? '<button type="button" class="btn btn-primary btn-block" disabled>Confirm Email to Subscribe</button>'
                : '<button type="button" class="btn btn-primary btn-block" data-open-auth="register">Create Account to Subscribe</button>'
          }
        </div>
      </div>
      <p class="muted" style="font-size:.78rem;margin:.85rem 0 0;text-align:center">Manage auto-billing or cancel anytime in <a href="/settings" class="auth-link">Settings</a> &bull; <a href="/refund-policy" class="auth-link">Refund Policy</a> &bull; <a href="/terms" class="auth-link">Terms</a></p>
    </div>
  </dialog>

  <dialog id="auth-dialog" closedby="any" aria-labelledby="auth-dialog-title">
    <div class="auth-shell">
      <button type="button" class="icon-btn auth-close" data-close-auth aria-label="Close dialog">✕</button>

      <div class="auth-brand">
        <div class="auth-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14l-3.5-3.5M19 15H5l3.5 3.5"/></svg>
        </div>
        <h1 id="auth-dialog-title">Welcome back</h1>
        <p id="auth-dialog-sub" class="muted">Sign in to access your passes and API keys</p>
      </div>

      <div class="auth-seg" id="auth-seg" role="tablist">
        <button type="button" class="auth-seg-btn active" data-auth-tab="login">Sign in</button>
        <button type="button" class="auth-seg-btn" data-auth-tab="register">Create account</button>
      </div>

      <div id="auth-msg" class="auth-alert hidden" aria-live="polite"></div>

      <form id="login-form" class="auth-form">
        <label class="auth-field">
          <span class="auth-label">Email address</span>
          <input name="email" type="email" required autocomplete="email" placeholder="you@example.com">
        </label>
        <div class="auth-field">
          <div class="auth-label-row">
            <label class="auth-label" for="login-password">Password</label>
            <button type="button" class="auth-link" data-auth-tab="forgot">Forgot password?</button>
          </div>
          <div class="pw-wrap">
            <input id="login-password" name="password" type="password" required minlength="8" autocomplete="current-password" placeholder="Enter your password">
            <button type="button" class="pw-toggle" aria-label="Show password" data-pw-toggle>Show</button>
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-lg btn-block" data-submit-label="Sign in">Sign in</button>
        <div class="auth-switch muted">New to AnyToMarkdown? <button type="button" class="auth-link" data-auth-tab="register">Create an account</button></div>
      </form>

      <form id="register-form" class="auth-form hidden">
        <label class="auth-field">
          <span class="auth-label">Full name <span class="muted">(optional)</span></span>
          <input name="name" type="text" maxlength="120" autocomplete="name" placeholder="Ada Lovelace">
        </label>
        <label class="auth-field">
          <span class="auth-label">Email address</span>
          <input name="email" type="email" required autocomplete="email" placeholder="you@example.com">
        </label>
        <div class="auth-field">
          <label class="auth-label" for="reg-password">Password</label>
          <div class="pw-wrap">
            <input id="reg-password" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" data-pw-strength="reg">
            <button type="button" class="pw-toggle" aria-label="Show password" data-pw-toggle>Show</button>
          </div>
          <div class="pw-meter" id="pw-meter-reg" aria-live="polite">
            <div class="pw-bars"><span></span><span></span><span></span><span></span></div>
            <span class="pw-label">Minimum 8 characters</span>
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-lg btn-block" data-submit-label="Create account">Create account</button>
        <p class="auth-legal muted">By creating an account, you agree to our <a href="/terms" class="auth-link">Terms of Service</a> and <a href="/privacy" class="auth-link">Privacy Policy</a>.</p>
        <div class="auth-switch muted">Already have an account? <button type="button" class="auth-link" data-auth-tab="login">Sign in</button></div>
      </form>

      <form id="forgot-form" class="auth-form hidden">
        <label class="auth-field">
          <span class="auth-label">Email address</span>
          <input name="email" type="email" required autocomplete="email" placeholder="you@example.com">
        </label>
        <button type="submit" class="btn btn-primary btn-lg btn-block" data-submit-label="Send reset link">Send reset link</button>
        <div class="auth-switch"><button type="button" class="auth-link" data-auth-tab="login">← Back to sign in</button></div>
      </form>

      <div id="auth-verify-view" class="auth-verify hidden">
        <div class="auth-mail-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>
        </div>
        <h2>Check your inbox</h2>
        <p class="muted" id="auth-verify-copy">We sent a confirmation link to your email address. Click it to verify your account.</p>
        <div class="auth-verify-actions">
          <button type="button" class="btn btn-secondary btn-block" id="verify-resend-btn">Resend confirmation email</button>
          <button type="button" class="btn btn-primary btn-block" id="verify-continue-btn">Continue to AnyToMarkdown</button>
        </div>
      </div>
    </div>
  </dialog>

  <script id="flipkit-boot" type="application/json">${safeJson}</script>
  <script type="module" src="/js/app.js"></script>
</body>
</html>`;
}

function getAcceptAttr(pair) {
  if (!pair?.from) {
    return Object.keys(CONVERSION_MAP).map((ext) => `.${ext}`).join(',');
  }
  const from = pair.from;
  if (from === 'pdf') return '.pdf,application/pdf';
  if (from === 'jpg' || from === 'jpeg') return `.${from}`;
  const mime = FORMAT_META[from]?.mime?.split(';')[0];
  return mime ? `.${from},${mime}` : `.${from}`;
}

function renderOptionsControls() {
  return `
    <div class="sidebar-options">
      <label class="opt-field hidden" id="quality-wrap">
        <span class="opt-label">Quality <strong id="quality-val" class="mono">88%</strong></span>
        <input id="quality-slider" type="range" min="40" max="98" value="88">
      </label>
      <label class="opt-field hidden" id="dpi-wrap">
        <span class="opt-label">Output Resolution</span>
        <select id="pdf-dpi" class="field-input">
          <option value="150">150 DPI (Fast Screen)</option>
          <option value="300">300 DPI (HD Print)</option>
        </select>
      </label>
      <div class="opt-field hidden" id="imgpdf-wrap">
        <span class="opt-label">PDF Layout</span>
        <div class="opt-row">
          <select id="imgpdf-size" class="field-input" aria-label="PDF page size">
            <option value="fit">Fit Image</option>
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
          <select id="imgpdf-margin" class="field-input" aria-label="PDF margin">
            <option value="0">No Margin</option>
            <option value="24">Small Margin</option>
          </select>
        </div>
        <label class="check-inline hidden" id="imgpdf-combine-wrap">
          <input id="imgpdf-combine" type="checkbox" checked>
          <span>Combine all into 1 PDF</span>
        </label>
      </div>
      <label class="opt-field hidden" id="compress-wrap">
        <span class="opt-label">Compression Level</span>
        <select id="compress-level" class="field-input">
          <option value="recommended">Recommended (Balanced)</option>
          <option value="extreme">Extreme (Smallest File)</option>
          <option value="high">High Quality (Print)</option>
        </select>
      </label>
      <label class="opt-field hidden" id="password-wrap">
        <span class="opt-label">PDF Password</span>
        <input id="pdf-password" class="field-input" type="password" autocomplete="off" placeholder="Enter PDF password">
      </label>
      <label class="opt-field hidden" id="split-wrap">
        <span class="opt-label">Page Range</span>
        <input id="split-range" class="field-input" type="text" placeholder="All pages (or 1-3, 5)">
      </label>
      <label class="opt-field hidden" id="organize-wrap">
        <span class="opt-label">Page Order</span>
        <input id="organize-order" class="field-input" type="text" placeholder="e.g. 3, 1, 2 (omit to delete)">
      </label>
      <label class="opt-field hidden" id="rotate-wrap">
        <span class="opt-label">Rotation Angle</span>
        <select id="rotate-angle" class="field-input">
          <option value="90">90° Clockwise</option>
          <option value="180">180° Flip</option>
          <option value="270">270° (90° CCW)</option>
        </select>
      </label>
      <div class="opt-field hidden" id="watermark-wrap">
        <span class="opt-label">Watermark Text &amp; Style</span>
        <input id="wm-text" class="field-input" type="text" value="CONFIDENTIAL" placeholder="Watermark text" aria-label="Watermark text">
        <div class="opt-row">
          <label class="opt-sub">
            <span>Opacity <strong id="wm-op-val" class="mono">30%</strong></span>
            <input id="wm-opacity" type="range" min="15" max="80" value="30">
          </label>
          <select id="wm-angle" class="field-input" aria-label="Watermark angle">
            <option value="45">45° Diagonal</option>
            <option value="0">0° Flat</option>
          </select>
        </div>
      </div>
      <div class="opt-field hidden" id="pagenum-wrap">
        <span class="opt-label">Position &amp; Style</span>
        <div class="opt-row">
          <select id="pn-pos" class="field-input" aria-label="Page number position">
            <option value="bottom-center">Bottom Center</option>
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="top-right">Top Right</option>
          </select>
          <select id="pn-fmt" class="field-input" aria-label="Page number format">
            <option value="1/n">1 / N</option>
            <option value="1">1</option>
            <option value="page-n">Page 1 of N</option>
          </select>
        </div>
      </div>
      <div class="opt-field hidden" id="crop-wrap">
        <span class="opt-label">Trim Margins (pt)</span>
        <div class="crop-grid">
          <label><span>Top</span><input id="crop-top" class="field-input" type="number" min="0" max="300" value="24"></label>
          <label><span>Right</span><input id="crop-right" class="field-input" type="number" min="0" max="300" value="24"></label>
          <label><span>Bottom</span><input id="crop-bottom" class="field-input" type="number" min="0" max="300" value="24"></label>
          <label><span>Left</span><input id="crop-left" class="field-input" type="number" min="0" max="300" value="24"></label>
        </div>
      </div>
      <div class="opt-field hidden" id="sign-wrap">
        <span class="opt-label">Draw or Type Signature</span>
        <canvas id="sign-canvas" class="sign-canvas" width="280" height="88" aria-label="Draw signature"></canvas>
        <input id="sign-typed" class="field-input" type="text" placeholder="Or type signature text">
        <div class="opt-row">
          <select id="sign-page" class="field-input" aria-label="Signature page">
            <option value="last">Last Page</option>
            <option value="first">First Page</option>
            <option value="all">All Pages</option>
          </select>
          <select id="sign-pos" class="field-input" aria-label="Signature corner">
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="bottom-center">Bottom Center</option>
          </select>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="sign-clear-btn">Clear Signature</button>
      </div>
    </div>`;
}

function renderWorkspaceShell({ pair, quota, compactHome = false }) {
  const isPair = Boolean(pair);
  const acceptAttr = getAcceptAttr(pair);
  const fromUpper = pair?.from?.toUpperCase() || '';
  const selectLabel = isPair ? `Select .${fromUpper} files` : 'Select files';

  return `
  <div class="studio-shell${compactHome ? ' studio-compact' : ''}" id="converter-app">
    <div class="drop-alert hidden" id="drop-alert" role="alert"></div>

    <div class="dropzone${compactHome ? ' dropzone-compact' : ''}" id="dropzone" tabindex="0" role="button" aria-label="Drop files or click to select">
      <input id="file-input" type="file" accept="${esc(acceptAttr)}" multiple hidden>
      <div class="drop-content">
        <div class="drop-icon" aria-hidden="true">${renderIcon('upload', 'drop-svg')}</div>
        ${
          compactHome
            ? `<div class="drop-compact-copy">
                <strong>Quick Drop Zone</strong>
                <span>Drop any PDF, Office doc, image, audio, video, or JSON/CSV — auto-detects valid formats</span>
              </div>
              <span class="btn btn-primary">Browse Files</span>`
            : `<button type="button" class="btn btn-primary btn-xl">${esc(selectLabel)}</button>
              <div class="drop-title">or drag and drop files here (Ctrl+V to paste)</div>
              <div class="drop-hint">Accepts <strong>.${esc(fromUpper)}</strong> only • Up to 50 files • Cloud quota: <span id="quota-pill" class="mono">${quota.unlimited ? 'Unlimited' : `${quota.remaining}/${quota.dailyLimit}`}</span></div>`
        }
      </div>
    </div>

    <div class="workspace hidden" id="workspace">
      <div class="workspace-split">
        <div class="workspace-files">
          <div class="workspace-bar">
            <div class="file-summary">
              <strong id="queue-count">0 files</strong>
              <span id="queue-size" class="muted mono">0 KB</span>
              <span id="engine-indicator" class="pill pill-local">On-Device</span>
            </div>
            <div class="workspace-actions">
              <button type="button" class="btn btn-sm btn-ghost" id="add-more-btn">+ Add Files</button>
              <button type="button" class="btn btn-sm btn-ghost" id="clear-btn">Clear</button>
            </div>
          </div>
          <ul class="file-list" id="file-list"></ul>
        </div>

        <aside class="action-sidebar" aria-label="Conversion settings">
          <div class="sidebar-section">
            <label class="opt-label" for="target-select">Target Action</label>
            <select id="target-select" class="field-input field-select"></select>
            <div class="target-pills" id="target-pills"></div>
          </div>
          ${renderOptionsControls()}
          <button type="button" class="btn btn-primary btn-lg btn-block" id="convert-btn">
            Flip Files Now
          </button>
        </aside>
      </div>
    </div>

    <div class="receipt hidden" id="receipt">
      <div class="receipt-head">
        <div>
          <span class="pill pill-local" id="receipt-badge">Done</span>
          <h2 id="receipt-headline">Converted in 0.00s</h2>
          <p id="receipt-sub" class="muted"></p>
        </div>
        <div class="receipt-cta">
          <button type="button" class="btn btn-primary hidden" id="download-zip-btn">Download All (.ZIP)</button>
          <button type="button" class="btn btn-ghost" id="reset-btn">Flip More</button>
        </div>
      </div>
      <ul class="result-list" id="result-list"></ul>
    </div>
  </div>`;
}

function renderFeaturedDirectory() {
  return `
  <section class="directory-section" id="all-tools">
    <div class="container">
      <div class="cat-tabs" role="tablist" aria-label="Tool categories">
        ${TOOL_CATEGORIES.map(
          (c, i) =>
            `<button type="button" class="cat-tab${i === 0 ? ' active' : ''}" data-cat-tab="${esc(c.id)}">${esc(c.label)}</button>`
        ).join('')}
      </div>

      <div class="featured-grid" id="featured-grid">
        ${FEATURED_TOOLS.map((t) => {
          const badge =
            t.engine === 'local'
              ? '<span class="badge-local">Local</span>'
              : '<span class="badge-cloud">Cloud</span>';
          const hiddenCls = t.popular ? '' : ' hidden';
          return `
          <a class="feat-card${hiddenCls}" href="${esc(t.href)}" data-cat="${esc(t.category)}" data-popular="${t.popular ? '1' : '0'}" data-search="${esc(`${t.title} ${t.desc} ${t.slug}`.toLowerCase())}">
            <div class="feat-top">
              <span class="feat-icon" style="--ic:${esc(t.color)}">${renderIcon(t.iconKey, 'feat-svg')}</span>
              ${badge}
            </div>
            <h3>${esc(t.title)}</h3>
            <p>${esc(t.desc)}</p>
          </a>`;
        }).join('')}
      </div>

      <div id="search-pairs-wrap" class="search-pairs-wrap hidden">
        <div class="search-pairs-head">Matching Format Pairs</div>
        <div id="search-pairs-results" class="pairs-mini-grid"></div>
      </div>
      <div id="search-empty" class="search-empty hidden">No matching tools found — try another format like <code>pdf</code>, <code>heic</code>, <code>docx</code>, or <code>mp3</code>.</div>
    </div>
  </section>`;
}

function renderSeoDrawer() {
  return `
  <section class="seo-drawer-section">
    <div class="container">
      <details class="all-pairs-drawer">
        <summary>Browse all ${SEO_PAIRS.length} supported format pairs &amp; tools</summary>
        <div class="drawer-grid">
          ${SEO_PAIRS.map((p) => {
            const href = p.mode !== 'convert' ? `/${p.slug}` : `/convert/${p.slug}`;
            const label = p.mode !== 'convert' ? p.label || p.slug : `${p.from.toUpperCase()} → ${p.to.toUpperCase()}`;
            return `<a href="${href}">${esc(label)}</a>`;
          }).join('')}
        </div>
      </details>
    </div>
  </section>`;
}

export function registerPageRoutes(app, { store, config, mailer }) {
  function renderAdSlot(position, activePass) {
    if (activePass) return '';
    const slotId = position === 'top' ? config.adSlotTop : config.adSlotBottom;
    if (config.adsenseClient && slotId) {
      return `
        <div class="container ad-wrap">
          <aside class="ad-slot" aria-label="Advertisement">
            <span class="ad-label">Advertisement</span>
            <ins class="adsbygoogle" style="display:block" data-ad-client="${esc(config.adsenseClient)}" data-ad-slot="${esc(slotId)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
            <script>(adsbygoogle=window.adsbygoogle||[]).push({});</script>
          </aside>
        </div>`;
    }
    const rawHtml = position === 'top' ? config.adHtmlTop : config.adHtmlBottom;
    if (rawHtml) {
      return `
        <div class="container ad-wrap">
          <aside class="ad-slot" aria-label="Advertisement">
            <span class="ad-label">Advertisement</span>
            ${rawHtml}
          </aside>
        </div>`;
    }
    return '';
  }

  async function getAuthContext(req, reply) {
    const { user, pass: activePass } = await getEffectivePass(req, reply, { store, config });
    const quotaKey = resolveQuotaKey(req, reply, { store, config });
    const used = store.getDailyCount(quotaKey);
    const quota = {
      plan: activePass ? activePass.plan : 'free',
      unlimited: Boolean(activePass),
      dailyLimit: config.freeDailyLimit,
      used,
      remaining: activePass ? config.freeDailyLimit : Math.max(0, config.freeDailyLimit - used),
      maxFileMb: activePass ? activePass.maxFileMb : config.maxFileMbFree,
    };
    return {
      user,
      activePass,
      apiKeyInfo: user ? store.getUserApiKeyInfo(user.id) : null,
      paypalEnabled: Boolean(config.paypalClientId),
      adsenseClient: config.adsenseClient || '',
      quota,
    };
  }

  function makeBootData(preset = null, includeSeoIndex = false, authCtx = null) {
    const base = {
      preset,
      conversionMap: CONVERSION_MAP,
      formatMeta: FORMAT_META,
      maxFileMb: config.maxFileMbFree,
      account: authCtx?.user
        ? {
            signedIn: true,
            emailVerified: Boolean(authCtx.user.emailVerified),
            plan: authCtx.activePass?.plan || 'free',
            expiresAt: authCtx.activePass?.expiresAt || null,
            autoRenew: Boolean(authCtx.activePass?.autoRenew),
            cancelledPermanently: Boolean(authCtx.activePass?.cancelledPermanently),
          }
        : { signedIn: false, plan: 'free' },
      paypal: config.paypalClientId
        ? {
            enabled: true,
            clientId: config.paypalClientId,
            planMonthly: config.paypalPlanMonthly,
            planAnnual: config.paypalPlanAnnual,
          }
        : { enabled: false },
    };
    if (includeSeoIndex) {
      base.seoIndex = SEO_PAIRS.map((p) => ({
        slug: p.slug,
        href: p.mode !== 'convert' ? `/${p.slug}` : `/convert/${p.slug}`,
        label: p.mode !== 'convert' ? p.label || p.slug : `${p.from.toUpperCase()} → ${p.to.toUpperCase()}`,
        engine: p.engine,
      }));
    }
    return base;
  }

  app.get('/', async (req, reply) => {
    const stats = store.getStats();
    const authCtx = await getAuthContext(req, reply);
    const { quota } = authCtx;
    const bodyHtml = `
      <section class="home-hero">
        <div class="container">
          <div class="hero-kicker">
            <span class="pill pill-local">${renderIcon('shield', 'pill-ic')} 0-Upload Local Mode for Images &amp; PDF Editing</span>
            <span class="proof-pill" id="live-stats">
              <span class="mono">${stats.totalConversions.toLocaleString()}</span> files flipped
              ${stats.bytesSaved > 0 ? `• <span class="mono">${esc(formatBytes(stats.bytesSaved))}</span> saved` : ''}
              • <span id="quota-pill" class="mono">${quota.unlimited ? 'Unlimited' : `${quota.remaining}/${quota.dailyLimit}`}</span> cloud${quota.unlimited ? '' : ' left'}
            </span>
          </div>
          <h1 class="home-title">Every file tool you need, in one place.</h1>
          <p class="home-sub">Merge, split, compress, sign, and convert PDFs, Office docs, iPhone HEICs, images, and media — zero watermarks.</p>

          <div class="search-hero-wrap">
            ${renderIcon('search', 'search-ic')}
            <input type="search" id="tool-search" class="hero-search" placeholder="Search 80+ tools (e.g. PDF to Word, Compress, HEIC, MP4, Sign)..." aria-label="Search tools">
          </div>

          ${renderWorkspaceShell({ pair: null, quota, compactHome: true })}
        </div>
      </section>

      ${renderAdSlot('top', authCtx.activePass)}

      ${renderFeaturedDirectory()}

      <section class="trust-strip">
        <div class="container trust-grid">
          <div class="trust-card">
            <div class="trust-ic">${renderIcon('shield', 'svg-md')}</div>
            <h3>Private by Default</h3>
            <p>Images, JSON/CSV, and PDF Merge, Split, Rotate, Sign, Watermark &amp; Crop run 100% inside your browser.</p>
          </div>
          <div class="trust-card">
            <div class="trust-ic">${renderIcon('zap', 'svg-md')}</div>
            <h3>Network-Isolated Cloud</h3>
            <p>DOCX, Compression, HEIC &amp; FFmpeg run in zero-network sandboxes and auto-delete in 15 minutes.</p>
          </div>
          <div class="trust-card">
            <div class="trust-ic">${renderIcon('archive', 'svg-md')}</div>
            <h3>Fast Batch ZIP &amp; API</h3>
            <p>Drop up to 50 files at once, see exact size saved, download one clean ZIP, or automate via REST API.</p>
          </div>
        </div>
      </section>

      ${renderAdSlot('bottom', authCtx.activePass)}

      ${renderSeoDrawer()}
    `;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: 'AnyToMarkdown — Clean PDF, Document, Image & Media Tools',
        description: 'Merge, split, compress, sign, and convert PDF, DOCX, HEIC, JPG, WEBP, MP4, and JSON. On-device privacy, zero watermarks.',
        canonical: `${config.publicUrl}/`,
        bootData: makeBootData(null, true, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  });

  async function renderPairPage(req, reply, pair) {
    const stats = store.getStats();
    const authCtx = await getAuthContext(req, reply);
    const { quota } = authCtx;
    const fromUpper = pair.from.toUpperCase();
    const specialTo = Object.fromEntries(SPECIAL_TOOL_ROUTES.map((t) => [t.mode, t.label]));
    const toUpper = specialTo[pair.mode] || pair.to.toUpperCase();
    const canonical = pair.mode !== 'convert' ? `${config.publicUrl}/${pair.slug}` : `${config.publicUrl}/convert/${pair.slug}`;

    const feat = FEATURED_TOOLS.find((f) => f.slug === pair.slug);
    const catLabel = TOOL_CATEGORIES.find((c) => c.id === feat?.category)?.label || 'Converters';
    const related = FEATURED_TOOLS.filter((f) => f.slug !== pair.slug && (feat ? f.category === feat.category : f.popular)).slice(0, 6);
    const guide = buildPairTechnicalGuide(pair);
    const badge =
      pair.engine === 'local'
        ? `<span class="pill pill-local">${renderIcon('shield', 'pill-ic')} 100% On-Device • Never Uploaded</span>`
        : `<span class="pill pill-accent">${renderIcon('zap', 'pill-ic')} Isolated Cloud • Auto-Deletes in 15m</span>`;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: pair.faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    };

    const bodyHtml = `
      <section class="tool-hero">
        <div class="container">
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <span>${esc(catLabel)}</span>
            <span aria-hidden="true">/</span>
            <strong>${esc(feat?.title || `${fromUpper} to ${toUpper}`)}</strong>
          </nav>

          <div class="tool-header">
            <div class="tool-badges">
              ${badge}
              <span class="proof-pill" id="live-stats"><span class="mono">${stats.totalConversions.toLocaleString()}</span> files flipped</span>
            </div>
            <h1 class="tool-title">${esc(pair.h1)}</h1>
            <p class="tool-sub">${esc(pair.subtitle)}</p>
          </div>

          ${renderWorkspaceShell({ pair, quota, compactHome: false })}
        </div>
      </section>

      <section class="seo-details">
        <div class="container seo-grid">
          <div class="seo-card">
            <h2>How to use ${esc(feat?.title || `${fromUpper} to ${toUpper}`)}</h2>
            <ol class="steps-list">
              <li>Select or drop your <strong>.${esc(pair.from)}</strong> files above.</li>
              <li>Adjust options on the right if needed (quality, DPI, page range, or password).</li>
              <li>Click the action button and download individually or as a single ZIP.</li>
            </ol>
            <p class="muted">${esc(pair.hook)}</p>
          </div>
          <div class="seo-card">
            <h2>Frequently Asked Questions</h2>
            <div class="faq-list">
              ${pair.faqs
                .map((f) => `<details open><summary>${esc(f.q)}</summary><p class="muted">${esc(f.a)}</p></details>`)
                .join('')}
            </div>
          </div>
        </div>
        ${
          guide
            ? `<div class="container seo-guide-wrap">
                <div class="seo-card seo-guide-card">
                  <h2>${guide.isSpecialTool ? 'Technical Details &amp; Privacy' : `${esc(fromUpper)} vs ${esc(toUpper)} — Format Guide`}</h2>
                  <p class="muted">${esc(guide.engineSummary)}</p>
                  <div class="format-compare-grid">
                    ${
                      guide.fromDetail
                        ? `<div class="format-box">
                            <div class="format-box-head">
                              <strong>${esc(guide.fromDetail.name)}</strong>
                              ${guide.fromDetail.standard ? `<span class="pill pill-accent">${esc(guide.fromDetail.standard)}</span>` : ''}
                            </div>
                            <p class="muted">${esc(guide.fromDetail.summary)}</p>
                          </div>`
                        : ''
                    }
                    ${
                      guide.toDetail
                        ? `<div class="format-box">
                            <div class="format-box-head">
                              <strong>${esc(guide.toDetail.name)}</strong>
                              ${guide.toDetail.standard ? `<span class="pill pill-local">${esc(guide.toDetail.standard)}</span>` : ''}
                            </div>
                            <p class="muted">${esc(guide.toDetail.summary)}</p>
                          </div>`
                        : ''
                    }
                  </div>
                  <ul class="guide-tips">
                    ${guide.tips.map((t) => `<li>${esc(t)}</li>`).join('')}
                  </ul>
                </div>
              </div>`
            : ''
        }
      </section>

      ${renderAdSlot('bottom', authCtx.activePass)}

      <section class="related-section">
        <div class="container">
          <h2>Related Tools</h2>
          <div class="featured-grid">
            ${related
              .map(
                (t) => `
              <a class="feat-card" href="${esc(t.href)}">
                <div class="feat-top">
                  <span class="feat-icon" style="--ic:${esc(t.color)}">${renderIcon(t.iconKey, 'feat-svg')}</span>
                  <span class="${t.engine === 'local' ? 'badge-local' : 'badge-cloud'}">${t.engine === 'local' ? 'Local' : 'Cloud'}</span>
                </div>
                <h3>${esc(t.title)}</h3>
                <p>${esc(t.desc)}</p>
              </a>`
              )
              .join('')}
          </div>
        </div>
      </section>
    `;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: pair.title,
        description: pair.subtitle,
        canonical,
        jsonLd,
        bootData: makeBootData({ from: pair.from, to: pair.to, mode: pair.mode }, false, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  }

  app.get('/convert/:pair', (req, reply) => {
    const pair = SEO_PAIR_MAP.get(String(req.params.pair || '').toLowerCase());
    if (!pair) return reply.redirect('/');
    return renderPairPage(req, reply, pair);
  });

  for (const t of SPECIAL_TOOL_ROUTES) {
    app.get(`/${t.slug}`, (req, reply) => renderPairPage(req, reply, SEO_PAIR_MAP.get(t.slug)));
  }

  app.get('/pricing', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const curPlan = authCtx.activePass?.plan || 'free';
    const curRank = PLAN_META[curPlan]?.rank || 0;
    const expStr = authCtx.activePass?.expiresAt
      ? new Date(authCtx.activePass.expiresAt).toISOString().slice(0, 10)
      : '';
    const passBtnHtml =
      curRank > 1
        ? `<button type="button" class="btn btn-secondary btn-block" disabled>Available after ${esc(expStr)}</button>`
        : curRank === 1
          ? `<button type="button" class="btn btn-secondary btn-block" disabled>Current Plan (until ${esc(expStr)})</button>`
          : `<button type="button" class="btn btn-secondary btn-block" data-open-pricing>${config.paypalClientId ? 'Unlock with PayPal' : 'PayPal Coming Soon'}</button>`;
    const proBtnHtml =
      curPlan === 'pro-annual'
        ? `<a href="/settings" class="btn btn-primary btn-block">Current Plan — Manage Billing</a>`
        : curPlan === 'pro-monthly'
          ? `<button type="button" class="btn btn-primary btn-block" data-open-pricing>Current: Monthly (Upgrade to Annual)</button>`
          : `<button type="button" class="btn btn-primary btn-block" data-open-pricing>${config.paypalClientId ? 'Subscribe with PayPal' : 'Join PayPal Waitlist'}</button>`;

    const bodyHtml = `
      <section class="page-section">
        <div class="container narrow">
          <span class="pill pill-accent">Simple, Honest Pricing</span>
          <h1>Free in your browser. Pay only for heavy cloud batches.</h1>
          <p class="muted">Browser-local tools are unlimited forever. Get ${config.freeDailyLimit} free cloud conversions daily, or unlock unlimited cloud processing via PayPal.</p>
          <div class="plan-grid">
            <div class="plan-card">
              <div class="plan-title">Free Forever</div>
              <div class="plan-price">\$0</div>
              <ul>
                <li>Unlimited browser-local conversions</li>
                <li>${config.freeDailyLimit} cloud conversions / day</li>
                <li>Max ${config.maxFileMbFree} MB per file</li>
                <li>Zero watermarks</li>
              </ul>
              <a href="/" class="btn btn-secondary btn-block">Start Converting</a>
            </div>
            <div class="plan-card">
              <div class="plan-title">24-Hour Pass</div>
              <div class="plan-price">\$3 <span>one-time</span></div>
              <ul>
                <li>Unlimited cloud conversions for 24h</li>
                <li>Up to 50 files per batch ZIP</li>
                <li>250 MB max file size</li>
                <li>No recurring subscription</li>
              </ul>
              ${passBtnHtml}
            </div>
            <div class="plan-card plan-featured">
              <div class="plan-title">Pro + REST API</div>
              <div class="plan-price">\$7 <span>/ month</span></div>
              <div class="muted" style="font-size:.82rem;margin:-6px 0 8px">or <strong>\$48/year</strong> (\$4/mo — save 43%)</div>
              <ul>
                <li>Unlimited DOCX, HEIC, PDF, FFmpeg jobs</li>
                <li>500 MB max file size</li>
                <li>2,500 REST API requests / month</li>
                <li>Priority worker queue</li>
              </ul>
              ${proBtnHtml}
            </div>
          </div>
        </div>
      </section>
    `;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: 'Pricing — AnyToMarkdown',
        description: 'AnyToMarkdown free tier, \$3 24-hour pass, and \$7/mo Pro + REST API plans.',
        canonical: `${config.publicUrl}/pricing`,
        bootData: makeBootData(null, false, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  });

  app.get('/settings', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const { user, activePass, apiKeyInfo } = authCtx;
    if (!user) {
      const bodyHtml = `
        <section class="auth-page-wrap">
          <div class="auth-page-card">
            <div class="auth-brand">
              <div class="auth-logo" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14l-3.5-3.5M19 15H5l3.5 3.5"/></svg>
              </div>
              <h1>Sign in to view Settings</h1>
              <p class="muted">Manage your profile, auto-billing, order history, and API keys.</p>
            </div>
            <div class="auth-verify-actions">
              <button type="button" class="btn btn-primary btn-lg btn-block" data-open-auth="login">Sign in</button>
              <button type="button" class="btn btn-secondary btn-lg btn-block" data-open-auth="register">Create account</button>
            </div>
          </div>
        </section>`;
      return reply.type('text/html; charset=utf-8').send(
        renderLayout({
          title: 'Account & Settings — AnyToMarkdown',
          description: 'Manage your AnyToMarkdown profile, billing, auto-renewal, and API keys.',
          canonical: `${config.publicUrl}/settings`,
          bootData: makeBootData(null, false, authCtx),
          ...authCtx,
          bodyHtml,
        })
      );
    }

    const orders = store.getOrdersForUser(user.id);
    const curPlan = activePass?.plan || 'free';
    const planLabel = PLAN_META[curPlan]?.label || curPlan;
    const isRecurring = Boolean(activePass?.paypalSubId);
    const expDate = activePass?.expiresAt
      ? new Date(activePass.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
      : '';
    const joinedDate = user.createdAt ? new Date(user.createdAt).toISOString().slice(0, 10) : '';

    let statusPill = '<span class="pill pill-accent">Free</span>';
    if (activePass) {
      if (activePass.paymentFailed) {
        statusPill = '<span class="pill pill-warn">Payment Failed</span>';
      } else if (activePass.cancelledPermanently) {
        statusPill = '<span class="pill pill-warn">Cancelled</span>';
      } else if (isRecurring && !activePass.autoRenew) {
        statusPill = '<span class="pill pill-warn">Auto-Renew Off</span>';
      } else {
        statusPill = '<span class="pill pill-local">Active</span>';
      }
    }

    const orderRowsHtml = orders.length
      ? orders
          .map((o) => {
            const d = o.createdAt ? new Date(o.createdAt).toISOString().slice(0, 10) : '';
            const ref = o.paypalOrderId || o.paypalSubId || o.id.slice(0, 12);
            const eventMap = {
              purchase: 'One-Time Pass',
              subscription: 'Subscription',
              upgrade: 'Plan Upgrade',
              renewal: 'Auto-Renewal',
              auto_billing_off: 'Auto-Billing Paused',
              auto_billing_on: 'Auto-Billing Enabled',
              cancelled: 'Subscription Cancelled',
              refund: 'Refunded',
            };
            const stClass = ['paid', 'active'].includes(o.status)
              ? 'pill-local'
              : o.status === 'refunded'
                ? 'pill-err'
                : 'pill-warn';
            return `<tr>
              <td class="mono">${esc(d)}</td>
              <td>${esc(o.planLabel || o.plan)} <span class="muted">(${esc(eventMap[o.type] || o.type)})</span></td>
              <td class="mono">\$${esc(o.amount)} ${esc(o.currency || 'USD')}</td>
              <td class="mono" style="font-size:.78rem">${esc(ref)}</td>
              <td><span class="pill ${stClass}">${esc(o.status)}</span></td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="5" class="muted" style="text-align:center;padding:1.25rem">No orders or billing events yet.</td></tr>`;

    const apiUsagePct = apiKeyInfo
      ? Math.min(100, Math.round(((apiKeyInfo.usedMonth || 0) / Math.max(1, apiKeyInfo.monthlyLimit || 2500)) * 100))
      : 0;

    const bodyHtml = `
      <section class="page-section">
        <div class="container settings-wrap">
          <div class="settings-head">
            <div>
              <h1>Account &amp; Settings</h1>
              <p class="muted">Manage your profile, subscription renewal, order history, and API keys.</p>
            </div>
            <span class="pill ${user.emailVerified ? 'pill-local' : 'pill-warn'}">${user.emailVerified ? 'Verified Account' : 'Email Unverified'}</span>
          </div>

          <div class="settings-stack">
            <article class="settings-card" id="sec-profile">
              <div class="settings-card-head">
                <h2>Profile</h2>
                ${joinedDate ? `<span class="muted" style="font-size:.82rem">Member since ${esc(joinedDate)}</span>` : ''}
              </div>
              <div id="profile-msg" class="auth-alert hidden" aria-live="polite"></div>
              <form id="settings-profile-form" class="auth-form">
                <div class="settings-two-col">
                  <label class="auth-field">
                    <span class="auth-label">Display name</span>
                    <input name="name" type="text" required maxlength="120" value="${esc(user.name)}">
                  </label>
                  <label class="auth-field">
                    <span class="auth-label">Email address</span>
                    <input type="email" value="${esc(user.email)}" disabled>
                  </label>
                </div>
                <div class="settings-actions">
                  <button type="submit" class="btn btn-primary" data-submit-label="Save changes">Save changes</button>
                  ${
                    !user.emailVerified
                      ? '<button type="button" class="btn btn-secondary" id="settings-resend-btn">Resend confirmation email</button>'
                      : ''
                  }
                </div>
              </form>
            </article>

            <article class="settings-card" id="sec-billing">
              <div class="settings-card-head">
                <h2>Plan &amp; Billing</h2>
                ${statusPill}
              </div>
              <div id="billing-msg" class="auth-alert hidden" aria-live="polite"></div>

              <div class="plan-summary-row">
                <div>
                  <div class="plan-summary-title">${esc(planLabel)}</div>
                  <div class="muted" style="font-size:.86rem">
                    ${
                      activePass
                        ? `Up to ${esc(activePass.maxFileMb)} MB per upload &bull; ${
                            activePass.cancelledPermanently
                              ? `Pro access ends on ${esc(expDate)}`
                              : activePass.autoRenew
                                ? `Renews on ${esc(expDate)}`
                                : `Access ends on ${esc(expDate)}`
                          }`
                        : `${config.freeDailyLimit} free cloud jobs/day &bull; ${config.maxFileMbFree} MB limit &bull; Unlimited browser-local tools`
                    }
                  </div>
                </div>
                <div class="settings-actions">
                  ${
                    activePass?.cancelledPermanently
                      ? '<button type="button" class="btn btn-primary btn-sm" data-open-pricing>Resubscribe</button>'
                      : curPlan === 'pro-monthly'
                        ? '<button type="button" class="btn btn-primary btn-sm" data-open-pricing>Upgrade to Annual (-43%)</button>'
                        : curPlan !== 'pro-annual'
                          ? '<button type="button" class="btn btn-primary btn-sm" data-open-pricing>Upgrade Plan</button>'
                          : ''
                  }
                </div>
              </div>

              ${
                isRecurring && !activePass.cancelledPermanently
                  ? `<div class="toggle-row">
                      <div>
                        <div class="toggle-title">Automatic Renewal</div>
                        <div class="muted" id="auto-renew-copy" style="font-size:.82rem">
                          ${
                            activePass.autoRenew
                              ? `Renews automatically via PayPal on ${esc(expDate)}.`
                              : `Paused — no future charges. You keep Pro access until ${esc(expDate)}.`
                          }
                        </div>
                      </div>
                      <label class="switch">
                        <input type="checkbox" role="switch" id="auto-renew-toggle" aria-label="Enable automatic billing renewal" ${
                          activePass.autoRenew ? 'checked' : ''
                        }>
                        <span class="switch-slider"></span>
                      </label>
                    </div>
                    <div class="sub-cancel-row">
                      <span class="muted" style="font-size:.82rem">Want to end your subscription completely instead of pausing renewal?</span>
                      <button type="button" class="btn btn-sm btn-danger-ghost" id="cancel-sub-btn">Cancel Subscription</button>
                    </div>`
                  : activePass && !isRecurring
                    ? `<div class="plan-lock-note">24-Hour Pass is a one-time payment with no recurring billing.</div>`
                    : ''
              }

              ${
                activePass && PLAN_META[curPlan]?.rank > 1
                  ? `<div class="plan-lock-note">Need a lower tier? You can switch once your current period ends on <strong>${esc(expDate)}</strong>.</div>`
                  : ''
              }

              <h3 class="sub-section-title">Order &amp; Billing History</h3>
              <div class="orders-table-wrap">
                <table class="orders-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Amount</th>
                      <th>Reference</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody id="orders-table-body">${orderRowsHtml}</tbody>
                </table>
              </div>
            </article>

            <article class="settings-card" id="sec-api">
              <div class="settings-card-head">
                <h2>Developer REST API Key</h2>
                <a href="/api-docs" class="auth-link" style="font-size:.84rem">API Docs →</a>
              </div>
              <div id="api-msg" class="auth-alert hidden" aria-live="polite"></div>
              ${
                apiKeyInfo
                  ? `<div class="api-box">
                      <div class="api-meta-row">
                        <span>Active Key: <code class="mono" id="settings-key-prefix">${esc(apiKeyInfo.keyPrefix)}…</code></span>
                        <span class="mono muted" style="font-size:.82rem">${apiKeyInfo.usedMonth} / ${apiKeyInfo.monthlyLimit} requests this month</span>
                      </div>
                      <div class="usage-bar"><span style="width:${apiUsagePct}%"></span></div>
                      <div class="settings-actions">
                        <button type="button" class="btn btn-secondary btn-sm" id="settings-rotate-key-btn">Rotate API Key</button>
                      </div>
                      <div id="settings-new-key-box" class="new-key-box hidden">
                        <span class="muted" style="font-size:.78rem">Save your new secret key now (shown once):</span>
                        <div class="new-key-row">
                          <code class="mono" id="settings-new-key-val"></code>
                          <button type="button" class="btn btn-sm btn-primary" id="settings-copy-key-btn">Copy</button>
                        </div>
                      </div>
                    </div>`
                  : `<p class="muted" style="margin:0;font-size:.88rem">Upgrade to <strong>Pro Monthly</strong> or <strong>Pro Annual</strong> to unlock a 2,500 req/month REST API key.</p>`
              }
            </article>

            <article class="settings-card" id="sec-security">
              <div class="settings-card-head">
                <h2>Security &amp; Sessions</h2>
                <button type="button" class="btn btn-sm btn-ghost" id="settings-logout-all-btn">Sign out all devices</button>
              </div>
              <div id="pw-msg" class="auth-alert hidden" aria-live="polite"></div>
              <form id="settings-password-form" class="auth-form">
                <div class="settings-two-col">
                  <div class="auth-field">
                    <label class="auth-label" for="cur-pw">Current password</label>
                    <div class="pw-wrap">
                      <input id="cur-pw" name="currentPassword" type="password" required autocomplete="current-password" placeholder="Enter current password">
                      <button type="button" class="pw-toggle" aria-label="Show password" data-pw-toggle>Show</button>
                    </div>
                  </div>
                  <div class="auth-field">
                    <label class="auth-label" for="new-pw">New password</label>
                    <div class="pw-wrap">
                      <input id="new-pw" name="newPassword" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" data-pw-strength="settings">
                      <button type="button" class="pw-toggle" aria-label="Show password" data-pw-toggle>Show</button>
                    </div>
                    <div class="pw-meter" id="pw-meter-settings" aria-live="polite">
                      <div class="pw-bars"><span></span><span></span><span></span><span></span></div>
                      <span class="pw-label">Minimum 8 characters</span>
                    </div>
                  </div>
                </div>
                <div>
                  <button type="submit" class="btn btn-secondary" data-submit-label="Update password">Update password</button>
                </div>
              </form>

              <details class="danger-drawer">
                <summary>Delete Account &amp; Data</summary>
                <div id="delete-msg" class="auth-alert hidden" style="margin-top:.75rem" aria-live="polite"></div>
                <p class="muted" style="font-size:.84rem;margin:.6rem 0">Permanently deletes your AnyToMarkdown account, revokes all API keys, and cancels any active PayPal subscription. This cannot be undone.</p>
                <form id="settings-delete-form" class="auth-form">
                  <div class="pw-wrap" style="max-width:340px">
                    <input name="password" type="password" required autocomplete="current-password" placeholder="Confirm password to delete">
                    <button type="button" class="pw-toggle" aria-label="Show password" data-pw-toggle>Show</button>
                  </div>
                  <div>
                    <button type="submit" class="btn btn-danger" data-submit-label="Permanently delete account">Permanently delete account</button>
                  </div>
                </form>
              </details>
            </article>
          </div>
        </div>
      </section>`;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: 'Account & Settings — AnyToMarkdown',
        description: 'Manage your AnyToMarkdown profile, billing, auto-renewal, and API keys.',
        canonical: `${config.publicUrl}/settings`,
        bootData: makeBootData(null, false, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  });

  app.get('/api-docs', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const endpoint = `${config.publicUrl}/api/v1/convert`;
    const bodyHtml = `
      <section class="page-section">
        <div class="container narrow">
          <span class="pill pill-accent">Developer REST API v1</span>
          <h1>Convert files with one HTTP POST</h1>
          <p class="muted">Send a multipart upload to <code>POST /api/v1/convert</code> with <code>file</code> and <code>target</code>. Receive the converted binary directly in the response stream.</p>

          <div class="code-card">
            <div class="code-head">cURL — Convert DOCX to PDF</div>
<pre><code>curl -X POST "${esc(endpoint)}" \\
  -H "Authorization: Bearer fk_live_YOUR_KEY" \\
  -F "file=@contract.docx" \\
  -F "target=pdf" \\
  --output contract.pdf</code></pre>
          </div>

          <div class="code-card">
            <div class="code-head">Node.js (fetch + FormData)</div>
<pre><code>const form = new FormData();
form.append("file", new Blob([await fs.readFile("photo.heic")]), "photo.heic");
form.append("target", "jpg");

const res = await fetch("${esc(endpoint)}", {
  method: "POST",
  headers: { Authorization: "Bearer fk_live_YOUR_KEY" },
  body: form,
});
await fs.writeFile("photo.jpg", Buffer.from(await res.arrayBuffer()));</code></pre>
          </div>

          <div class="code-card">
            <div class="code-head">Python (requests)</div>
<pre><code>import requests
with open("clip.mp4", "rb") as f:
    r = requests.post(
        "${esc(endpoint)}",
        headers={"Authorization": "Bearer fk_live_YOUR_KEY"},
        files={"file": f},
        data={"target": "mp3"},
    )
open("clip.mp3", "wb").write(r.content)</code></pre>
          </div>
        </div>
      </section>
    `;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: 'REST API Docs — AnyToMarkdown',
        description: 'Convert DOCX to PDF, HEIC to JPG, and MP4 to MP3 via AnyToMarkdown REST API.',
        canonical: `${config.publicUrl}/api-docs`,
        bootData: makeBootData(null, false, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  });

  app.get('/reset-password', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const token = String(req.query?.token || '');
    const bodyHtml = `
      <section class="auth-page-wrap">
        <div class="auth-page-card">
          <div class="auth-brand">
            <div class="auth-logo" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14l-3.5-3.5M19 15H5l3.5 3.5"/></svg>
            </div>
            <h1>Set a new password</h1>
            <p class="muted">Choose a strong password for your AnyToMarkdown account.</p>
          </div>
          <div id="reset-msg" class="auth-alert hidden" aria-live="polite"></div>
          <form id="reset-page-form" class="auth-form">
            <input type="hidden" name="token" value="${esc(token)}">
            <div class="auth-field">
              <label class="auth-label" for="reset-password">New password</label>
              <div class="pw-wrap">
                <input id="reset-password" name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" data-pw-strength="reset">
                <button type="button" class="pw-toggle" aria-label="Show password" data-pw-toggle>Show</button>
              </div>
              <div class="pw-meter" id="pw-meter-reset" aria-live="polite">
                <div class="pw-bars"><span></span><span></span><span></span><span></span></div>
                <span class="pw-label">Minimum 8 characters</span>
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-lg btn-block" data-submit-label="Update password">Update password</button>
          </form>
          <div class="auth-switch" style="margin-top:1rem"><a href="/" class="auth-link">← Back to AnyToMarkdown</a></div>
        </div>
      </section>`;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: 'Reset Password — AnyToMarkdown',
        description: 'Reset your AnyToMarkdown account password.',
        canonical: `${config.publicUrl}/reset-password`,
        bootData: makeBootData(null, false, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  });

  function renderProsePage({ title, description, canonical, pillText, heading, updatedAt, contentHtml, authCtx }) {
    const bodyHtml = `
      <section class="page-section">
        <div class="container legal-wrap">
          <div class="legal-head">
            <span class="pill pill-accent">${esc(pillText)}</span>
            <h1>${esc(heading)}</h1>
            ${updatedAt ? `<div class="legal-meta muted">Last updated: ${esc(updatedAt)}</div>` : ''}
          </div>
          <article class="prose-card">
            ${contentHtml}
          </article>
        </div>
      </section>`;
    return renderLayout({
      title,
      description,
      canonical,
      bootData: makeBootData(null, false, authCtx),
      ...authCtx,
      bodyHtml,
    });
  }

  app.get('/about', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const contentHtml = `
      <p><strong>AnyToMarkdown</strong> is a fast, straightforward file conversion and PDF utility built to eliminate dark patterns: no countdown timers, no fake download buttons, no mandatory signups for local tools, and zero watermarks on your documents.</p>

      <h2>How AnyToMarkdown Works (Hybrid Architecture)</h2>
      <p>Different file formats have very different security and compute needs, so AnyToMarkdown splits processing cleanly between your own browser and network-isolated server workers:</p>
      <ul>
        <li><strong>On-Device Browser Mode (0 Upload):</strong> Image conversions (JPG, PNG, WEBP), JSON/CSV/YAML/Markdown conversions, and core PDF utilities (Merge, Split, Rotate, Organize, Watermark, Page Numbers, Crop, Sign, and Image-to-PDF) run 100% locally inside your browser using HTML5 Canvas, <code>pdf-lib</code>, <code>fflate</code>, <code>js-yaml</code>, and <code>marked</code>. Your files never leave your device.</li>
        <li><strong>Isolated Cloud Workers:</strong> Heavy conversions such as Word/Excel/PowerPoint (LibreOffice), layout-preserving PDF-to-Word/PowerPoint (PyMuPDF), PDF compression/encryption (Ghostscript &amp; qpdf), iPhone HEIC photos (Sharp/libvips), and audio/video extraction (FFmpeg) run in ephemeral, network-isolated server directories and are permanently deleted after <strong>15 minutes</strong>—or immediately when you click <em>Delete Now</em>.</li>
      </ul>

      <h2>Transparent Pricing &amp; Sustainability</h2>
      <ul>
        <li>Browser-local tools are unlimited and free forever.</li>
        <li>Every visitor gets ${config.freeDailyLimit} free cloud conversions per day (up to ${config.maxFileMbFree} MB per file) so you can inspect output quality before spending anything.</li>
        <li>Higher batch volumes, large uploads (250–500 MB), and REST API access are funded by optional PayPal passes and Pro subscriptions. To keep core tools free, we may also display clearly labeled advertising on free public pages in the future.</li>
        <li>We never read, sell, or train AI models on user-uploaded files.</li>
      </ul>

      <h2>Helpful Links</h2>
      <ul>
        <li><a href="/privacy">Privacy Policy</a> — exact file retention, cookies, and advertising disclosures</li>
        <li><a href="/terms">Terms of Service</a> — usage limits, billing, upgrade/downgrade rules</li>
        <li><a href="/refund-policy">Refund &amp; Cancellation Policy</a> — 7-day refund eligibility and auto-billing controls</li>
        <li><a href="/api-docs">Developer REST API Docs</a> &bull; <a href="/pricing">Pricing</a> &bull; <a href="/contact">Contact Support</a></li>
        <li><a href="https://github.com/Fahdroussafi/anytomarkdown" target="_blank" rel="noopener noreferrer">Source Code on GitHub</a></li>
      </ul>`;
    return reply.type('text/html; charset=utf-8').send(
      renderProsePage({
        title: 'About AnyToMarkdown — Hybrid Browser & Isolated Cloud File Converter',
        description: 'Learn how AnyToMarkdown processes images and PDFs locally in your browser and handles Office, PDF, and media in 15-minute auto-deleting sandboxes.',
        canonical: `${config.publicUrl}/about`,
        pillText: 'About AnyToMarkdown',
        heading: 'Built for clean, private file conversions.',
        updatedAt: 'December 1, 2026',
        contentHtml,
        authCtx,
      })
    );
  });

  app.get('/privacy', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const contentHtml = `
      <p>This Privacy Policy explains what information AnyToMarkdown collects when you use <code>${esc(config.publicUrl)}</code>, how files and accounts are handled, what cookies are used, and how to delete your data.</p>

      <h2>1. Files Processed Locally vs. Cloud Workers</h2>
      <ul>
        <li><strong>On-Device Browser Conversions:</strong> Tools marked <em>100% On-Device</em> process your files exclusively in your browser&rsquo;s memory. AnyToMarkdown servers never receive those files or their filenames.</li>
        <li><strong>Encrypted Cloud Conversions:</strong> Files uploaded for server-side conversion (e.g., DOCX, HEIC, PDF compression, FFmpeg) travel over HTTPS/TLS, are validated for safety, and are stored temporarily in isolated per-job directories solely to complete your conversion.</li>
        <li><strong>Automatic 15-Minute Deletion:</strong> Temporary input and output files are automatically purged within <strong>15 minutes</strong> of creation, or immediately when you click <em>Delete Now</em> in the results receipt.</li>
        <li><strong>No Inspection or AI Training:</strong> We do not inspect file contents, share uploaded files with third parties, or use your documents to train machine-learning models.</li>
      </ul>

      <h2>2. Account, Telemetry &amp; Billing Data</h2>
      <ul>
        <li><strong>Account Data:</strong> Creating an account stores your email address, display name, verification status, and an irreversible salted <code>scrypt</code> password hash.</li>
        <li><strong>Payments &amp; Orders:</strong> Purchases are processed directly by <strong>PayPal</strong>. AnyToMarkdown never sees or stores your credit card number or PayPal password; we store only the PayPal order or subscription ID, plan name, status, and expiration timestamp needed to grant access and render your Order History.</li>
        <li><strong>Aggregate Telemetry:</strong> AnyToMarkdown increments aggregate counters (total files converted and bytes saved) without storing file names, file contents, or user-identifiable payloads.</li>
        <li><strong>Support Messages:</strong> Submissions via <a href="/contact">Contact Us</a> store your name, email, topic, message, and a one-way SHA-256 hash of your IP address for spam/abuse prevention.</li>
      </ul>

      <h2>3. Cookies &amp; Browser Storage</h2>
      <div class="orders-table-wrap">
        <table class="orders-table cookie-table">
          <thead>
            <tr><th>Name</th><th>Purpose</th><th>Type / Lifetime</th></tr>
          </thead>
          <tbody>
            <tr><td class="mono">fk_device</td><td>Tracks daily free cloud conversion quota per browser</td><td>HttpOnly Cookie (1 year)</td></tr>
            <tr><td class="mono">fk_access / fk_refresh</td><td>Authenticates signed-in account sessions securely</td><td>HttpOnly Cookie (15m / 30d)</td></tr>
            <tr><td class="mono">fk_pass</td><td>Maintains active paid pass access</td><td>HttpOnly Cookie (pass duration)</td></tr>
            <tr><td class="mono">flipkit-theme</td><td>Remembers light/dark theme preference</td><td>LocalStorage</td></tr>
          </tbody>
        </table>
      </div>

      <h2>4. Advertising &amp; Third-Party Vendors (Google AdSense)</h2>
      <p>To support free tools, AnyToMarkdown may display advertisements served by Google AdSense or other advertising partners on public pages. Third-party vendors, including Google, use cookies or similar identifiers to serve ads based on a user&rsquo;s prior visits to this website or other websites.</p>
      <ul>
        <li>Google&rsquo;s use of advertising cookies enables it and its partners to serve ads based on your visit to AnyToMarkdown and/or other sites on the Internet.</li>
        <li>You can opt out of personalized advertising by visiting <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> or <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">aboutads.info</a>.</li>
      </ul>

      <h2>5. Security, Retention &amp; Your Rights</h2>
      <p>Signed-in users can export order records, update display names, change passwords, pause or cancel auto-billing, or permanently delete their account and associated API keys at any time from <a href="/settings">Account &amp; Settings</a>. You may also request access, correction, or deletion of any personal data via our <a href="/contact">Contact page</a>.</p>

      <h2>6. Children&rsquo;s Privacy &amp; Updates</h2>
      <p>AnyToMarkdown is not directed to children under 13 (or the minimum digital consent age in your jurisdiction), and we do not knowingly collect personal data from children. Material updates to this policy will be posted on this page with an updated date.</p>`;
    return reply.type('text/html; charset=utf-8').send(
      renderProsePage({
        title: 'Privacy Policy — AnyToMarkdown',
        description: 'AnyToMarkdown Privacy Policy: local zero-upload tools, 15-minute cloud file deletion, cookies, PayPal billing data, and Google AdSense disclosures.',
        canonical: `${config.publicUrl}/privacy`,
        pillText: 'Legal',
        heading: 'Privacy Policy',
        updatedAt: 'December 1, 2026',
        contentHtml,
        authCtx,
      })
    );
  });

  app.get('/terms', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const contentHtml = `
      <p>By accessing or using AnyToMarkdown (<code>${esc(config.publicUrl)}</code>), including its browser utilities, cloud conversion endpoints, and REST API, you agree to these Terms of Service.</p>

      <h2>1. Service Tiers &amp; Usage Limits</h2>
      <ul>
        <li><strong>Free Tier:</strong> Unlimited browser-local conversions plus ${config.freeDailyLimit} cloud conversions per day up to ${config.maxFileMbFree} MB per file.</li>
        <li><strong>24-Hour Pass (\$3 one-time):</strong> Unlimited web cloud conversions for 24 hours, up to 50 files per batch and 250 MB per file. Non-recurring.</li>
        <li><strong>Pro + REST API (\$7/month or \$48/year):</strong> Unlimited web cloud conversions up to ${config.maxFileMbPro} MB per file plus 2,500 REST API requests per calendar month.</li>
      </ul>

      <h2>2. Subscriptions, Auto-Billing, Upgrades &amp; Downgrades</h2>
      <ul>
        <li><strong>Email Verification &amp; Ownership:</strong> You must create and confirm a valid email address before purchasing passes or subscriptions so access syncs to your account.</li>
        <li><strong>Auto-Billing Controls:</strong> Pro Monthly and Pro Annual plans renew automatically via PayPal unless paused or cancelled. You can pause auto-billing (preserving your right to re-enable it later) or permanently cancel at any time in <a href="/settings">Account &amp; Settings</a>. In both cases, paid Pro access remains active through the end of your current paid billing period.</li>
        <li><strong>Upgrades:</strong> Upgrading from a 24-Hour Pass or Pro Monthly to Pro Annual takes effect immediately. Upgrading from Pro Monthly to Pro Annual automatically cancels the prior PayPal Monthly subscription to prevent double billing.</li>
        <li><strong>Downgrades:</strong> To prevent billing overlaps, you cannot switch to a lower-tier plan while a higher-tier pass or subscription is still active; lower tiers become available once your current period expires.</li>
      </ul>

      <h2>3. User Content &amp; Acceptable Use</h2>
      <p>You retain 100% ownership and intellectual property rights over every file you convert with AnyToMarkdown. You agree not to:</p>
      <ul>
        <li>Upload illegal material, malware, maliciously crafted payloads, or files intended to exploit conversion parsers (such as XXE, SSRF, or local file disclosure attempts).</li>
        <li>Circumvent daily quotas, rate limits, file-size limits, or account verification controls.</li>
        <li>Resell or redistribute bulk API access without authorization.</li>
      </ul>

      <h2>4. Disclaimer &amp; Limitation of Liability</h2>
      <p>AnyToMarkdown is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis. Always retain backup copies of important original documents. To the maximum extent permitted by law, AnyToMarkdown shall not be liable for indirect, incidental, or consequential damages, and total aggregate liability for any paid claim is limited to the fees you paid to AnyToMarkdown during the 3 months preceding the claim.</p>

      <h2>5. Contact &amp; Disputes</h2>
      <p>Questions about these Terms or billing? Reach us anytime via our <a href="/contact">Contact page</a>.</p>`;
    return reply.type('text/html; charset=utf-8').send(
      renderProsePage({
        title: 'Terms of Service — AnyToMarkdown',
        description: 'AnyToMarkdown Terms of Service covering free and paid plans, PayPal auto-billing, upgrade/downgrade rules, acceptable use, and liability.',
        canonical: `${config.publicUrl}/terms`,
        pillText: 'Legal',
        heading: 'Terms of Service',
        updatedAt: 'December 1, 2026',
        contentHtml,
        authCtx,
      })
    );
  });

  app.get('/refund-policy', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const contentHtml = `
      <p>We want every AnyToMarkdown purchase to be fair and predictable. Because AnyToMarkdown provides unlimited browser-local tools and ${config.freeDailyLimit} free cloud conversions daily, you can test conversion output quality before buying any pass or subscription.</p>

      <h2>1. 7-Day Refund Eligibility</h2>
      <p>You are eligible for a full refund within <strong>7 calendar days</strong> of a charge in any of the following cases:</p>
      <ul>
        <li>A supported cloud conversion consistently fails due to a technical issue on our side that we are unable to resolve.</li>
        <li>You experienced an accidental duplicate charge or technical activation error where paid access was not granted.</li>
        <li>An automatic renewal occurred that you intended to stop and you have not used the renewed period&rsquo;s quota.</li>
      </ul>

      <h2>2. Pausing Auto-Billing vs. Cancelling</h2>
      <p>Both controls are self-service inside <a href="/settings">Account &amp; Settings &rarr; Subscription &amp; Auto-Billing</a>:</p>
      <ul>
        <li><strong>Disable Auto-Billing (Pause):</strong> Suspends future PayPal charges while allowing you to re-enable renewal later. You keep full Pro access until the end of the current paid cycle.</li>
        <li><strong>Cancel Subscription:</strong> Permanently ends recurring billing via PayPal. You still keep full Pro access until your already-paid expiration date.</li>
      </ul>

      <h2>3. Effect of Refunds &amp; Chargebacks</h2>
      <p>Once a refund or PayPal payment reversal/chargeback is completed, the associated pass and any linked REST API keys are deactivated immediately.</p>

      <h2>4. How to Request a Refund</h2>
      <p>Submit a message on the <a href="/contact">Contact page</a>, choose topic <strong>Billing &amp; Refunds</strong>, and include your AnyToMarkdown account email plus the PayPal Order or Subscription ID shown in your <a href="/settings">Order History</a>. We review and respond within 1&ndash;2 business days.</p>`;
    return reply.type('text/html; charset=utf-8').send(
      renderProsePage({
        title: 'Refund & Cancellation Policy — AnyToMarkdown',
        description: 'AnyToMarkdown transparent 7-day refund policy, self-service auto-billing pause/cancel rules, and support steps.',
        canonical: `${config.publicUrl}/refund-policy`,
        pillText: 'Billing Policy',
        heading: 'Refund & Cancellation Policy',
        updatedAt: 'December 1, 2026',
        contentHtml,
        authCtx,
      })
    );
  });

  app.get('/contact', async (req, reply) => {
    const authCtx = await getAuthContext(req, reply);
    const prefillName = authCtx.user?.name || '';
    const prefillEmail = authCtx.user?.email || '';
    const bodyHtml = `
      <section class="page-section">
        <div class="container legal-wrap">
          <div class="legal-head">
            <span class="pill pill-accent">Support &amp; Inquiries</span>
            <h1>Contact AnyToMarkdown</h1>
            <p class="muted">Have a billing question, bug report, refund request, or privacy inquiry? Send a message below.</p>
          </div>
          <div class="contact-grid">
            <div class="settings-card">
              <div id="contact-msg" class="auth-alert hidden" aria-live="polite"></div>
              <form id="contact-form" class="auth-form">
                <input type="text" name="website" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
                <label class="auth-field">
                  <span class="auth-label">Your name</span>
                  <input name="name" type="text" required minlength="2" maxlength="120" value="${esc(prefillName)}" placeholder="Ada Lovelace">
                </label>
                <label class="auth-field">
                  <span class="auth-label">Email address</span>
                  <input name="email" type="email" required maxlength="180" value="${esc(prefillEmail)}" placeholder="you@example.com">
                </label>
                <label class="auth-field">
                  <span class="auth-label">Topic</span>
                  <select name="topic" class="field-input">
                    <option value="General Support">General Support</option>
                    <option value="Billing &amp; Refunds">Billing &amp; Refunds</option>
                    <option value="Bug Report">Bug Report / Conversion Issue</option>
                    <option value="Privacy &amp; Data Request">Privacy / Data Request</option>
                    <option value="API &amp; Partnerships">API &amp; Partnerships</option>
                  </select>
                </label>
                <label class="auth-field">
                  <span class="auth-label">Message</span>
                  <textarea name="message" required minlength="10" maxlength="3000" rows="5" placeholder="Describe how we can help (include file formats or PayPal Order/Sub ID if applicable)..."></textarea>
                </label>
                <button type="submit" class="btn btn-primary btn-lg" data-submit-label="Send message">Send message</button>
              </form>
            </div>
            <aside class="contact-side">
              <div class="settings-card">
                <h2 style="margin-top:0;font-size:1.05rem">Response Time</h2>
                <p class="muted" style="margin:0;font-size:.88rem">We respond to all genuine support, billing, and privacy requests within <strong>1&ndash;2 business days</strong>.</p>
              </div>
              <div class="settings-card">
                <h2 style="margin-top:0;font-size:1.05rem">Self-Service Billing</h2>
                <p class="muted" style="margin:0 0 .65rem;font-size:.88rem">Need to pause auto-billing, cancel a subscription, rotate your API key, or copy an Order ID?</p>
                <a href="/settings" class="btn btn-secondary btn-sm">Open Account &amp; Settings</a>
              </div>
              ${
                config.supportEmail
                  ? `<div class="settings-card">
                      <h2 style="margin-top:0;font-size:1.05rem">Direct Email</h2>
                      <p class="muted" style="margin:0;font-size:.88rem"><a href="mailto:${esc(config.supportEmail)}" class="auth-link">${esc(config.supportEmail)}</a></p>
                    </div>`
                  : ''
              }
            </aside>
          </div>
        </div>
      </section>`;

    return reply.type('text/html; charset=utf-8').send(
      renderLayout({
        title: 'Contact Us — AnyToMarkdown',
        description: 'Contact AnyToMarkdown support for billing, refunds, conversion bug reports, API inquiries, or privacy requests.',
        canonical: `${config.publicUrl}/contact`,
        bootData: makeBootData(null, false, authCtx),
        ...authCtx,
        bodyHtml,
      })
    );
  });

  app.post(
    '/api/contact',
    { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } },
    async (req, reply) => {
      if (String(req.body?.website || '').trim()) {
        return reply.send({ ok: true, message: 'Message sent! We typically reply within 1–2 business days.' });
      }
      const name = String(req.body?.name || '').trim().slice(0, 120);
      const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 180);
      const allowedTopics = new Set([
        'General Support',
        'Billing & Refunds',
        'Bug Report',
        'Privacy & Data Request',
        'API & Partnerships',
      ]);
      const rawTopic = String(req.body?.topic || '').trim();
      const topic = allowedTopics.has(rawTopic) ? rawTopic : 'General Support';
      const message = String(req.body?.message || '').trim().slice(0, 3000);

      if (name.length < 2) {
        return reply.code(400).send({ error: 'Please enter your name (at least 2 characters).' });
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply.code(400).send({ error: 'Please enter a valid email address.' });
      }
      if (message.length < 10) {
        return reply.code(400).send({ error: 'Please write a brief message (at least 10 characters).' });
      }

      store.addContactMessage({ name, email, topic, message, ipHash: req.ip || '' });
      let emailSent = false;
      if (mailer?.sendContactMessage) {
        const res = await mailer
          .sendContactMessage({ fromName: name, fromEmail: email, topic, message })
          .catch(() => ({ sent: false }));
        emailSent = Boolean(res?.sent);
      }

      return reply.send({
        ok: true,
        emailSent,
        message: 'Message received! We typically reply within 1–2 business days.',
      });
    }
  );

  app.get('/ads.txt', (_req, reply) => {
    const pub = String(config.adsenseClient || '').trim().replace(/^ca-/, '');
    if (!/^pub-\d{8,}$/.test(pub)) {
      return reply.code(404).type('text/plain; charset=utf-8').send('Not configured\n');
    }
    return reply.type('text/plain; charset=utf-8').send(`google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
  });

  app.get('/robots.txt', (_req, reply) => {
    return reply
      .type('text/plain; charset=utf-8')
      .send(`User-agent: *\nAllow: /\nSitemap: ${config.publicUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (_req, reply) => {
    const urls = [
      `${config.publicUrl}/`,
      `${config.publicUrl}/pricing`,
      `${config.publicUrl}/api-docs`,
      `${config.publicUrl}/about`,
      `${config.publicUrl}/contact`,
      `${config.publicUrl}/privacy`,
      `${config.publicUrl}/terms`,
      `${config.publicUrl}/refund-policy`,
      ...SEO_PAIRS.map((p) =>
        p.mode !== 'convert' ? `${config.publicUrl}/${p.slug}` : `${config.publicUrl}/convert/${p.slug}`
      ),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}
</urlset>`;
    return reply.type('application/xml; charset=utf-8').send(xml);
  });
}
