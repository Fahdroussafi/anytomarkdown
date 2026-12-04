import fsp from 'node:fs/promises';

const ZIP_EXTS = new Set(['docx', 'xlsx', 'pptx']);
const OLE_EXTS = new Set(['doc', 'xls', 'ppt']);
const FTYP_EXTS = new Set(['mp4', 'mov', 'm4a', 'avif', 'heic']);
const EBML_EXTS = new Set(['webm']);

function badFile(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function startsWithBytes(buf, bytes, offset = 0) {
  if (buf.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buf[offset + i] !== bytes[i]) return false;
  }
  return true;
}

/**
 * Validates file magic bytes and blocks SSRF/XXE payloads before any worker executes.
 */
export async function validateInputFile(inputPath, fromExt, toExt) {
  const fh = await fsp.open(inputPath, 'r');
  let head;
  try {
    const tmp = Buffer.alloc(65536);
    const { bytesRead } = await fh.read(tmp, 0, tmp.length, 0);
    head = tmp.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }

  if (!head.length) throw badFile('Uploaded file is empty');

  // Block disguised playlist/concat exploits regardless of extension
  const headAscii = head.subarray(0, 512).toString('utf8');
  if (/^\s*(#EXTM3U|ffconcat\s+version)/i.test(headAscii)) {
    throw badFile('Playlist/concat files are not permitted');
  }

  if (fromExt === 'pdf') {
    if (!head.subarray(0, 16).includes(Buffer.from('%PDF-'))) {
      throw badFile('File is not a valid PDF document');
    }
    return;
  }

  if (fromExt === 'txt') {
    const isUtf16 =
      startsWithBytes(head, [0xff, 0xfe]) || startsWithBytes(head, [0xfe, 0xff]);
    if (!isUtf16 && head.includes(0x00)) {
      throw badFile('File contains binary bytes and is not plain text');
    }
    return;
  }

  if (fromExt === 'png') {
    if (!startsWithBytes(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      throw badFile('File is not a valid PNG image');
    }
    return;
  }

  if (fromExt === 'jpg' || fromExt === 'jpeg') {
    if (!startsWithBytes(head, [0xff, 0xd8, 0xff])) {
      throw badFile('File is not a valid JPEG image');
    }
    return;
  }

  if (fromExt === 'webp') {
    if (!(head.subarray(0, 4).toString('ascii') === 'RIFF' && head.subarray(8, 12).toString('ascii') === 'WEBP')) {
      throw badFile('File is not a valid WEBP image');
    }
    return;
  }

  if (fromExt === 'gif') {
    const sig = head.subarray(0, 6).toString('ascii');
    if (sig !== 'GIF87a' && sig !== 'GIF89a') {
      throw badFile('File is not a valid GIF image');
    }
    return;
  }

  if (fromExt === 'ico') {
    if (!startsWithBytes(head, [0x00, 0x00, 0x01, 0x00])) {
      throw badFile('File is not a valid ICO icon');
    }
    return;
  }

  if (FTYP_EXTS.has(fromExt)) {
    const box = head.subarray(4, 8).toString('ascii');
    const okBox = box === 'ftyp' || (fromExt === 'mov' && ['moov', 'wide', 'mdat', 'free'].includes(box));
    if (!okBox) throw badFile(`File is not a valid .${fromExt} media container`);
    return;
  }

  if (EBML_EXTS.has(fromExt)) {
    if (!startsWithBytes(head, [0x1a, 0x45, 0xdf, 0xa3])) {
      throw badFile(`File is not a valid .${fromExt} video container`);
    }
    return;
  }

  if (fromExt === 'wav') {
    if (!(head.subarray(0, 4).toString('ascii') === 'RIFF' && head.subarray(8, 12).toString('ascii') === 'WAVE')) {
      throw badFile('File is not a valid WAV audio file');
    }
    return;
  }

  if (fromExt === 'flac') {
    if (head.subarray(0, 4).toString('ascii') !== 'fLaC') {
      throw badFile('File is not a valid FLAC audio file');
    }
    return;
  }

  if (fromExt === 'mp3') {
    const isId3 = head.subarray(0, 3).toString('ascii') === 'ID3';
    const isSync = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
    if (!isId3 && !isSync) throw badFile('File is not a valid MP3 audio file');
    return;
  }

  if (ZIP_EXTS.has(fromExt)) {
    if (!startsWithBytes(head, [0x50, 0x4b, 0x03, 0x04])) {
      throw badFile(`File is not a valid .${fromExt} document`);
    }
    return;
  }

  if (OLE_EXTS.has(fromExt)) {
    const isOle = startsWithBytes(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const isRtfDoc = fromExt === 'doc' && headAscii.trimStart().startsWith('{\\rtf');
    const isZipDoc = fromExt === 'doc' && startsWithBytes(head, [0x50, 0x4b, 0x03, 0x04]);
    if (!isOle && !isRtfDoc && !isZipDoc) {
      throw badFile(`File is not a valid .${fromExt} binary document`);
    }
    return;
  }

  if (fromExt === 'svg') {
    const text = await fsp.readFile(inputPath, 'utf8');
    if (!/<svg[\s>]/i.test(text)) throw badFile('File is not a valid SVG image');
    if (/<!(ENTITY|DOCTYPE)\b/i.test(text)) {
      throw badFile('SVG DOCTYPE / ENTITY declarations are blocked for security');
    }
    if (/(?:xlink:)?href\s*=\s*["']\s*(?:https?:|file:|ftp:|\/\/)/i.test(text) || /url\(\s*["']?\s*(?:https?:|file:|ftp:|\/\/)/i.test(text)) {
      throw badFile('SVG external resource links are blocked for security');
    }
    return;
  }

  if ((fromExt === 'html' && (toExt === 'pdf' || toExt === 'docx')) || (fromExt === 'md' && toExt === 'pdf')) {
    const text = await fsp.readFile(inputPath, 'utf8');
    if (/<(iframe|object|embed|script|link)\b/i.test(text)) {
      throw badFile(`${fromExt.toUpperCase()} to ${toExt.toUpperCase()} blocks iframe, script, object, embed, and link tags`);
    }
    if (
      /\b(?:src|data)\s*=\s*["']?\s*(?:file:|https?:|ftp:|\/\/)/i.test(text) ||
      /\bhref\s*=\s*["']?\s*file:/i.test(text) ||
      /url\(\s*["']?\s*(?:file:|https?:|ftp:|\/\/)/i.test(text)
    ) {
      throw badFile(`${fromExt.toUpperCase()} to ${toExt.toUpperCase()} blocks external subresources and file:// URLs for security`);
    }
  }
}
