import fsp from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import { marked } from 'marked';
import { FORMAT_META } from '../shared/formats.js';

function detectCsvDelimiter(cleanText) {
  let firstLine = '';
  let inQuotes = false;
  for (let i = 0; i < Math.min(cleanText.length, 8192); i += 1) {
    const ch = cleanText[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (firstLine.trim()) break;
      firstLine = '';
      continue;
    }
    firstLine += ch;
  }
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semis += 1;
      else if (ch === '\t') tabs += 1;
    }
  }
  if (semis > commas && semis >= tabs) return ';';
  if (tabs > commas && tabs > semis) return '\t';
  return ',';
}

export function parseCsv(text) {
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
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(cur);
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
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
  const lines = [headers.map(esc).join(',')];
  for (const item of arr) {
    lines.push(
      headers.map((h) => esc(item && typeof item === 'object' ? item[h] : item)).join(',')
    );
  }
  return lines.join('\n');
}

const ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  euro: '€',
};

export function htmlToTextServer(rawHtml) {
  const cleaned = String(rawHtml ?? '')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, '')
    .replace(/<(style|script|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?:br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li|tr|blockquote|pre|section|article)>/gi, '\n')
    .replace(/<(?:td|th)\b[^>]*>/gi, '\t')
    .replace(/<[^>]+>/g, '');

  const decoded = cleaned.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (full, ent) => {
    const low = ent.toLowerCase();
    if (ENTITY_MAP[low]) return ENTITY_MAP[low];
    if (low.startsWith('#x')) {
      const cp = Number.parseInt(low.slice(2), 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
    }
    if (low.startsWith('#')) {
      const cp = Number.parseInt(low.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : full;
    }
    return full;
  });

  return decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function wrapMarkdownHtml(rawMd) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:780px;margin:32px auto;padding:0 20px;line-height:1.65;color:#0f172a}h1,h2,h3{line-height:1.25;margin-top:1.4em}pre,code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#f1f5f9;border-radius:4px}code{padding:2px 5px;font-size:.92em}pre{padding:12px 16px;overflow-x:auto}pre code{padding:0;background:none}blockquote{margin:1em 0;padding:4px 14px;border-left:3px solid #cbd5e1;color:#475569}table{border-collapse:collapse;width:100%;margin:1em 0}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f8fafc}</style></head><body>${marked.parse(rawMd)}</body></html>`;
}

export async function convertDataServer({ inputPath, fromExt, toExt, outDir, baseName }) {
  const raw = await fsp.readFile(inputPath, 'utf8');
  let output = '';

  try {
    if (fromExt === 'json') {
      const parsed = JSON.parse(raw);
      if (toExt === 'csv') output = toCsv(parsed);
      else if (toExt === 'yaml') output = yaml.dump(parsed);
      else if (toExt === 'txt') output = JSON.stringify(parsed, null, 2);
    } else if (fromExt === 'csv') {
      const parsed = parseCsv(raw);
      if (toExt === 'json') output = JSON.stringify(parsed, null, 2);
      else if (toExt === 'yaml') output = yaml.dump(parsed);
    } else if (fromExt === 'yaml' || fromExt === 'yml') {
      const parsed = yaml.load(raw);
      if (toExt === 'json') output = JSON.stringify(parsed, null, 2);
      else if (toExt === 'csv') output = toCsv(parsed);
    } else if (fromExt === 'md') {
      if (toExt === 'html') output = wrapMarkdownHtml(raw);
      else if (toExt === 'txt') output = raw;
    } else if (fromExt === 'html' && toExt === 'txt') {
      output = htmlToTextServer(raw);
    } else {
      throw new Error(`Unsupported data conversion: ${fromExt} -> ${toExt}`);
    }
  } catch (err) {
    if (!err.statusCode && (/JSON|YAML|Unexpected/i.test(err.name + err.message))) {
      err.statusCode = 400;
    }
    throw err;
  }

  const outName = `${baseName}.${toExt}`;
  const outPath = path.join(outDir, outName);
  await fsp.writeFile(outPath, output, 'utf8');
  const mime = FORMAT_META[toExt]?.mime || 'text/plain; charset=utf-8';
  return { outputPath: outPath, downloadName: outName, mime };
}
