import { zipSync } from '/vendor/fflate.js';
import { PDFDocument, StandardFonts, degrees, rgb } from '/vendor/pdf-lib.js';
import jsyaml from '/vendor/js-yaml.js';
import { marked } from '/vendor/marked.js';

const LOCAL_CANVAS_INPUTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const LOCAL_PDF_TARGETS = new Set([
  'merge',
  'split',
  'rotate',
  'watermark',
  'pagenumbers',
  'sign',
  'crop',
  'organize',
]);

const PAGE_DIMENSIONS = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export function canRunLocally(fromExt, toExt) {
  if (fromExt === 'pdf' && LOCAL_PDF_TARGETS.has(toExt)) return true;
  if (LOCAL_CANVAS_INPUTS.has(fromExt) && ['jpg', 'jpeg', 'png', 'webp', 'pdf'].includes(toExt)) return true;
  if (fromExt === 'csv' && (toExt === 'json' || toExt === 'yaml')) return true;
  if (fromExt === 'html' && toExt === 'txt') return true;
  if (fromExt === 'md' && (toExt === 'html' || toExt === 'txt')) return true;
  if (['json', 'yaml', 'yml'].includes(fromExt)) return true;
  return false;
}

function stemName(name) {
  return String(name || 'file').replace(/\.[^.]+$/, '') || 'file';
}

function loadImageBitmapOrElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode image: ${file.name}`));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encoding failed'))),
      mime,
      quality
    );
  });
}

function drawEmbeddedImageOnPage(pdfDoc, embedded, { pageSize = 'fit', margin = 0 } = {}) {
  const pad = Math.min(72, Math.max(0, Number(margin) || 0));
  const presetDims = PAGE_DIMENSIONS[String(pageSize || '').toLowerCase()];
  if (presetDims) {
    const [pw, ph] = embedded.width > embedded.height ? [presetDims[1], presetDims[0]] : presetDims;
    const page = pdfDoc.addPage([pw, ph]);
    const maxW = pw - pad * 2;
    const maxH = ph - pad * 2;
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height);
    const w = embedded.width * scale;
    const h = embedded.height * scale;
    page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  } else {
    const page = pdfDoc.addPage([embedded.width + pad * 2, embedded.height + pad * 2]);
    page.drawImage(embedded, { x: pad, y: pad, width: embedded.width, height: embedded.height });
  }
}

async function embedCanvasImage(pdfDoc, file, qualityPct = 90) {
  const img = await loadImageBitmapOrElement(file);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  const isJpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name || '');
  if (isJpeg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    const q = Math.min(0.95, Math.max(0.6, (Number(qualityPct) || 90) / 100));
    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', q);
    return pdfDoc.embedJpg(await jpgBlob.arrayBuffer());
  }
  ctx.drawImage(img, 0, 0);
  const pngBlob = await canvasToBlob(canvas, 'image/png', 1);
  return pdfDoc.embedPng(await pngBlob.arrayBuffer());
}

async function convertRasterLocal(file, toExt, qualityPct = 88, options = {}) {
  if (toExt === 'pdf') {
    const pdfDoc = await PDFDocument.create();
    const embedded = await embedCanvasImage(pdfDoc, file, qualityPct);
    drawEmbeddedImageOnPage(pdfDoc, embedded, options);
    const bytes = await pdfDoc.save();
    return {
      blob: new Blob([bytes], { type: 'application/pdf' }),
      filename: `${stemName(file.name)}.pdf`,
    };
  }

  const img = await loadImageBitmapOrElement(file);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');

  if (toExt === 'jpg' || toExt === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);

  const mime = toExt === 'png' ? 'image/png' : toExt === 'webp' ? 'image/webp' : 'image/jpeg';
  const q = Math.min(0.98, Math.max(0.4, (Number(qualityPct) || 88) / 100));
  const blob = await canvasToBlob(canvas, mime, q);
  return {
    blob,
    filename: `${stemName(file.name)}.${toExt}`,
  };
}

export async function imagesToSinglePdfLocal(files, options = {}) {
  const pdfDoc = await PDFDocument.create();
  for (const file of files) {
    const embedded = await embedCanvasImage(pdfDoc, file, options.quality || 90);
    drawEmbeddedImageOnPage(pdfDoc, embedded, options);
  }
  const bytes = await pdfDoc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: 'flipkit-images.pdf',
  };
}

function detectCsvDelimiter(cleanText) {
  let firstLine = '';
  let inQ = false;
  for (let i = 0; i < Math.min(cleanText.length, 8192); i += 1) {
    const ch = cleanText[i];
    if (ch === '"') inQ = !inQ;
    else if ((ch === '\n' || ch === '\r') && !inQ) {
      if (firstLine.trim()) break;
      firstLine = '';
      continue;
    }
    firstLine += ch;
  }
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semis += 1;
      else if (ch === '\t') tabs += 1;
    }
  }
  if (semis > commas && semis >= tabs) return ';';
  if (tabs > commas && tabs > semis) return '\t';
  return ',';
}

function parseCsv(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '');
  const delim = detectCsvDelimiter(clean);
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(cur);
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0];
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h || `col_${idx + 1}`] = r[idx] ?? '';
    });
    return obj;
  });
}

function toCsv(items) {
  const arr = Array.isArray(items) ? items : [items];
  if (!arr.length) return '';
  const headers = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : ['value'])))];
  const esc = (v) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.map(esc).join(','),
    ...arr.map((item) => headers.map((h) => esc(item && typeof item === 'object' ? item[h] : item)).join(',')),
  ].join('\n');
}

const MD_HTML_CSS =
  '<style>body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:780px;margin:32px auto;padding:0 20px;line-height:1.65;color:#0f172a}h1,h2,h3{line-height:1.25;margin-top:1.4em}pre,code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#f1f5f9;border-radius:4px}code{padding:2px 5px;font-size:.92em}pre{padding:12px 16px;overflow-x:auto}pre code{padding:0;background:none}blockquote{margin:1em 0;padding:4px 14px;border-left:3px solid #cbd5e1;color:#475569}table{border-collapse:collapse;width:100%;margin:1em 0}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f8fafc}</style>';

function extractHtmlTextLocal(rawHtml) {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  for (const el of doc.querySelectorAll('script, style, noscript, svg')) el.remove();
  const blocks = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TR', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE']);
  const parts = [];
  function walk(node) {
    if (node.nodeType === 3) {
      parts.push(node.nodeValue || '');
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'BR' || node.tagName === 'HR') {
      parts.push('\n');
      return;
    }
    if (node.tagName === 'TD' || node.tagName === 'TH') parts.push('\t');
    for (const child of node.childNodes) walk(child);
    if (blocks.has(node.tagName)) parts.push('\n');
  }
  if (doc.body) walk(doc.body);
  return parts
    .join('')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function convertDataLocal(file, fromExt, toExt) {
  const raw = await file.text();
  let out = '';
  let mime = 'text/plain;charset=utf-8';

  if (fromExt === 'json') {
    const parsed = JSON.parse(raw);
    if (toExt === 'csv') {
      out = toCsv(parsed);
      mime = 'text/csv;charset=utf-8';
    } else if (toExt === 'yaml') {
      out = jsyaml.dump(parsed);
      mime = 'application/yaml;charset=utf-8';
    } else out = JSON.stringify(parsed, null, 2);
  } else if (fromExt === 'csv') {
    const parsed = parseCsv(raw);
    if (toExt === 'json') {
      out = JSON.stringify(parsed, null, 2);
      mime = 'application/json;charset=utf-8';
    } else if (toExt === 'yaml') {
      out = jsyaml.dump(parsed);
      mime = 'application/yaml;charset=utf-8';
    }
  } else if (fromExt === 'yaml' || fromExt === 'yml') {
    const parsed = jsyaml.load(raw);
    if (toExt === 'json') {
      out = JSON.stringify(parsed, null, 2);
      mime = 'application/json;charset=utf-8';
    } else if (toExt === 'csv') {
      out = toCsv(parsed);
      mime = 'text/csv;charset=utf-8';
    }
  } else if (fromExt === 'md') {
    if (toExt === 'html') {
      out = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${MD_HTML_CSS}</head><body>${marked.parse(raw)}</body></html>`;
      mime = 'text/html;charset=utf-8';
    } else out = raw;
  } else if (fromExt === 'html' && toExt === 'txt') {
    out = extractHtmlTextLocal(raw);
  }

  return {
    blob: new Blob([out], { type: mime }),
    filename: `${stemName(file.name)}.${toExt}`,
  };
}

export async function mergePdfsLocal(files) {
  const merged = await PDFDocument.create();
  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }
  const outBytes = await merged.save();
  return {
    blob: new Blob([outBytes], { type: 'application/pdf' }),
    filename: 'flipkit-merged.pdf',
  };
}

function parsePageList(rangeStr, totalPages, { preserveOrder = false } = {}) {
  const picked = [];
  const seen = new Set();
  for (const part of String(rangeStr || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) continue;
    const a = Math.max(1, Math.min(totalPages, Number(match[1])));
    const b = match[2] ? Math.max(1, Math.min(totalPages, Number(match[2]))) : a;
    const step = a <= b ? 1 : -1;
    for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
      const idx = p - 1;
      if (preserveOrder) picked.push(idx);
      else if (!seen.has(idx)) {
        seen.add(idx);
        picked.push(idx);
      }
    }
  }
  return preserveOrder ? picked : picked.sort((x, y) => x - y);
}

