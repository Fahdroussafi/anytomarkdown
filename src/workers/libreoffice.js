import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileAsync } from './queue.js';
import { FORMAT_META } from '../shared/formats.js';

const MIME_BY_IMG_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const DOC_HTML_CSS =
  '<style>body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:860px;margin:28px auto;padding:28px 36px;line-height:1.6;color:#111827;background:#fff}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #d1d5db;padding:6px 10px}</style>';

async function polishLibreOfficeHtml(htmlPath, outDir) {
  let html = await fsp.readFile(htmlPath, 'utf8');

  // Inline any sibling image files LibreOffice emitted alongside HTML
  const matches = [...html.matchAll(/<img\b[^>]*\bsrc=(["'])([^"']+)\1/gi)];
  const cache = new Map();
  for (const m of matches) {
    const src = m[2];
    if (/^(?:data:|https?:|blob:|\/)/i.test(src)) continue;
    const safeRel = path.basename(decodeURIComponent(src.split('?')[0]));
    if (!cache.has(src)) {
      const imgPath = path.join(outDir, safeRel);
      const ext = path.extname(safeRel).toLowerCase();
      const mime = MIME_BY_IMG_EXT[ext] || 'image/png';
      const buf = await fsp.readFile(imgPath).catch(() => null);
      cache.set(src, buf ? `data:${mime};base64,${buf.toString('base64')}` : null);
    }
    const dataUri = cache.get(src);
    if (dataUri) html = html.split(`src=${m[1]}${src}${m[1]}`).join(`src="${dataUri}"`);
  }

  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${DOC_HTML_CSS}</head>`);
  } else if (/<body\b/i.test(html)) {
    html = html.replace(/<body\b/i, `<head><meta charset="utf-8">${DOC_HTML_CSS}</head><body`);
  } else {
    html = `<!doctype html><html><head><meta charset="utf-8">${DOC_HTML_CSS}</head><body>${html}</body></html>`;
  }

  await fsp.writeFile(htmlPath, html, 'utf8');
}

export async function convertWithLibreOffice({ inputPath, toExt, outDir, baseName, inFilter, outFilter }) {
  const soffice = process.env.LIBREOFFICE_BIN || 'soffice';
  const profileDir = path.join(outDir, 'lo-profile');
  await fsp.mkdir(profileDir, { recursive: true });
  const profileUrl = pathToFileURL(profileDir).href;

  const convertSpec = outFilter ? `${toExt}:${outFilter}` : toExt;
  const args = [
    '--headless',
    '--norestore',
    '--nolockcheck',
    '--nodefault',
    `-env:UserInstallation=${profileUrl}`,
  ];
  if (inFilter) args.push(`--infilter=${inFilter}`);
  args.push('--convert-to', convertSpec, '--outdir', outDir, inputPath);

  try {
    await execFileAsync(soffice, args, {
      timeoutMs: 45000,
      isolateNetwork: true,
      env: { HOME: profileDir, TMPDIR: outDir, XDG_CACHE_HOME: profileDir },
    });
  } finally {
    await fsp.rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }

  const inputStem = path.basename(inputPath, path.extname(inputPath));
  const producedPath = path.join(outDir, `${inputStem}.${toExt}`);
  const stat = await fsp.stat(producedPath).catch(() => null);
  if (!stat || stat.size === 0) {
    throw new Error('LibreOffice did not produce an output file');
  }

  if (toExt === 'html') {
    await polishLibreOfficeHtml(producedPath, outDir);
  } else if (toExt === 'txt') {
    const txt = await fsp.readFile(producedPath, 'utf8');
    if (txt.startsWith('\uFEFF')) {
      await fsp.writeFile(producedPath, txt.slice(1), 'utf8');
    }
  }

  const finalName = `${baseName}.${toExt}`;
  const finalPath = path.join(outDir, finalName);
  if (producedPath !== finalPath) {
    await fsp.rename(producedPath, finalPath);
  }

  const mime = FORMAT_META[toExt]?.mime || 'application/octet-stream';
  return { outputPath: finalPath, downloadName: finalName, mime };
}
