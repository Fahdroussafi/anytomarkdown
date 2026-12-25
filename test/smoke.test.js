import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { buildServer } from '../src/server.js';
import { validateInputFile } from '../src/workers/validate.js';
import { setPassCookie } from '../src/device.js';

describe('AnyToMarkdown end-to-end smoke suite', () => {
  let ctx;
  let baseUrl;
  let tmpDir;
  let samplePng;

  const sentEmails = [];

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'flipkit-test-'));
    samplePng = await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 99, g: 102, b: 241, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const mockMailer = {
      isConfigured: true,
      async sendVerificationEmail(payload) {
        sentEmails.push({ kind: 'verify', ...payload });
        return { sent: true };
      },
      async sendPasswordResetEmail(payload) {
        sentEmails.push({ kind: 'reset', ...payload });
        return { sent: true };
      },
      async sendContactMessage(payload) {
        sentEmails.push({ kind: 'contact', ...payload });
        return { sent: true };
      },
    };

    ctx = buildServer({
      port: 0,
      host: '127.0.0.1',
      publicUrl: 'https://anytomarkdown.com',
      freeDailyLimit: 3,
      dbPath: path.join(tmpDir, 'test-db.json'),
      adminToken: 'test-admin-secret',
      mailer: mockMailer,
      logger: false,
    });
    baseUrl = await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  });

  after(async () => {
    await ctx.app.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('serves SSR pages, SEO routes, sitemap, and vendor bundles', async () => {
    const routes = [
      '/',
      '/convert/doc-to-pdf',
      '/convert/txt-to-pdf',
      '/convert/pdf-to-docx',
      '/convert/pdf-to-pptx',
      '/convert/pdf-to-md',
      '/merge-pdf',
      '/split-pdf',
      '/rotate-pdf',
      '/compress-pdf',
      '/protect-pdf',
      '/unlock-pdf',
      '/watermark-pdf',
      '/page-numbers',
      '/sign-pdf',
      '/crop-pdf',
      '/organize-pdf',
      '/pricing',
      '/api-docs',
    ];
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      const html = await res.text();
      assert.ok(html.includes('AnyToMarkdown'), `Missing brand on ${route}`);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      if (route === '/') {
        assert.equal(res.headers.get('x-ratelimit-limit'), '120');
      }
    }

    for (const pdfRoute of ['/convert/pdf-to-jpg', '/compress-pdf', '/sign-pdf', '/protect-pdf']) {
      const pdfPage = await (await fetch(`${baseUrl}${pdfRoute}`)).text();
      assert.ok(pdfPage.includes('accept=".pdf,application/pdf"'), `${pdfRoute} should restrict file input to PDF`);
    }
    const jpgPage = await (await fetch(`${baseUrl}/convert/jpg-to-png`)).text();
    assert.ok(jpgPage.includes('accept=".jpg"'), 'JPG page should restrict file input to .jpg');

    const mdGuide = await (await fetch(`${baseUrl}/convert/pdf-to-md`)).text();
    assert.ok(mdGuide.includes('Portable Document Format (PDF)'));
    assert.ok(mdGuide.includes('Markdown (MD)'));
    assert.ok(mdGuide.includes('PDF vs MD — Format Guide'));

    const heicGuide = await (await fetch(`${baseUrl}/convert/heic-to-jpg`)).text();
    assert.ok(heicGuide.includes('High Efficiency Image Container (HEIC)'));

    const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    assert.ok(xml.includes('/convert/doc-to-pdf'));
    assert.ok(xml.includes('/compress-pdf'));
    assert.ok(xml.includes('/sign-pdf'));

    for (const vendor of ['/vendor/fflate.js', '/vendor/pdf-lib.js', '/vendor/js-yaml.js', '/vendor/marked.js', '/favicon.ico', '/favicon.svg', '/favicon-48x48.png', '/favicon-96x96.png', '/apple-touch-icon.png']) {
      const res = await fetch(`${baseUrl}${vendor}`);
      assert.equal(res.status, 200, `Vendor missing: ${vendor}`);
    }
  });

  it('converts PNG -> JPG, downloads, and deletes immediately', async () => {
    const fd = new FormData();
    fd.append('file', new Blob([samplePng], { type: 'image/png' }), 'avatar.png');
    fd.append('target', 'jpg');

    const res = await fetch(`${baseUrl}/api/convert`, { method: 'POST', body: fd });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.filename, 'avatar.jpg');

    const dl = await fetch(`${baseUrl}${data.downloadUrl}`);
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    const outBuf = Buffer.from(await dl.arrayBuffer());
    assert.equal(outBuf[0], 0xff);
    assert.equal(outBuf[1], 0xd8); // JPEG SOI magic bytes

    const del = await fetch(`${baseUrl}${data.deleteUrl}`, { method: 'DELETE' });
    assert.equal(del.status, 200);
    const afterDel = await fetch(`${baseUrl}${data.downloadUrl}`);
    assert.equal(afterDel.status, 404);
  });

  it('converts PNG -> ICO and JSON -> CSV, then enforces free daily quota', async () => {
    // 2nd conversion (ICO)
    const fd1 = new FormData();
    fd1.append('file', new Blob([samplePng], { type: 'image/png' }), 'icon.png');
    fd1.append('target', 'ico');
    const r1 = await fetch(`${baseUrl}/api/convert`, { method: 'POST', body: fd1 });
    assert.equal(r1.status, 200);
    const j1 = await r1.json();
    const icoBuf = Buffer.from(await (await fetch(`${baseUrl}${j1.downloadUrl}`)).arrayBuffer());
    assert.equal(icoBuf.readUInt16LE(2), 1); // ICO type = 1

    // 3rd conversion (JSON -> CSV)
    const fd2 = new FormData();
    fd2.append('file', new Blob([JSON.stringify([{ name: 'AnyToMarkdown', fast: true }])], { type: 'application/json' }), 'data.json');
    fd2.append('target', 'csv');
    const r2 = await fetch(`${baseUrl}/api/convert`, { method: 'POST', body: fd2 });
    assert.equal(r2.status, 200);
    const j2 = await r2.json();
    const csvText = await (await fetch(`${baseUrl}${j2.downloadUrl}`)).text();
    assert.ok(csvText.includes('name,fast'));
    assert.ok(csvText.includes('AnyToMarkdown,true'));

    // 4th conversion hits freeDailyLimit=3
    const fd3 = new FormData();
    fd3.append('file', new Blob([samplePng], { type: 'image/png' }), 'over.png');
    fd3.append('target', 'webp');
    const r3 = await fetch(`${baseUrl}/api/convert`, { method: 'POST', body: fd3 });
    assert.equal(r3.status, 429);
  });

  it('rejects unsupported formats and supports authenticated REST API v1', async () => {
    // Unauthenticated API v1 -> 401
    const unauthFd = new FormData();
    unauthFd.append('file', new Blob([samplePng]), 'x.png');
    unauthFd.append('target', 'webp');
    const unauth = await fetch(`${baseUrl}/api/v1/convert`, { method: 'POST', body: unauthFd });
    assert.equal(unauth.status, 401);

    // Mint API key
    const keyRes = await fetch(`${baseUrl}/api/admin/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': 'test-admin-secret' },
      body: JSON.stringify({ label: 'ci-test', monthlyLimit: 500 }),
    });
    assert.equal(keyRes.status, 200);
    const { apiKey } = await keyRes.json();
    assert.ok(apiKey.startsWith('fk_live_'));

    // Valid API v1 conversion (PNG -> PDF with A4 + margin)
    const apiFd = new FormData();
    apiFd.append('file', new Blob([samplePng]), 'slide.png');
    apiFd.append('target', 'pdf');
    apiFd.append('pageSize', 'a4');
    apiFd.append('margin', '24');
    const okRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: apiFd,
    });
    assert.equal(okRes.status, 200);
    const pdfBuf = Buffer.from(await okRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 4).toString(), '%PDF');
    const loadedPdf = await PDFDocument.load(pdfBuf);
    const { width: pw, height: ph } = loadedPdf.getPage(0).getSize();
    assert.ok(Math.abs(pw - 595.28) < 1 && Math.abs(ph - 841.89) < 1, `Expected A4 page size, got ${pw}x${ph}`);

    // Protect PDF without password -> 400
    const noPwFd = new FormData();
    noPwFd.append('file', new Blob([pdfBuf]), 'doc.pdf');
    noPwFd.append('target', 'protect');
    const noPwRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: noPwFd,
    });
    assert.equal(noPwRes.status, 400);

    // Unsupported extension -> 400
    const badFd = new FormData();
    badFd.append('file', new Blob(['hi']), 'bad.exe');
    badFd.append('target', 'pdf');
    const badRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: badFd,
    });
    assert.equal(badRes.status, 400);
  });

  it('blocks SSRF/XXE/playlist/spoofed-magic attacks and X-Forwarded-For quota bypass', async () => {
    // 1. Mint key to test input validators directly without quota interference
    const keyRes = await fetch(`${baseUrl}/api/admin/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': 'test-admin-secret' },
      body: JSON.stringify({ label: 'sec-test', monthlyLimit: 500 }),
    });
    const { apiKey } = await keyRes.json();

    const maliciousCases = [
      ['playlist.mp4', 'mp3', '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\nhttp://127.0.0.1:8080/secret'],
      ['fake.pdf', 'jpg', 'not really a pdf file'],
      ['xxe.svg', 'png', '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>'],
      ['ssrf.svg', 'png', '<svg xmlns="http://www.w3.org/2000/svg"><image href="http://127.0.0.1:8080/api"/></svg>'],
      ['ssrf.html', 'pdf', '<html><body><iframe src="file:///etc/passwd"></iframe></body></html>'],
      ['ssrf2.html', 'pdf', '<html><body><img src="http://169.254.169.254/opc/v2/instance/"></body></html>'],
    ];

    for (const [name, target, body] of maliciousCases) {
      const fd = new FormData();
      fd.append('file', new Blob([body]), name);
      fd.append('target', target);
      const res = await fetch(`${baseUrl}/api/v1/convert`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: fd,
      });
      assert.equal(res.status, 400, `Expected 400 blocking malicious payload ${name} -> ${target}`);
    }

    // 2. Spoofed leftmost X-Forwarded-For must NOT bypass quota (Caddy appends real IP rightmost)
    for (let i = 0; i < 3; i += 1) {
      const fd = new FormData();
      fd.append('file', new Blob([samplePng], { type: 'image/png' }), `q${i}.png`);
      fd.append('target', 'webp');
      const r = await fetch(`${baseUrl}/api/convert`, {
        method: 'POST',
        headers: { 'X-Forwarded-For': `10.0.0.${i + 1}, 203.0.113.55` },
        body: fd,
      });
      assert.equal(r.status, 200);
    }
    const overFd = new FormData();
    overFd.append('file', new Blob([samplePng], { type: 'image/png' }), 'q-over.png');
    overFd.append('target', 'webp');
    const overRes = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': '99.99.99.99, 203.0.113.55' },
      body: overFd,
    });
    assert.equal(overRes.status, 429, 'Spoofed leftmost X-Forwarded-For must still hit 429');
  });

  it('records waitlist PayPal interest and enforces rate limit cleanly', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await fetch(`${baseUrl}/api/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.7' },
        body: JSON.stringify({ plan: '24h-pass', email: `maker${i}@example.com` }),
      });
      assert.equal(res.status, 200);
    }
    const spamRes = await fetch(`${baseUrl}/api/waitlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.7' },
      body: JSON.stringify({ plan: '24h-pass', email: 'spam@example.com' }),
    });
    assert.equal(spamRes.status, 429);
  });

  it('fixes transparent PNG->JPG white background, BOM/semicolon CSV, styled MD->HTML, clean HTML->TXT, and validator edge cases', async () => {
    const keyRes = await fetch(`${baseUrl}/api/admin/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': 'test-admin-secret' },
      body: JSON.stringify({ label: 'quality-test', monthlyLimit: 500 }),
    });
    const { apiKey } = await keyRes.json();

    // 1. Transparent PNG -> JPG must composite onto white (#ffffff), NOT black (#000000)
    const transPng = await sharp({
      create: { width: 16, height: 16, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const jpgFd = new FormData();
    jpgFd.append('file', new Blob([transPng], { type: 'image/png' }), 'transparent.png');
    jpgFd.append('target', 'jpg');
    const jpgRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: jpgFd,
    });
    assert.equal(jpgRes.status, 200);
    const jpgBuf = Buffer.from(await jpgRes.arrayBuffer());
    const { data: rawPx } = await sharp(jpgBuf).raw().toBuffer({ resolveWithObject: true });
    assert.ok(rawPx[0] >= 250 && rawPx[1] >= 250 && rawPx[2] >= 250, `Expected white background, got rgb(${rawPx[0]},${rawPx[1]},${rawPx[2]})`);

    // 2. UTF-8 BOM + semicolon European CSV -> JSON & YAML
    const semiCsv = '\uFEFFNom;Montant;Note\nÉlodie;"150,50 €";"Résiliation"';
    const csvFd = new FormData();
    csvFd.append('file', new Blob([semiCsv], { type: 'text/csv' }), 'fr.csv');
    csvFd.append('target', 'json');
    const csvRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: csvFd,
    });
    assert.equal(csvRes.status, 200);
    const parsedRows = JSON.parse(await csvRes.text());
    assert.equal(parsedRows[0].Nom, 'Élodie');
    assert.equal(parsedRows[0].Montant, '150,50 €');
    assert.equal(parsedRows[0].Note, 'Résiliation');

    // 3. MD -> HTML includes clean <head> + <style> typography wrapper
    const mdFd = new FormData();
    mdFd.append('file', new Blob(['# Résiliation\n\nMontant: `150 €`'], { type: 'text/markdown' }), 'doc.md');
    mdFd.append('target', 'html');
    const mdRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: mdFd,
    });
    assert.equal(mdRes.status, 200);
    const mdHtml = await mdRes.text();
    assert.ok(mdHtml.includes('<head>') && mdHtml.includes('<style>'));
    assert.ok(mdHtml.includes('<h1>Résiliation</h1>'));

    // 4. HTML -> TXT strips <style>/<script>, preserves block newlines, decodes entities
    const htmlIn = '<!doctype html><html><head><style>body{color:red}</style><script>alert(1)</script></head><body><h1>Bonjour &amp; Bienvenue</h1><p>Première ligne</p><p>Deuxième&nbsp;ligne</p></body></html>';
    const txtFd = new FormData();
    txtFd.append('file', new Blob([htmlIn], { type: 'text/html' }), 'page.html');
    txtFd.append('target', 'txt');
    const txtRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: txtFd,
    });
    assert.equal(txtRes.status, 200);
    const cleanTxt = await txtRes.text();
    assert.ok(!cleanTxt.includes('color:red') && !cleanTxt.includes('alert(1)'));
    assert.equal(cleanTxt, 'Bonjour & Bienvenue\nPremière ligne\nDeuxième ligne');

    // 5. Validator allows UTF-16LE .txt and safe <a href="https://..."> while still blocking external <img>/<script>
    const utf16Path = path.join(tmpDir, 'u16.txt');
    await fs.writeFile(utf16Path, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Bonjour Élodie', 'utf16le')]));
    await validateInputFile(utf16Path, 'txt', 'pdf');

    const safeLinkHtml = path.join(tmpDir, 'link.html');
    await fs.writeFile(safeLinkHtml, '<html><body><a href="https://example.com">Link</a></body></html>');
    await validateInputFile(safeLinkHtml, 'html', 'pdf');

    const badImgHtml = path.join(tmpDir, 'bad.html');
    await fs.writeFile(badImgHtml, '<html><body><img src="https://example.com/a.png"></body></html>');
    await assert.rejects(() => validateInputFile(badImgHtml, 'html', 'pdf'), /blocks external/);
  });

  it('tracks cloud quota per signed fk_device cookie independently of shared IP', async () => {
    // Device A and Device B share exact same IP behind proxy
    const sharedIp = '198.51.100.88';
    const qA = await fetch(`${baseUrl}/api/quota`, { headers: { 'X-Forwarded-For': sharedIp } });
    assert.equal(qA.status, 200);
    const cookieA = qA.headers.get('set-cookie')?.split(';')[0] || '';
    assert.ok(cookieA.startsWith('fk_device='), `Expected fk_device cookie, got ${cookieA}`);

    const qB = await fetch(`${baseUrl}/api/quota`, { headers: { 'X-Forwarded-For': sharedIp } });
    const cookieB = qB.headers.get('set-cookie')?.split(';')[0] || '';
    assert.ok(cookieB.startsWith('fk_device=') && cookieB !== cookieA);

    // Exhaust Device A (freeDailyLimit = 3)
    for (let i = 0; i < 3; i += 1) {
      const fd = new FormData();
      fd.append('file', new Blob([samplePng], { type: 'image/png' }), `a${i}.png`);
      fd.append('target', 'webp');
      const r = await fetch(`${baseUrl}/api/convert`, {
        method: 'POST',
        headers: { 'X-Forwarded-For': sharedIp, Cookie: cookieA },
        body: fd,
      });
      assert.equal(r.status, 200);
    }
    const overA = new FormData();
    overA.append('file', new Blob([samplePng], { type: 'image/png' }), 'a_over.png');
    overA.append('target', 'webp');
    const rOverA = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': sharedIp, Cookie: cookieA },
      body: overA,
    });
    assert.equal(rOverA.status, 429);

    // Device B on the SAME IP still has full 3/3 quota!
    const qBCheck = await (await fetch(`${baseUrl}/api/quota`, {
      headers: { 'X-Forwarded-For': sharedIp, Cookie: cookieB },
    })).json();
    assert.equal(qBCheck.remaining, 3);

    const fdB = new FormData();
    fdB.append('file', new Blob([samplePng], { type: 'image/png' }), 'b0.png');
    fdB.append('target', 'webp');
    const rB = await fetch(`${baseUrl}/api/convert`, {
      method: 'POST',
      headers: { 'X-Forwarded-For': sharedIp, Cookie: cookieB },
      body: fdB,
    });
    assert.equal(rB.status, 200);
  });

  it('enforces paid pass gating, unlimited quota, and subscription revocation', async () => {
    const key = ctx.store.createApiKey({ label: 'sub-test', plan: 'pro-monthly', monthlyLimit: 500 });
    const pass = ctx.store.activatePass({
      plan: 'pro-monthly',
      paypalSubId: 'I-TESTSUB123',
      durationMs: 24 * 3600 * 1000,
      maxFileMb: 500,
      apiKeyHash: key.keyHash,
    });

    // Sign fk_pass cookie cleanly via helper
    let passCookie = '';
    setPassCookie(
      { setCookie: (name, val) => { passCookie = `${name}=${val}`; } },
      pass.id,
      { store: ctx.store, config: ctx.config }
    );

    const qPass = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: passCookie } })).json();
    assert.equal(qPass.unlimited, true);
    assert.equal(qPass.plan, 'pro-monthly');
    assert.equal(qPass.maxFileMb, 500);

    // Exhausted IP can still convert unlimited times with active fk_pass cookie
    for (let i = 0; i < 4; i += 1) {
      const fd = new FormData();
      fd.append('file', new Blob([samplePng], { type: 'image/png' }), `p${i}.png`);
      fd.append('target', 'webp');
      const r = await fetch(`${baseUrl}/api/convert`, {
        method: 'POST',
        headers: { 'X-Forwarded-For': '198.51.100.88', Cookie: passCookie },
        body: fd,
      });
      assert.equal(r.status, 200);
    }

    // Revoking subscription revokes BOTH pass and linked API key
    ctx.store.revokePassBySubId('I-TESTSUB123');
    const qRevoked = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: passCookie } })).json();
    assert.equal(qRevoked.unlimited, false);
    assert.equal(qRevoked.plan, 'free');

    const apiFd = new FormData();
    apiFd.append('file', new Blob([samplePng], { type: 'image/png' }), 'rev.png');
    apiFd.append('target', 'webp');
    const apiRes = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key.apiKey}` },
      body: apiFd,
    });
    assert.equal(apiRes.status, 401);
  });

  it('supports JWT + rotating refresh auth, email verification, PayPal checkout gating, and password reset', async () => {
    const extractCookies = (res) => {
      const bag = {};
      for (const line of res.headers.getSetCookie?.() || []) {
        const kv = line.split(';')[0];
        const eq = kv.indexOf('=');
        if (eq > 0) bag[kv.slice(0, eq)] = kv.slice(eq + 1);
      }
      return bag;
    };
    const toCookieHdr = (bag) => Object.entries(bag).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('; ');

    // 1. Unauthenticated checkout must be blocked (401)
    const noAuthBuy = await fetch(`${baseUrl}/api/paypal/create-order`, { method: 'POST' });
    assert.equal(noAuthBuy.status, 401);

    // 2. Register user -> issues fk_access JWT + fk_refresh + sends confirmation link
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@flipkit.test', name: 'Ada Lovelace', password: 'StrongPassword123!' }),
    });
    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.equal(regData.emailSent, true);
    assert.equal(regData.user.emailVerified, false);

    let cookies = extractCookies(regRes);
    assert.ok(cookies.fk_access && cookies.fk_refresh);

    // 3. Unverified user cannot start PayPal checkout (403)
    const unverifiedBuy = await fetch(`${baseUrl}/api/paypal/create-order`, {
      method: 'POST',
      headers: { Cookie: toCookieHdr(cookies) },
    });
    assert.equal(unverifiedBuy.status, 403);

    // 4. Click email verification link -> emailVerified: true
    const verifyMail = sentEmails.find((m) => m.kind === 'verify' && m.to === 'ada@flipkit.test');
    assert.ok(verifyMail?.verifyUrl);
    const vToken = new URL(verifyMail.verifyUrl).searchParams.get('token');
    const vRes = await fetch(`${baseUrl}/auth/verify-email?token=${encodeURIComponent(vToken)}`, {
      headers: { Cookie: toCookieHdr(cookies) },
      redirect: 'manual',
    });
    assert.equal(vRes.status, 302);
    assert.equal(vRes.headers.get('location'), '/?auth=verified');
    Object.assign(cookies, extractCookies(vRes));

    const meVerified = await (await fetch(`${baseUrl}/api/me`, { headers: { Cookie: toCookieHdr(cookies) } })).json();
    assert.equal(meVerified.user.emailVerified, true);

    // 5. Wrong password rejected with 401; correct login sets fresh tokens
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@flipkit.test', password: 'WrongPassword99' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@flipkit.test', password: 'StrongPassword123!' }),
    });
    assert.equal(goodLogin.status, 200);
    cookies = extractCookies(goodLogin);
    const originalRefresh = cookies.fk_refresh;

    // 6. Refresh token rotation: drop fk_access, send only fk_refresh -> returns 200 + rotated refresh token
    const rotCall = await fetch(`${baseUrl}/api/me`, {
      headers: { Cookie: `fk_refresh=${originalRefresh}` },
    });
    assert.equal(rotCall.status, 200);
    const rotCookies = extractCookies(rotCall);
    assert.ok(rotCookies.fk_access && rotCookies.fk_refresh && rotCookies.fk_refresh !== originalRefresh);

    // Replaying old rotated fk_refresh triggers reuse detection and revokes the entire session family!
    const replayCall = await fetch(`${baseUrl}/api/me`, {
      headers: { Cookie: `fk_refresh=${originalRefresh}` },
    });
    assert.equal((await replayCall.json()).user, null);
    const afterReuse = await fetch(`${baseUrl}/api/me`, {
      headers: { Cookie: `fk_refresh=${rotCookies.fk_refresh}` },
    });
    assert.equal((await afterReuse.json()).user, null);

    // 7. Re-login, link Pro pass, verify multi-device unlimited quota & API key rotation
    const reLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@flipkit.test', password: 'StrongPassword123!' }),
    });
    cookies = extractCookies(reLogin);
    const ada = ctx.store.findUserByEmailWithHash('ada@flipkit.test');
    const origKey = ctx.store.createApiKey({ label: 'ada', plan: 'pro-annual', monthlyLimit: 2500, userId: ada.id });
    ctx.store.activatePass({
      userId: ada.id,
      plan: 'pro-annual',
      paypalSubId: 'I-ADA-SUB',
      durationMs: 365 * 86400 * 1000,
      maxFileMb: 500,
      apiKeyHash: origKey.keyHash,
    });

    const qSync = await (await fetch(`${baseUrl}/api/quota`, {
      headers: { 'X-Forwarded-For': '203.0.113.120', Cookie: toCookieHdr(cookies) },
    })).json();
    assert.equal(qSync.unlimited, true);
    assert.equal(qSync.maxFileMb, 500);

    const rotKeyRes = await fetch(`${baseUrl}/api/account/rotate-key`, {
      method: 'POST',
      headers: { Cookie: toCookieHdr(cookies) },
    });
    assert.equal(rotKeyRes.status, 200);
    const { apiKey: newKey } = await rotKeyRes.json();
    assert.ok(newKey.startsWith('fk_live_') && newKey !== origKey.apiKey);

    // 8. Forgot password -> anti-enumeration 200 for unknown email, reset bumps tokenVersion & invalidates old JWT!
    const unkForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@flipkit.test' }),
    });
    assert.equal(unkForgot.status, 200);

    const realForgot = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@flipkit.test' }),
    });
    assert.equal(realForgot.status, 200);
    const resetMail = sentEmails.find((m) => m.kind === 'reset' && m.to === 'ada@flipkit.test');
    assert.ok(resetMail?.resetUrl);
    const rToken = new URL(resetMail.resetUrl).searchParams.get('token');

    const resetPage = await fetch(`${baseUrl}/reset-password?token=${encodeURIComponent(rToken)}`);
    assert.equal(resetPage.status, 200);

    const doReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: rToken, password: 'NewerPassword456!' }),
    });
    assert.equal(doReset.status, 200);

    // Old JWT is immediately dead after password reset (tokenVersion incremented!)
    const staleJwtCheck = await (await fetch(`${baseUrl}/api/me`, {
      headers: { Cookie: `fk_access=${cookies.fk_access}` },
    })).json();
    assert.equal(staleJwtCheck.user, null);

    // Login with new password succeeds, and logout clears cookies
    const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@flipkit.test', password: 'NewerPassword456!' }),
    });
    assert.equal(newLogin.status, 200);
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: toCookieHdr(extractCookies(newLogin)) },
    });
    assert.equal(logoutRes.status, 200);
    assert.ok((logoutRes.headers.getSetCookie?.() || []).some((c) => c.startsWith('fk_access=;')));
  });
});