export async function splitPdfLocal(file, rangeStr = '') {
  const srcDoc = await PDFDocument.load(await file.arrayBuffer());
  const total = srcDoc.getPageCount();
  const base = stemName(file.name);

  if (String(rangeStr || '').trim()) {
    const picked = parsePageList(rangeStr, total, { preserveOrder: false });
    if (!picked.length) throw new Error(`No valid pages in range (PDF has ${total} page${total === 1 ? '' : 's'})`);
    const outDoc = await PDFDocument.create();
    const pages = await outDoc.copyPages(srcDoc, picked);
    pages.forEach((p) => outDoc.addPage(p));
    const bytes = await outDoc.save();
    return [{ blob: new Blob([bytes], { type: 'application/pdf' }), filename: `${base}-pages.pdf` }];
  }

  const outputs = [];
  for (let i = 0; i < total; i += 1) {
    const outDoc = await PDFDocument.create();
    const [page] = await outDoc.copyPages(srcDoc, [i]);
    outDoc.addPage(page);
    const bytes = await outDoc.save();
    outputs.push({ blob: new Blob([bytes], { type: 'application/pdf' }), filename: `${base}-page-${i + 1}.pdf` });
  }
  return outputs;
}

export async function rotatePdfLocal(file, angleDeg = 90) {
  const deg = ((Number(angleDeg) || 90) % 360 + 360) % 360;
  const doc = await PDFDocument.load(await file.arrayBuffer());
  for (const page of doc.getPages()) {
    const cur = page.getRotation().angle || 0;
    page.setRotation(degrees((cur + deg) % 360));
  }
  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `${stemName(file.name)}-rotated-${deg}.pdf`,
  };
}

async function renderWatermarkPng(label, alpha) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSpec = '700 64px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.font = fontSpec;
  const textW = Math.ceil(ctx.measureText(label).width);
  canvas.width = Math.max(200, textW + 40);
  canvas.height = 100;
  ctx.font = fontSpec;
  ctx.fillStyle = `rgba(115, 115, 132, ${alpha})`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2);
  const pngBlob = await canvasToBlob(canvas, 'image/png', 1);
  return { bytes: await pngBlob.arrayBuffer(), w: canvas.width, h: canvas.height };
}

export async function watermarkPdfLocal(file, { text = 'CONFIDENTIAL', opacity = 0.3, angle = 45, fontSize = 42 } = {}) {
  const label = String(text || 'CONFIDENTIAL').trim() || 'CONFIDENTIAL';
  const alpha = Math.min(0.9, Math.max(0.08, Number(opacity) || 0.3));
  const rot = Number(angle) || 0;
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const needsCanvasStamp = /[^\x20-\x7E\xA0-\xFF]/.test(label);

  if (needsCanvasStamp) {
    const stamp = await renderWatermarkPng(label, alpha);
    const pngImg = await doc.embedPng(stamp.bytes);
    const rad = (rot * Math.PI) / 180;
    for (const page of doc.getPages()) {
      const box = page.getCropBox() || page.getMediaBox();
      const targetW = Math.min(box.width * 0.72, Math.max(120, stamp.w * 0.55));
      const targetH = (stamp.h / stamp.w) * targetW;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const x = cx - (targetW / 2) * Math.cos(rad) + (targetH / 2) * Math.sin(rad);
      const y = cy - (targetW / 2) * Math.sin(rad) - (targetH / 2) * Math.cos(rad);
      page.drawImage(pngImg, { x, y, width: targetW, height: targetH, rotate: degrees(rot) });
    }
  } else {
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const rad = (rot * Math.PI) / 180;
    for (const page of doc.getPages()) {
      const box = page.getCropBox() || page.getMediaBox();
      const size = Math.min(fontSize, Math.max(18, Math.round(box.width / Math.max(8, label.length * 0.7))));
      const textW = font.widthOfTextAtSize(label, size);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const x = cx - (textW / 2) * Math.cos(rad);
      const y = cy - (textW / 2) * Math.sin(rad);
      page.drawText(label, {
        x,
        y,
        size,
        font,
        color: rgb(0.45, 0.45, 0.52),
        opacity: alpha,
        rotate: degrees(rot),
      });
    }
  }

  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `${stemName(file.name)}-watermarked.pdf`,
  };
}

