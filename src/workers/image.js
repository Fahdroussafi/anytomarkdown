import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { zipSync } from 'fflate';
import { execFileAsync } from './queue.js';

function wrapPngAsIco(pngBuffer, size = 256) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(1, 4); // image count
  const dim = size >= 256 ? 0 : size;
  header.writeUInt8(dim, 6); // width
  header.writeUInt8(dim, 7); // height
  header.writeUInt8(0, 8); // color palette
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bpp
  header.writeUInt32LE(pngBuffer.length, 14);
  header.writeUInt32LE(22, 18); // offset
  return Buffer.concat([header, pngBuffer]);
}

const FFMPEG_DECODE_EXTS = new Set(['heic', 'ico']);
const MAX_INPUT_PIXELS = 50_000_000;
const MAX_PDF_PAGES = 30;

function extractPngFromIco(icoBuf) {
  if (icoBuf.length < 22 || icoBuf.readUInt16LE(2) !== 1) return null;
  const count = icoBuf.readUInt16LE(4);
  let best = null;
  for (let i = 0; i < count; i += 1) {
    const off = 6 + i * 16;
    if (off + 16 > icoBuf.length) break;
    const w = icoBuf.readUInt8(off) || 256;
    const size = icoBuf.readUInt32LE(off + 8);
    const imgOffset = icoBuf.readUInt32LE(off + 12);
    if (imgOffset + size > icoBuf.length) continue;
    const slice = icoBuf.subarray(imgOffset, imgOffset + size);
    if (slice.length > 8 && slice[0] === 0x89 && slice[1] === 0x50 && slice[2] === 0x4e && slice[3] === 0x47) {
      if (!best || w > best.w) best = { w, slice };
    }
  }
  return best ? best.slice : null;
}

const PAGE_DIMENSIONS = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export async function convertImageServer({
  inputPath,
  fromExt,
  toExt,
  outDir,
  baseName,
  quality = 88,
  pageSize = 'fit',
  margin = 0,
}) {
  const q = Math.min(100, Math.max(10, Number(quality) || 88));

  let effectiveInput = inputPath;
  let tempDecoded = '';
  if (FFMPEG_DECODE_EXTS.has(fromExt)) {
    tempDecoded = path.join(outDir, 'decoded.png');
    let extracted = false;
    if (fromExt === 'ico') {
      const pngSlice = extractPngFromIco(await fsp.readFile(inputPath));
      if (pngSlice) {
        await fsp.writeFile(tempDecoded, pngSlice);
        extracted = true;
      }
    }
    if (!extracted) {
      const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
      await execFileAsync(
        ffmpeg,
        ['-y', '-protocol_whitelist', 'file', '-i', inputPath, '-frames:v', '1', tempDecoded],
        { timeoutMs: 30000, isolateNetwork: true }
      );
    }
    effectiveInput = tempDecoded;
  }

  try {
    const svgDensity = fromExt === 'svg' ? 200 : undefined;

    if (toExt === 'pdf') {
      const pdfDoc = await PDFDocument.create();
      let embedded;
      if (fromExt === 'jpg' || fromExt === 'jpeg') {
        const jpgBuf = await sharp(effectiveInput, { limitInputPixels: MAX_INPUT_PIXELS })
          .rotate()
          .jpeg({ quality: q, mozjpeg: true })
          .toBuffer();
        embedded = await pdfDoc.embedJpg(jpgBuf);
      } else {
        const pngBuf = await sharp(effectiveInput, {
          limitInputPixels: MAX_INPUT_PIXELS,
          density: svgDensity,
        })
          .rotate()
          .png()
          .toBuffer();
        embedded = await pdfDoc.embedPng(pngBuf);
      }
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
      const outPath = path.join(outDir, `${baseName}.pdf`);
      await fsp.writeFile(outPath, await pdfDoc.save());
      return { outputPath: outPath, downloadName: `${baseName}.pdf`, mime: 'application/pdf' };
    }

    if (toExt === 'ico') {
      const pngBuf = await sharp(effectiveInput, {
        limitInputPixels: MAX_INPUT_PIXELS,
        density: svgDensity,
      })
        .rotate()
        .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      const outPath = path.join(outDir, `${baseName}.ico`);
      await fsp.writeFile(outPath, wrapPngAsIco(pngBuf, 256));
      return { outputPath: outPath, downloadName: `${baseName}.ico`, mime: 'image/x-icon' };
    }

    const pipeline = sharp(effectiveInput, {
      limitInputPixels: MAX_INPUT_PIXELS,
      density: svgDensity,
    }).rotate();
    const target = toExt === 'jpg' || toExt === 'jpeg' ? 'jpeg' : toExt;
    if (target === 'jpeg') {
      // Composite transparent images onto white instead of solid black
      pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: q, mozjpeg: true });
    } else if (target === 'png') pipeline.png({ compressionLevel: 9 });
    else if (target === 'webp') pipeline.webp({ quality: q });
    else if (target === 'avif') pipeline.avif({ quality: q });
    else throw new Error(`Unsupported target image format: ${toExt}`);

    const outPath = path.join(outDir, `${baseName}.${toExt}`);
    await pipeline.toFile(outPath);
    const mime = target === 'jpeg' ? 'image/jpeg' : `image/${target}`;
    return { outputPath: outPath, downloadName: `${baseName}.${toExt}`, mime };
  } finally {
    if (tempDecoded) await fsp.rm(tempDecoded, { force: true }).catch(() => {});
  }
}