describe('AnyToMarkdown billing lifecycle, downgrade locks, auto-billing toggle & settings', () => {
  let ctx;
  let baseUrl;
  let tmpDir;
  let samplePng;

  const sentEmails = [];
  const ppCalls = { suspend: [], activate: [], cancel: [], createOrder: 0 };

  const extractCookies = (res) => {
    const bag = {};
    for (const line of res.headers.getSetCookie?.() || []) {
      const kv = line.split(';')[0];
      const eq = kv.indexOf('=');
      if (eq > 0) bag[kv.slice(0, eq)] = kv.slice(eq + 1);
    }
    return bag;
  };
  const toCookieHdr = (bag) => Object.entries(bag).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('; ');

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'flipkit-bill-'));
    samplePng = await sharp({
      create: { width: 24, height: 24, channels: 4, background: { r: 16, g: 185, b: 129, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const futureIso = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
    const mockPaypal = {
      async createOrder24hPass() {
        ppCalls.createOrder += 1;
        return { id: `ORD-${ppCalls.createOrder}` };
      },
      async captureOrder(_cfg, orderId) {
        return {
          id: orderId,
          status: 'COMPLETED',
          purchase_units: [{ payments: { captures: [{ amount: { currency_code: 'USD', value: '3.00' } }] } }],
        };
      },
      async getSubscription(_cfg, subId) {
        const planId = subId.includes('ANN') ? 'P-ANN' : 'P-MON';
        return {
          id: subId,
          status: 'ACTIVE',
          plan_id: planId,
          billing_info: { next_billing_time: futureIso },
        };
      },
      async suspendSubscription(_cfg, subId, reason) {
        ppCalls.suspend.push({ subId, reason });
        return { ok: true };
      },
      async activateSubscription(_cfg, subId, reason) {
        ppCalls.activate.push({ subId, reason });
        return { ok: true };
      },
      async cancelSubscription(_cfg, subId, reason) {
        ppCalls.cancel.push({ subId, reason });
        return { ok: true };
      },
      async verifyWebhookSignature() {
        return true;
      },
    };

    const mockMailer = {
      isConfigured: true,
      async sendVerificationEmail(payload) {
        sentEmails.push({ kind: 'verify', ...payload });
        return { sent: true };
      },
      async sendPasswordResetEmail(payload) {
        sentEmails.push({ kind: 'reset', ...payload });
        return { sent: true };
      },
      async sendContactMessage(payload) {
        sentEmails.push({ kind: 'contact', ...payload });
        return { sent: true };
      },
    };

    ctx = buildServer({
      port: 0,
      host: '127.0.0.1',
      publicUrl: 'http://127.0.0.1',
      freeDailyLimit: 3,
      dbPath: path.join(tmpDir, 'bill-db.json'),
      paypalEnv: 'sandbox',
      paypalClientId: 'mock-client-id',
      paypalClientSecret: 'mock-secret',
      paypalPlanMonthly: 'P-MON',
      paypalPlanAnnual: 'P-ANN',
      paypalWebhookId: 'WH-MOCK',
      adsenseClient: 'ca-pub-1234567890123456',
      adSlotTop: '1111111111',
      adSlotBottom: '2222222222',
      mailer: mockMailer,
      paypal: mockPaypal,
      logger: false,
    });
    baseUrl = await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  });

  after(async () => {
    await ctx.app.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function registerAndVerify(email, name, password = 'StrongPassword123!') {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, password }),
    });
    assert.equal(reg.status, 200);
    const bag = extractCookies(reg);
    const mail = sentEmails.find((m) => m.kind === 'verify' && m.to === email);
    const tok = new URL(mail.verifyUrl).searchParams.get('token');
    const ver = await fetch(`${baseUrl}/auth/verify-email?token=${encodeURIComponent(tok)}`, {
      headers: { Cookie: toCookieHdr(bag) },
      redirect: 'manual',
    });
    Object.assign(bag, extractCookies(ver));
    return bag;
  }

  it('enforces upgrade/downgrade rules, PayPal auto-billing suspend/activate, webhooks & /settings CRUD', async () => {
    // User A starts on Pro Monthly, upgrades to Pro Annual, pauses/resumes auto-billing, receives renewal & refund
    let cookiesA = await registerAndVerify('grace@flipkit.test', 'Grace Hopper');

    // Quota reports sandbox mode
    const q0 = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json();
    assert.equal(q0.paypalStatus, 'sandbox');
    assert.equal(q0.plan, 'free');

    // 1. Subscribe Pro Monthly
    const subMon = await fetch(`${baseUrl}/api/paypal/activate-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ subscriptionID: 'I-MON-100' }),
    });
    assert.equal(subMon.status, 200);
    Object.assign(cookiesA, extractCookies(subMon));
    const subMonData = await subMon.json();
    assert.equal(subMonData.plan, 'pro-monthly');
    assert.equal(subMonData.autoRenew, true);
    assert.ok(subMonData.apiKey?.startsWith('fk_live_'));
    const graceKey = subMonData.apiKey;

    // 2. Duplicate tier (pro-monthly -> pro-monthly) blocked (409)
    const dupCheck = await fetch(`${baseUrl}/api/paypal/check-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ plan: 'pro-monthly' }),
    });
    assert.equal(dupCheck.status, 409);

    // 3. Downgrade pro-monthly -> 24h-pass blocked (409) on check-plan AND create-order
    const dg24 = await fetch(`${baseUrl}/api/paypal/create-order`, {
      method: 'POST',
      headers: { Cookie: toCookieHdr(cookiesA) },
    });
    assert.equal(dg24.status, 409);
    const dg24Json = await dg24.json();
    assert.match(dg24Json.error, /Cannot downgrade/i);

    // 4. Upgrade pro-monthly -> pro-annual succeeds, cancels old Monthly sub, and preserves API key!
    const subAnn = await fetch(`${baseUrl}/api/paypal/activate-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ subscriptionID: 'I-ANN-200' }),
    });
    assert.equal(subAnn.status, 200);
    Object.assign(cookiesA, extractCookies(subAnn));
    const subAnnData = await subAnn.json();
    assert.equal(subAnnData.plan, 'pro-annual');
    assert.equal(subAnnData.upgradedFrom, 'pro-monthly');
    assert.equal(subAnnData.existingKeyPreserved, true);
    assert.equal(subAnnData.apiKey, null);
    assert.ok(ppCalls.cancel.some((c) => c.subId === 'I-MON-100'), 'Old monthly PayPal sub must be cancelled on upgrade');

    // 5. Downgrade pro-annual -> pro-monthly blocked (409) AND if called directly cancels rogue sub
    const dgMon = await fetch(`${baseUrl}/api/paypal/activate-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ subscriptionID: 'I-MON-ROGUE' }),
    });
    assert.equal(dgMon.status, 409);
    assert.ok(ppCalls.cancel.some((c) => c.subId === 'I-MON-ROGUE'));

    // 6. Auto-billing toggle OFF -> calls suspendSubscription, pauses renewal, KEEPS Pro access & API key working!
    const pauseRes = await fetch(`${baseUrl}/api/billing/auto-renew`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(pauseRes.status, 200);
    const pauseData = await pauseRes.json();
    assert.equal(pauseData.autoRenew, false);
    assert.equal(pauseData.status, 'paused');
    assert.ok(ppCalls.suspend.some((c) => c.subId === 'I-ANN-200'));

    const qPaused = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json();
    assert.equal(qPaused.unlimited, true);
    assert.equal(qPaused.plan, 'pro-annual');
    assert.equal(qPaused.autoRenew, false);

    // API key still converts cleanly while auto-billing is paused before expiry
    const apiOkFd = new FormData();
    apiOkFd.append('file', new Blob([samplePng], { type: 'image/png' }), 'paused-ok.png');
    apiOkFd.append('target', 'webp');
    const apiOk = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${graceKey}` },
      body: apiOkFd,
    });
    assert.equal(apiOk.status, 200);

    // 7. Auto-billing toggle ON -> calls activateSubscription, restores autoRenew: true
    const resumeRes = await fetch(`${baseUrl}/api/billing/auto-renew`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(resumeRes.status, 200);
    const resumeData = await resumeRes.json();
    assert.equal(resumeData.autoRenew, true);
    assert.ok(ppCalls.activate.some((c) => c.subId === 'I-ANN-200'));

    // 8. Webhook SUSPENDED pauses without revoking access; PAYMENT.SALE.COMPLETED extends & records idempotent renewal
    const whSusp = await fetch(`${baseUrl}/api/paypal/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'BILLING.SUBSCRIPTION.SUSPENDED', id: 'EV-SUSP', resource: { id: 'I-ANN-200' } }),
    });
    assert.equal(whSusp.status, 200);
    const qWhSusp = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json();
    assert.equal(qWhSusp.unlimited, true);
    assert.equal(qWhSusp.autoRenew, false);

    const renBody = {
      event_type: 'PAYMENT.SALE.COMPLETED',
      id: 'EV-REN-1',
      resource: { billing_agreement_id: 'I-ANN-200', amount: { total: '48.00', currency: 'USD' } },
    };
    assert.equal((await fetch(`${baseUrl}/api/paypal/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(renBody) })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/paypal/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(renBody) })).status, 200);

    // 9. GET /settings renders SSR page + GET /api/account/orders lists orders cleanly
    const settingsHtml = await (await fetch(`${baseUrl}/settings`, { headers: { Cookie: toCookieHdr(cookiesA) } })).text();
    assert.ok(settingsHtml.includes('Account &amp; Settings'));
    assert.ok(settingsHtml.includes('id="auto-renew-toggle"'));
    assert.ok(settingsHtml.includes('I-ANN-200'));

    const ordersRes = await (await fetch(`${baseUrl}/api/account/orders`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json();
    assert.equal(ordersRes.ok, true);
    assert.equal(ordersRes.orders.filter((o) => o.type === 'renewal').length, 1, 'Renewal webhook must deduplicate');

    // 10. Permanent cancel keeps access until expiry AND rejects re-enabling auto-billing
    const cancelRes = await fetch(`${baseUrl}/api/billing/cancel-subscription`, {
      method: 'POST',
      headers: { Cookie: toCookieHdr(cookiesA) },
    });
    assert.equal(cancelRes.status, 200);
    assert.ok(ppCalls.cancel.some((c) => c.subId === 'I-ANN-200'));
    const qCancelled = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json();
    assert.equal(qCancelled.unlimited, true);
    assert.equal(qCancelled.cancelledPermanently, true);

    const reEnableDenied = await fetch(`${baseUrl}/api/billing/auto-renew`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(reEnableDenied.status, 400);

    // After permanent cancel: /settings hides dead auto-renew toggle & shows Resubscribe, and check-plan allows resubscribe
    const settingsCancelled = await (await fetch(`${baseUrl}/settings`, { headers: { Cookie: toCookieHdr(cookiesA) } })).text();
    assert.ok(!settingsCancelled.includes('id="auto-renew-toggle"'), 'Cancelled plan should not show disabled toggle');
    assert.ok(settingsCancelled.includes('Resubscribe'), 'Cancelled plan should show Resubscribe button');
    const resubCheck = await (await fetch(`${baseUrl}/api/paypal/check-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ plan: 'pro-annual' }),
    })).json();
    assert.equal(resubCheck.ok, true);
    assert.equal(resubCheck.action, 'resubscribe');

    // 11. Refund webhook immediately revokes pass AND blocks REST API key
    const whRefund = await fetch(`${baseUrl}/api/paypal/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: 'PAYMENT.SALE.REFUNDED',
        id: 'EV-REF-1',
        resource: { billing_agreement_id: 'I-ANN-200', amount: { total: '48.00', currency: 'USD' } },
      }),
    });
    assert.equal(whRefund.status, 200);
    const qRefund = await (await fetch(`${baseUrl}/api/quota`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json();
    assert.equal(qRefund.unlimited, false);
    assert.equal(qRefund.plan, 'free');

    const apiDeadFd = new FormData();
    apiDeadFd.append('file', new Blob([samplePng], { type: 'image/png' }), 'refunded.png');
    apiDeadFd.append('target', 'webp');
    const apiDead = await fetch(`${baseUrl}/api/v1/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${graceKey}` },
      body: apiDeadFd,
    });
    assert.equal(apiDead.status, 401);

    // 12. Profile update, change password (keeps current session, kills other session) & cross-account cookie isolation
    const profRes = await fetch(`${baseUrl}/api/account/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ name: 'Rear Adm. Grace' }),
    });
    assert.equal(profRes.status, 200);
    assert.equal((await profRes.json()).user.name, 'Rear Adm. Grace');

    const otherDeviceLogin = extractCookies(
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'grace@flipkit.test', password: 'StrongPassword123!' }),
      })
    );

    const badPwChg = await fetch(`${baseUrl}/api/account/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ currentPassword: 'WrongPassword1', newPassword: 'BetterPassword99!' }),
    });
    assert.equal(badPwChg.status, 401);

    const goodPwChg = await fetch(`${baseUrl}/api/account/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesA) },
      body: JSON.stringify({ currentPassword: 'StrongPassword123!', newPassword: 'BetterPassword99!' }),
    });
    assert.equal(goodPwChg.status, 200);
    cookiesA = extractCookies(goodPwChg);

    // Current session still works, other device's JWT is dead
    assert.equal((await (await fetch(`${baseUrl}/api/me`, { headers: { Cookie: toCookieHdr(cookiesA) } })).json()).user.email, 'grace@flipkit.test');
    assert.equal((await (await fetch(`${baseUrl}/api/me`, { headers: { Cookie: `fk_access=${otherDeviceLogin.fk_access}` } })).json()).user, null);

    // Logout clears fk_pass too (no cross-account pass cookie leak)
    const outRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: toCookieHdr(cookiesA) },
    });
    assert.ok((outRes.headers.getSetCookie?.() || []).some((c) => c.startsWith('fk_pass=;')));

    // 13. Buy a fresh 24h-pass then Delete Account -> deletes user & cancels active subscription
    let cookiesB = await registerAndVerify('alan@flipkit.test', 'Alan Turing', 'TuringMachine88!');
    const subB = await fetch(`${baseUrl}/api/paypal/activate-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesB) },
      body: JSON.stringify({ subscriptionID: 'I-MON-DEL' }),
    });
    assert.equal(subB.status, 200);
    Object.assign(cookiesB, extractCookies(subB));

    const delRes = await fetch(`${baseUrl}/api/account/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookiesB) },
      body: JSON.stringify({ password: 'TuringMachine88!' }),
    });
    assert.equal(delRes.status, 200);
    assert.ok(ppCalls.cancel.some((c) => c.subId === 'I-MON-DEL'));
    assert.equal(
      (await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alan@flipkit.test', password: 'TuringMachine88!' }),
      })).status,
      401
    );
  });

  it('serves genuine About, Privacy, Terms, Refund Policy & Contact pages, sitemap, and /api/contact', async () => {
    const checks = [
      ['/about', 'Hybrid Architecture'],
      ['/privacy', 'adssettings.google.com'],
      ['/terms', 'Cannot downgrade'.slice(0, 0) + 'Downgrades'],
      ['/refund-policy', '7 calendar days'],
      ['/contact', 'id="contact-form"'],
    ];
    for (const [route, needle] of checks) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 on ${route}`);
      const html = await res.text();
      assert.ok(html.includes(needle), `${route} missing "${needle}"`);
    }

    const sitemap = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    for (const p of ['/about', '/contact', '/privacy', '/terms', '/refund-policy']) {
      assert.ok(sitemap.includes(p), `sitemap.xml missing ${p}`);
    }

    // Invalid short message -> 400
    const bad = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.77' },
      body: JSON.stringify({ name: 'A', email: 'bad', topic: 'General Support', message: 'hi' }),
    });
    assert.equal(bad.status, 400);

    // Honeypot bot -> 200 without sending email
    const beforeCount = sentEmails.filter((m) => m.kind === 'contact').length;
    const bot = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.77' },
      body: JSON.stringify({
        name: 'Bot',
        email: 'bot@spam.test',
        topic: 'General Support',
        message: 'Buy crypto now from our link',
        website: 'http://spam.example',
      }),
    });
    assert.equal(bot.status, 200);
    assert.equal(sentEmails.filter((m) => m.kind === 'contact').length, beforeCount);

    // Valid contact form submission -> 200 + triggers mailer
    const ok = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.78' },
      body: JSON.stringify({
        name: 'Ada Support',
        email: 'ada@example.org',
        topic: 'Billing & Refunds',
        message: 'Hello, checking how auto-billing pause works on monthly plan.',
      }),
    });
    assert.equal(ok.status, 200);
    const okData = await ok.json();
    assert.equal(okData.ok, true);
    assert.equal(okData.emailSent, true);
    const mailed = sentEmails.find((m) => m.kind === 'contact' && m.fromEmail === 'ada@example.org');
    assert.ok(mailed && mailed.topic === 'Billing & Refunds');
  });

  it('serves /ads.txt and shows ads only to free users while hiding them for active pass holders', async () => {
    const adsTxt = await fetch(`${baseUrl}/ads.txt`);
    assert.equal(adsTxt.status, 200);
    assert.equal((await adsTxt.text()).trim(), 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0');

    // Free visitor sees AdSense script + ad slots
    const freeHome = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(freeHome.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456'));
    assert.ok(freeHome.includes('data-ad-slot="1111111111"'));

    // Signed-in user with active Pro pass gets zero ads
    const cookies = await registerAndVerify('adfree@flipkit.test', 'Ad Free User');
    const sub = await fetch(`${baseUrl}/api/paypal/activate-subscription`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: toCookieHdr(cookies) },
      body: JSON.stringify({ subscriptionID: 'I-ANN-ADFREE' }),
    });
    assert.equal(sub.status, 200);
    Object.assign(cookies, extractCookies(sub));

    const proHome = await (await fetch(`${baseUrl}/`, { headers: { Cookie: toCookieHdr(cookies) } })).text();
    assert.ok(!proHome.includes('adsbygoogle'), 'Pro users must not see AdSense');
    assert.ok(!proHome.includes('class="ad-slot"'), 'Pro users must not see ad containers');
  });
});
