import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileAsync } from './queue.js';
import { convertWithLibreOffice } from './libreoffice.js';

const GS_BIN = () => process.env.GS_BIN || 'gs';
const PDFTOTEXT_BIN = () => process.env.PDFTOTEXT_BIN || 'pdftotext';
const PDFTOHTML_BIN = () => process.env.PDFTOHTML_BIN || 'pdftohtml';
const PDF_PYTHON_BIN = () => process.env.PDF_PYTHON_BIN || '';
const PDF_CONVERT_SCRIPT = path.resolve(import.meta.dirname, '../../scripts/pdf_convert.py');

const COMPRESS_PRESETS = {
  extreme: '/screen',
  recommended: '/ebook',
  high: '/printer',
};

function sanitizePassword(pw) {
  const s = String(pw ?? '');
  if (s.length > 64 || /[\x00\r\n]/.test(s)) {
    const err = new Error('Password must be 1–64 printable characters');
    err.statusCode = 400;
    throw err;
  }
  return s;
}

async function runGsCompress(inputPath, outPath, preset) {
  await execFileAsync(
    GS_BIN(),
    [
      '-dSAFER',
      '-dBATCH',
      '-dNOPAUSE',
      '-q',
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      `-dPDFSETTINGS=${preset}`,
      '-dDetectDuplicateImages=true',
      '-dCompressFonts=true',
      `-sOutputFile=${outPath}`,
      inputPath,
    ],
    { timeoutMs: 60000, isolateNetwork: true }
  );
  const st = await fsp.stat(outPath).catch(() => null);
  return st && st.size > 0 ? st.size : 0;
}

export async function compressPdfServer({ inputPath, outDir, baseName, level = 'recommended' }) {
  const preset = COMPRESS_PRESETS[String(level || '').toLowerCase()] || '/ebook';
  const outName = `${baseName}-compressed.pdf`;
  const outPath = path.join(outDir, outName);
  const inStat = await fsp.stat(inputPath);

  const firstSize = await runGsCompress(inputPath, outPath, preset);
  if (!firstSize) throw new Error('Ghostscript produced empty compressed PDF');

  let bestSize = firstSize;
  if (bestSize >= inStat.size && preset !== '/screen') {
    const screenPath = path.join(outDir, 'compressed-screen.pdf');
    const screenSize = await runGsCompress(inputPath, screenPath, '/screen').catch(() => 0);
    if (screenSize > 0 && screenSize < bestSize) {
      await fsp.rename(screenPath, outPath);
      bestSize = screenSize;
    } else {
      await fsp.rm(screenPath, { force: true }).catch(() => {});
    }
  }

  // Never hand back a "compressed" file larger than the original
  if (bestSize >= inStat.size) {
    await fsp.copyFile(inputPath, outPath);
  }

  return { outputPath: outPath, downloadName: outName, mime: 'application/pdf' };
}

export async function protectPdfServer({ inputPath, outDir, baseName, password }) {
  const pw = sanitizePassword(password);
  if (!pw) {
    const err = new Error('Enter a password to protect this PDF');
    err.statusCode = 400;
    throw err;
  }

  const outName = `${baseName}-protected.pdf`;
  const outPath = path.join(outDir, outName);

  await execFileAsync(
    GS_BIN(),
    [
      '-dSAFER',
      '-dBATCH',
      '-dNOPAUSE',
      '-q',
      '-sDEVICE=pdfwrite',
      '-dEncryptionR=3',
      '-dKeyLength=128',
      '-dPermissions=-4',
      `-sOwnerPassword=${pw}`,
      `-sUserPassword=${pw}`,
      `-sOutputFile=${outPath}`,
      inputPath,
    ],
    { timeoutMs: 45000, isolateNetwork: true }
  );

  const stat = await fsp.stat(outPath).catch(() => null);
  if (!stat || stat.size === 0) throw new Error('Failed to encrypt PDF');
  return { outputPath: outPath, downloadName: outName, mime: 'application/pdf' };
}

export async function unlockPdfServer({ inputPath, outDir, baseName, password = '' }) {
  const pw = sanitizePassword(password);
  const outName = `${baseName}-unlocked.pdf`;
  const outPath = path.join(outDir, outName);

  const args = ['-dSAFER', '-dBATCH', '-dNOPAUSE', '-q', '-sDEVICE=pdfwrite'];
  if (pw) args.push(`-sPDFPassword=${pw}`);
  args.push(`-sOutputFile=${outPath}`, inputPath);

  try {
    await execFileAsync(GS_BIN(), args, { timeoutMs: 45000, isolateNetwork: true });
  } catch {
    const e = new Error('Could not unlock PDF — verify the password is correct');
    e.statusCode = 400;
    throw e;
  }

  const stat = await fsp.stat(outPath).catch(() => null);
  if (!stat || stat.size === 0) {
    const e = new Error('Could not unlock PDF — verify the password is correct');
    e.statusCode = 400;
    throw e;
  }
  return { outputPath: outPath, downloadName: outName, mime: 'application/pdf' };
}

