import fsp from 'node:fs/promises';
import path from 'node:path';
import { marked } from 'marked';
import { isSupportedConversion, normalizeExt } from '../shared/formats.js';
import { convertImageServer, convertPdfServer } from './image.js';
import { convertWithLibreOffice } from './libreoffice.js';
import { convertMediaServer } from './media.js';
import { convertDataServer, wrapMarkdownHtml } from './data.js';
import {
  compressPdfServer,
  pdfToDocxServer,
  pdfToHtmlServer,
  pdfToMarkdownServer,
  pdfToPptxServer,
  protectPdfServer,
  unlockPdfServer,
} from './pdf.js';
import { validateInputFile } from './validate.js';

const OFFICE_EXTS = new Set(['txt', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'svg', 'ico']);
const MEDIA_EXTS = new Set(['mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a', 'flac', 'gif']);
const DATA_EXTS = new Set(['json', 'csv', 'yaml', 'yml', 'md', 'html']);

async function detectCsvSepCode(inputPath) {
  const fh = await fsp.open(inputPath, 'r');
  try {
    const tmp = Buffer.alloc(8192);
    const { bytesRead } = await fh.read(tmp, 0, tmp.length, 0);
    const sample = tmp.subarray(0, bytesRead).toString('utf8').replace(/^\uFEFF/, '');
    let line = '';
    let inQ = false;
    for (const ch of sample) {
      if (ch === '"') inQ = !inQ;
      else if ((ch === '\n' || ch === '\r') && !inQ) {
        if (line.trim()) break;
        line = '';
        continue;
      }
      line += ch;
    }
    let commas = 0;
    let semis = 0;
    let tabs = 0;
    inQ = false;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === ',') commas += 1;
        else if (ch === ';') semis += 1;
        else if (ch === '\t') tabs += 1;
      }
    }
    if (semis > commas && semis >= tabs) return '59';
    if (tabs > commas && tabs > semis) return '9';
    return '44';
  } finally {
    await fh.close();
  }
}

async function prepareUtf8TextInput(inputPath, outDir) {
  const raw = await fsp.readFile(inputPath);
  if (raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe) {
    const utf8Path = path.join(outDir, 'utf8-in.txt');
    await fsp.writeFile(utf8Path, raw.subarray(2).toString('utf16le'), 'utf8');
    return utf8Path;
  }
  if (raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff) {
    const swapped = Buffer.from(raw.subarray(2));
    swapped.swap16();
    const utf8Path = path.join(outDir, 'utf8-in.txt');
    await fsp.writeFile(utf8Path, swapped.toString('utf16le'), 'utf8');
    return utf8Path;
  }
  return inputPath;
}

export function sanitizeBaseName(filename) {
  const stem = String(filename || 'converted').replace(/\.[^.]+$/, '');
  const clean = stem.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return clean || 'converted';
}

export async function runConversion({
  jobs,
  inputPath,
  originalName,
  fromExt,
  toExt,
  outDir,
  quality,
  options = {},
}) {
  const from = normalizeExt(fromExt || originalName);
  const to = normalizeExt(toExt);

  if (!isSupportedConversion(from, to)) {
    const err = new Error(`Unsupported conversion: ${from || '?'} -> ${to || '?'}`);
    err.statusCode = 400;
    throw err;
  }

  await validateInputFile(inputPath, from, to);

  const baseName = sanitizeBaseName(originalName);

  if (from === 'md' && to === 'pdf') {
    const rawMd = await fsp.readFile(inputPath, 'utf8');
    const htmlPath = path.join(outDir, 'md-render.html');
    await fsp.writeFile(htmlPath, wrapMarkdownHtml(rawMd), 'utf8');
    return jobs.runHeavy(() =>
      convertWithLibreOffice({ inputPath: htmlPath, toExt: 'pdf', outDir, baseName, inFilter: 'HTML (StarWriter)' })
    );
  }

  if (from === 'html' && (to === 'docx' || to === 'pdf')) {
    return jobs.runHeavy(() =>
      convertWithLibreOffice({ inputPath, toExt: to, outDir, baseName, inFilter: 'HTML (StarWriter)' })
    );
  }

  if (from === 'csv' && (to === 'xlsx' || to === 'pdf')) {
    const sep = await detectCsvSepCode(inputPath);
    return jobs.runHeavy(() =>
      convertWithLibreOffice({
        inputPath,
        toExt: to,
        outDir,
        baseName,
        inFilter: `Text - txt - csv (StarCalc):${sep},34,76`,
      })
    );
  }

  if (from === 'txt') {
    const effectiveTxt = await prepareUtf8TextInput(inputPath, outDir);
    return jobs.runHeavy(() =>
      convertWithLibreOffice({
        inputPath: effectiveTxt,
        toExt: to,
        outDir,
        baseName,
        inFilter: 'Text (encoded):UTF8',
      })
    );
  }

  if (OFFICE_EXTS.has(from)) {
    const outFilter =
      to === 'csv'
        ? 'Text - txt - csv (StarCalc):44,34,76'
        : to === 'txt'
          ? 'Text (encoded):UTF8'
          : undefined;
    return jobs.runHeavy(() => convertWithLibreOffice({ inputPath, toExt: to, outDir, baseName, outFilter }));
  }

  if (from === 'pdf') {
    if (to === 'compress') return jobs.runHeavy(() => compressPdfServer({ inputPath, outDir, baseName, level: options.level }));
    if (to === 'protect') return jobs.runHeavy(() => protectPdfServer({ inputPath, outDir, baseName, password: options.password }));
    if (to === 'unlock') return jobs.runHeavy(() => unlockPdfServer({ inputPath, outDir, baseName, password: options.password }));
    if (to === 'md') return jobs.runHeavy(() => pdfToMarkdownServer({ inputPath, outDir, baseName }));
    if (to === 'html') return jobs.runHeavy(() => pdfToHtmlServer({ inputPath, outDir, baseName }));
    if (to === 'docx') return jobs.runHeavy(() => pdfToDocxServer({ inputPath, outDir, baseName }));
    if (to === 'pptx') return jobs.runHeavy(() => pdfToPptxServer({ inputPath, outDir, baseName }));
    return jobs.runHeavy(() => convertPdfServer({ inputPath, toExt: to, outDir, baseName, dpi: options.dpi }));
  }

  if (IMAGE_EXTS.has(from)) {
    return convertImageServer({
      inputPath,
      fromExt: from,
      toExt: to,
      outDir,
      baseName,
      quality,
      pageSize: options.pageSize,
      margin: options.margin,
    });
  }

  if (MEDIA_EXTS.has(from)) {
    return jobs.runHeavy(() => convertMediaServer({ inputPath, toExt: to, outDir, baseName }));
  }

  if (DATA_EXTS.has(from)) {
    return convertDataServer({ inputPath, fromExt: from, toExt: to, outDir, baseName });
  }

  const err = new Error(`No worker configured for ${from} -> ${to}`);
  err.statusCode = 400;
  throw err;
}