export async function convertPdfServer({ inputPath, toExt, outDir, baseName, dpi = 150 }) {
  if (toExt === 'txt') {
    const pdftotext = process.env.PDFTOTEXT_BIN || 'pdftotext';
    const outPath = path.join(outDir, `${baseName}.txt`);
    await execFileAsync(pdftotext, ['-enc', 'UTF-8', inputPath, outPath], { timeoutMs: 30000, isolateNetwork: true });
    return { outputPath: outPath, downloadName: `${baseName}.txt`, mime: 'text/plain; charset=utf-8' };
  }

  const pdftoppm = process.env.PDFTOPPM_BIN || 'pdftoppm';
  const formatFlag = toExt === 'png' ? '-png' : '-jpeg';
  const safeDpi = Math.min(300, Math.max(72, Number(dpi) || 150));
  const prefix = path.join(outDir, 'page');
  await execFileAsync(
    pdftoppm,
    [formatFlag, '-r', String(safeDpi), '-f', '1', '-l', String(MAX_PDF_PAGES), inputPath, prefix],
    { timeoutMs: 45000, isolateNetwork: true }
  );

  const files = (await fsp.readdir(outDir))
    .filter((f) => f.startsWith('page-') && (f.endsWith('.jpg') || f.endsWith('.png')))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (!files.length) throw new Error('No pages rendered from PDF');

  if (files.length === 1) {
    const src = path.join(outDir, files[0]);
    const finalName = `${baseName}.${toExt}`;
    const dst = path.join(outDir, finalName);
    await fsp.rename(src, dst);
    const mime = toExt === 'png' ? 'image/png' : 'image/jpeg';
    return { outputPath: dst, downloadName: finalName, mime };
  }

  // Bundle multi-page output into ZIP
  const entries = {};
  for (const f of files) {
    const ext = path.extname(f);
    const pageTag = f.replace(/^page-/, `${baseName}-page-`).replace(ext, `.${toExt}`);
    entries[pageTag] = new Uint8Array(await fsp.readFile(path.join(outDir, f)));
  }
  const zipPath = path.join(outDir, `${baseName}-pages.zip`);
  await fsp.writeFile(zipPath, zipSync(entries, { level: 6 }));
  return { outputPath: zipPath, downloadName: `${baseName}-pages.zip`, mime: 'application/zip' };
}