const PDF_HTML_POLISH_CSS =
  '<style>html,body{margin:0;padding:24px 12px;background:#eef2f6;}div[id^="page"]{margin:0 auto 24px!important;background:#fff;box-shadow:0 6px 24px rgba(15,23,42,.12);border-radius:4px;overflow:hidden;}@media print{html,body{padding:0;background:#fff;}div[id^="page"]{margin:0!important;box-shadow:none;border-radius:0;page-break-after:always;}}</style>';

export async function pdfToHtmlServer({ inputPath, outDir, baseName }) {
  const outName = `${baseName}.html`;
  const outPath = path.join(outDir, outName);
  const rawHtmlPath = path.join(outDir, 'raw-pdf.html');

  await execFileAsync(
    PDFTOHTML_BIN(),
    ['-s', '-c', '-noframes', '-dataurls', '-enc', 'UTF-8', '-fmt', 'png', '-f', '1', '-l', '30', inputPath, rawHtmlPath],
    { timeoutMs: 45000, isolateNetwork: true }
  );

  const stat = await fsp.stat(rawHtmlPath).catch(() => null);
  if (!stat || stat.size === 0) throw new Error('pdftohtml produced empty HTML output');

  let html = await fsp.readFile(rawHtmlPath, 'utf8');
  html = html.replace(/<body\b[^>]*>/i, '<body>');
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${PDF_HTML_POLISH_CSS}</head>`);
  } else {
    html = `${PDF_HTML_POLISH_CSS}${html}`;
  }

  await fsp.writeFile(outPath, html, 'utf8');
  if (rawHtmlPath !== outPath) await fsp.rm(rawHtmlPath, { force: true }).catch(() => {});
  return { outputPath: outPath, downloadName: outName, mime: 'text/html; charset=utf-8' };
}

async function pdfToOfficePythonOrLo({ mode, inputPath, outDir, baseName, loInFilter }) {
  const pyBin = PDF_PYTHON_BIN();
  if (pyBin && fs.existsSync(pyBin) && fs.existsSync(PDF_CONVERT_SCRIPT)) {
    const outName = `${baseName}.${mode}`;
    const outPath = path.join(outDir, outName);
    await execFileAsync(pyBin, [PDF_CONVERT_SCRIPT, mode, inputPath, outPath, '30'], {
      timeoutMs: 90000,
      isolateNetwork: true,
      env: { HOME: outDir, TMPDIR: outDir, XDG_CACHE_HOME: outDir },
    });
    const stat = await fsp.stat(outPath).catch(() => null);
    if (!stat || stat.size === 0) throw new Error(`PDF to ${mode.toUpperCase()} produced empty output`);
    const mime =
      mode === 'pptx'
        ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    return { outputPath: outPath, downloadName: outName, mime };
  }
  return convertWithLibreOffice({ inputPath, toExt: mode, outDir, baseName, inFilter: loInFilter });
}

export async function pdfToDocxServer({ inputPath, outDir, baseName }) {
  return pdfToOfficePythonOrLo({ mode: 'docx', inputPath, outDir, baseName, loInFilter: 'writer_pdf_import' });
}

export async function pdfToPptxServer({ inputPath, outDir, baseName }) {
  return pdfToOfficePythonOrLo({ mode: 'pptx', inputPath, outDir, baseName, loInFilter: 'impress_pdf_import' });
}

export async function pdfToMarkdownServer({ inputPath, outDir, baseName }) {
  const { stdout } = await execFileAsync(
    PDFTOTEXT_BIN(),
    ['-enc', 'UTF-8', inputPath, '-'],
    { timeoutMs: 30000, isolateNetwork: true }
  );

  const pages = stdout.split('\f').map((p) => p.trim()).filter(Boolean);
  const mdPages = pages.map((page, idx) => {
    const lines = page.split(/\r?\n/).map((l) => l.trimEnd());
    const formatted = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (formatted.length && formatted[formatted.length - 1] !== '') formatted.push('');
        continue;
      }
      if (
        formatted.length === 0 &&
        idx === 0 &&
        line.length <= 72 &&
        !/[.!?,;:]$/.test(line)
      ) {
        formatted.push(`# ${line}`, '');
      } else if (/^[•●▪-]\s+/.test(line)) {
        formatted.push(`- ${line.replace(/^[•●▪-]\s+/, '')}`);
      } else {
        formatted.push(line);
      }
    }
    return formatted.join('\n').trim();
  });

  const md = mdPages.join('\n\n---\n\n') + '\n';
  const outName = `${baseName}.md`;
  const outPath = path.join(outDir, outName);
  await fsp.writeFile(outPath, md, 'utf8');
  return { outputPath: outPath, downloadName: outName, mime: 'text/markdown; charset=utf-8' };
}