export async function pageNumbersPdfLocal(file, { position = 'bottom-center', format = '1/n' } = {}) {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const size = 11;

  pages.forEach((page, i) => {
    const num = i + 1;
    const text = format === '1' ? String(num) : format === 'page-n' ? `Page ${num} of ${total}` : `${num} / ${total}`;
    const box = page.getCropBox() || page.getMediaBox();
    const textW = font.widthOfTextAtSize(text, size);
    const margin = 24;

    let x = box.x + (box.width - textW) / 2;
    if (position.endsWith('left')) x = box.x + margin;
    else if (position.endsWith('right')) x = box.x + box.width - textW - margin;

    const y = position.startsWith('top') ? box.y + box.height - margin - size : box.y + margin;
    page.drawText(text, { x, y, size, font, color: rgb(0.25, 0.28, 0.35) });
  });

  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `${stemName(file.name)}-numbered.pdf`,
  };
}

export async function cropPdfLocal(file, { top = 0, right = 0, bottom = 0, left = 0 } = {}) {
  const t = Math.max(0, Number(top) || 0);
  const r = Math.max(0, Number(right) || 0);
  const b = Math.max(0, Number(bottom) || 0);
  const l = Math.max(0, Number(left) || 0);
  const doc = await PDFDocument.load(await file.arrayBuffer());

  for (const page of doc.getPages()) {
    const box = page.getCropBox() || page.getMediaBox();
    const nw = box.width - l - r;
    const nh = box.height - t - b;
    if (nw < 36 || nh < 36) {
      throw new Error('Crop margins exceed page size (minimum 36pt remaining)');
    }
    page.setCropBox(box.x + l, box.y + b, nw, nh);
  }

  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `${stemName(file.name)}-cropped.pdf`,
  };
}

export async function organizePdfLocal(file, orderStr) {
  const srcDoc = await PDFDocument.load(await file.arrayBuffer());
  const total = srcDoc.getPageCount();
  const picked = String(orderStr || '').trim()
    ? parsePageList(orderStr, total, { preserveOrder: true })
    : srcDoc.getPageIndices();

  if (!picked.length) {
    throw new Error(`Enter page order like "1-${total}" or "2, 1" (PDF has ${total} page${total === 1 ? '' : 's'})`);
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, picked);
  copied.forEach((p) => outDoc.addPage(p));
  const bytes = await outDoc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `${stemName(file.name)}-organized.pdf`,
  };
}

export async function signPdfLocal(file, { signatureDataUrl, pageMode = 'last', position = 'bottom-right' } = {}) {
  if (!signatureDataUrl) throw new Error('Draw or type a signature first');
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const pngBytes = await (await fetch(signatureDataUrl)).arrayBuffer();
  const sigImg = await doc.embedPng(pngBytes);

  const pages = doc.getPages();
  const targetIndices =
    pageMode === 'all'
      ? pages.map((_, i) => i)
      : pageMode === 'first'
        ? [0]
        : [pages.length - 1];

  for (const idx of targetIndices) {
    const page = pages[idx];
    const box = page.getCropBox() || page.getMediaBox();
    const drawW = Math.min(165, Math.max(90, box.width * 0.25));
    const drawH = (sigImg.height / sigImg.width) * drawW;
    const margin = 28;
    let x = box.x + box.width - drawW - margin;
    if (position === 'bottom-left') x = box.x + margin;
    else if (position === 'bottom-center') x = box.x + (box.width - drawW) / 2;
    page.drawImage(sigImg, { x, y: box.y + margin, width: drawW, height: drawH });
  }

  const bytes = await doc.save();
  return {
    blob: new Blob([bytes], { type: 'application/pdf' }),
    filename: `${stemName(file.name)}-signed.pdf`,
  };
}

export async function convertFileLocal(file, fromExt, toExt, quality, options = {}) {
  if (LOCAL_CANVAS_INPUTS.has(fromExt)) {
    return convertRasterLocal(file, toExt, quality, options);
  }
  return convertDataLocal(file, fromExt, toExt);
}

export async function createZipBlob(items) {
  const entries = {};
  const seen = new Map();
  for (const item of items) {
    let name = item.filename;
    const count = seen.get(name) || 0;
    seen.set(name, count + 1);
    if (count > 0) {
      const dot = name.lastIndexOf('.');
      name = dot > 0 ? `${name.slice(0, dot)}-${count}${name.slice(dot)}` : `${name}-${count}`;
    }
    const buf = item.blob ? await item.blob.arrayBuffer() : await (await fetch(item.downloadUrl)).arrayBuffer();
    entries[name] = new Uint8Array(buf);
  }
  const zipped = zipSync(entries, { level: 6 });
  return new Blob([zipped], { type: 'application/zip' });
}
