/**
 * Single source of truth for AnyToMarkdown formats, engine routing, featured tools, and SEO landing pairs.
 */

export const FORMAT_META = {
  // Documents
  doc: { ext: 'doc', label: 'DOC', category: 'document', mime: 'application/msword' },
  docx: { ext: 'docx', label: 'DOCX', category: 'document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  xls: { ext: 'xls', label: 'XLS', category: 'spreadsheet', mime: 'application/vnd.ms-excel' },
  xlsx: { ext: 'xlsx', label: 'XLSX', category: 'spreadsheet', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  ppt: { ext: 'ppt', label: 'PPT', category: 'presentation', mime: 'application/vnd.ms-powerpoint' },
  pptx: { ext: 'pptx', label: 'PPTX', category: 'presentation', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  pdf: { ext: 'pdf', label: 'PDF', category: 'pdf', mime: 'application/pdf' },
  txt: { ext: 'txt', label: 'TXT', category: 'text', mime: 'text/plain; charset=utf-8' },

  // Images
  jpg: { ext: 'jpg', label: 'JPG', category: 'image', mime: 'image/jpeg' },
  jpeg: { ext: 'jpeg', label: 'JPEG', category: 'image', mime: 'image/jpeg' },
  png: { ext: 'png', label: 'PNG', category: 'image', mime: 'image/png' },
  webp: { ext: 'webp', label: 'WEBP', category: 'image', mime: 'image/webp' },
  avif: { ext: 'avif', label: 'AVIF', category: 'image', mime: 'image/avif' },
  heic: { ext: 'heic', label: 'HEIC', category: 'image', mime: 'image/heic' },
  svg: { ext: 'svg', label: 'SVG', category: 'image', mime: 'image/svg+xml' },
  ico: { ext: 'ico', label: 'ICO', category: 'image', mime: 'image/x-icon' },

  // Media
  mp4: { ext: 'mp4', label: 'MP4', category: 'video', mime: 'video/mp4' },
  mov: { ext: 'mov', label: 'MOV', category: 'video', mime: 'video/quicktime' },
  webm: { ext: 'webm', label: 'WEBM', category: 'video', mime: 'video/webm' },
  mp3: { ext: 'mp3', label: 'MP3', category: 'audio', mime: 'audio/mpeg' },
  wav: { ext: 'wav', label: 'WAV', category: 'audio', mime: 'audio/wav' },
  m4a: { ext: 'm4a', label: 'M4A', category: 'audio', mime: 'audio/mp4' },
  flac: { ext: 'flac', label: 'FLAC', category: 'audio', mime: 'audio/flac' },
  gif: { ext: 'gif', label: 'GIF', category: 'image', mime: 'image/gif' },

  // Data / Dev
  json: { ext: 'json', label: 'JSON', category: 'data', mime: 'application/json; charset=utf-8' },
  csv: { ext: 'csv', label: 'CSV', category: 'data', mime: 'text/csv; charset=utf-8' },
  yaml: { ext: 'yaml', label: 'YAML', category: 'data', mime: 'application/yaml; charset=utf-8' },
  yml: { ext: 'yml', label: 'YAML', category: 'data', mime: 'application/yaml; charset=utf-8' },
  md: { ext: 'md', label: 'MD', category: 'data', mime: 'text/markdown; charset=utf-8' },
  html: { ext: 'html', label: 'HTML', category: 'data', mime: 'text/html; charset=utf-8' },
};

export const FORMAT_DETAILS = {
  pdf: { name: 'Portable Document Format (PDF)', standard: 'ISO 32000', summary: 'Fixed-layout document format designed to preserve exact fonts, margins, vector graphics, and page breaks across every OS and printer.' },
  docx: { name: 'Microsoft Word (DOCX)', standard: 'Office Open XML', summary: 'Editable word-processing XML archive supporting headings, styles, tables, embedded images, and track-changes workflows.' },
  doc: { name: 'Microsoft Word 97–2003 (DOC)', standard: 'OLE Binary', summary: 'Legacy binary Word format still used in older enterprise archives and government forms.' },
  xlsx: { name: 'Microsoft Excel (XLSX)', standard: 'Office Open XML', summary: 'Multi-sheet spreadsheet container storing cells, numeric formatting, formulas, and column widths.' },
  xls: { name: 'Microsoft Excel 97–2003 (XLS)', standard: 'OLE Binary', summary: 'Legacy binary spreadsheet format commonly exported by older accounting and ERP tools.' },
  pptx: { name: 'Microsoft PowerPoint (PPTX)', standard: 'Office Open XML', summary: 'Editable slide deck format containing slide masters, text boxes, shapes, and embedded media.' },
  ppt: { name: 'Microsoft PowerPoint 97–2003 (PPT)', standard: 'OLE Binary', summary: 'Legacy binary presentation format from older Microsoft Office versions.' },
  txt: { name: 'Plain Text (TXT)', standard: 'UTF-8 Text', summary: 'Lightweight unformatted text readable by any editor, terminal, script, or note app with zero overhead.' },
  md: { name: 'Markdown (MD)', standard: 'CommonMark / GFM', summary: 'Human-readable plain-text markup using # headings, lists, code blocks, and tables—ideal for Obsidian, Notion, GitHub, and LLM prompts.' },
  html: { name: 'HyperText Markup Language (HTML)', standard: 'WHATWG HTML', summary: 'Universal web document format rendered natively by all browsers with CSS typography and responsive layout.' },
  jpg: { name: 'JPEG Image (JPG)', standard: 'ISO/IEC 10918', summary: 'Widely supported lossy photo format balancing small file sizes with smooth photographic detail.' },
  jpeg: { name: 'JPEG Image (JPEG)', standard: 'ISO/IEC 10918', summary: 'Standard lossy raster image format accepted by virtually all cameras, web forms, and social platforms.' },
  png: { name: 'Portable Network Graphics (PNG)', standard: 'ISO/IEC 15948', summary: 'Lossless raster image format supporting sharp text/UI edges and full alpha-channel transparency.' },
  webp: { name: 'WebP Image', standard: 'Google VP8/VP8L', summary: 'Modern web image format offering 25–35% smaller files than JPG/PNG while supporting transparency.' },
  avif: { name: 'AV1 Image File Format (AVIF)', standard: 'AOMedia AV1', summary: 'Next-gen ultra-efficient image format delivering high visual quality at a fraction of legacy JPEG size.' },
  heic: { name: 'High Efficiency Image Container (HEIC)', standard: 'ISO/IEC 23008-12', summary: 'Apple default iPhone/iPad photo format using HEVC compression—compact on iOS, often unsupported on Windows or web portals.' },
  svg: { name: 'Scalable Vector Graphics (SVG)', standard: 'W3C XML Vector', summary: 'Resolution-independent XML vector format for logos, icons, and diagrams that scales cleanly to any size.' },
  ico: { name: 'Windows Icon (ICO)', standard: 'Microsoft Icon', summary: 'Multi-resolution icon container used for website favicons and Windows desktop application shortcuts.' },
  mp4: { name: 'MPEG-4 Video (MP4)', standard: 'ISO/IEC 14496-14', summary: 'Universal H.264/AAC video container compatible with browsers, phones, TVs, and editing software.' },
  mov: { name: 'Apple QuickTime Movie (MOV)', standard: 'QuickTime / MPEG-4', summary: 'Apple native camera and screen-recording container often larger and less web-compatible than MP4.' },
  webm: { name: 'WebM Video', standard: 'Matroska / VP9', summary: 'Open-source web video container optimized for HTML5 streaming and compact browser playback.' },
  mp3: { name: 'MPEG Audio Layer III (MP3)', standard: 'ISO/IEC 11172-3', summary: 'Universally compatible compressed audio format ideal for speech, podcasts, and portable music.' },
  wav: { name: 'Waveform Audio (WAV)', standard: 'RIFF PCM', summary: 'Uncompressed lossless studio audio format preserving every sample for editing and mastering.' },
  m4a: { name: 'MPEG-4 Audio (M4A)', standard: 'AAC / ALAC', summary: 'Apple/modern AAC audio container delivering better quality per kilobyte than legacy MP3.' },
  flac: { name: 'Free Lossless Audio Codec (FLAC)', standard: 'Xiph Lossless', summary: 'Open-source lossless audio format that shrinks WAV files ~40–50% with zero quality loss.' },
  gif: { name: 'Graphics Interchange Format (GIF)', standard: 'GIF89a', summary: 'Looping animated image format supported everywhere—chats, docs, and social posts—without a video player.' },
  json: { name: 'JavaScript Object Notation (JSON)', standard: 'RFC 8259', summary: 'Structured key-value and array data format used by REST APIs, configs, and web applications.' },
  csv: { name: 'Comma-Separated Values (CSV)', standard: 'RFC 4180', summary: 'Universal tabular plain-text format imported directly by Excel, Google Sheets, and SQL databases.' },
  yaml: { name: 'YAML Ain\'t Markup Language (YAML)', standard: 'YAML 1.2', summary: 'Clean indentation-based configuration format popular in Docker, Kubernetes, and CI/CD pipelines.' },
  yml: { name: 'YAML Configuration (YML)', standard: 'YAML 1.2', summary: 'Short-extension YAML configuration file used across GitHub Actions, DevOps, and cloud manifests.' },
};

/**
 * Allowed output targets per source extension.
 */
export const CONVERSION_MAP = {
  // Text & Office -> Server (LibreOffice)
  txt: ['pdf', 'docx', 'html'],
  doc: ['pdf', 'docx', 'txt', 'html'],
  docx: ['pdf', 'txt', 'html'],
  xls: ['pdf', 'xlsx', 'csv'],
  xlsx: ['pdf', 'csv'],
  ppt: ['pdf', 'pptx'],
  pptx: ['pdf'],

  // PDF -> Server (LibreOffice / Poppler / Ghostscript) + Browser Local tools
  pdf: ['docx', 'pptx', 'jpg', 'jpeg', 'png', 'txt', 'md', 'html', 'compress', 'protect', 'unlock'],

  // Browser-native standard images -> local Canvas (avif/ico run on server sharp)
  jpg: ['png', 'webp', 'avif', 'pdf', 'ico'],
  jpeg: ['png', 'webp', 'avif', 'pdf', 'ico'],
  png: ['jpg', 'webp', 'avif', 'pdf', 'ico'],
  webp: ['jpg', 'png', 'avif', 'pdf', 'ico'],
  svg: ['png', 'jpg', 'webp', 'avif', 'pdf'],
  ico: ['png', 'jpg', 'webp'],

  // Next-gen / Apple images -> Server (sharp + FFmpeg HEIC decode)
  heic: ['jpg', 'png', 'webp', 'pdf'],
  avif: ['jpg', 'png', 'webp', 'pdf'],

  // Audio / Video -> Server (FFmpeg)
  mp4: ['mp3', 'wav', 'flac', 'gif', 'webm'],
  mov: ['mp4', 'mp3', 'wav', 'gif'],
  webm: ['mp4', 'mp3', 'wav', 'gif'],
  mp3: ['wav', 'm4a', 'flac'],
  wav: ['mp3', 'm4a', 'flac'],
  m4a: ['mp3', 'wav', 'flac'],
  flac: ['mp3', 'wav', 'm4a'],
  gif: ['mp4', 'webp', 'png'],

  // Data / Dev
  json: ['csv', 'yaml', 'txt'],
  csv: ['json', 'yaml', 'xlsx'],
  yaml: ['json', 'csv'],
  yml: ['json', 'csv'],
  md: ['html', 'pdf', 'txt'],
  html: ['txt', 'pdf'],
};

const LOCAL_CANVAS_INPUTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const LOCAL_CANVAS_TARGETS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']);
export const LOCAL_PDF_TOOLS = new Set([
  'merge',
  'split',
  'rotate',
  'watermark',
  'pagenumbers',
  'sign',
  'crop',
  'organize',
]);

export function normalizeExt(extOrFilename) {
  const raw = String(extOrFilename || '').trim().toLowerCase();
  const dot = raw.lastIndexOf('.');
  const clean = (dot >= 0 ? raw.slice(dot + 1) : raw).replace(/[^a-z0-9]/g, '');
  return clean;
}

export function getTargetsFor(sourceExt) {
  const ext = normalizeExt(sourceExt);
  return CONVERSION_MAP[ext] || [];
}

export function isSupportedConversion(fromExt, toExt) {
  const from = normalizeExt(fromExt);
  const to = normalizeExt(toExt);
  if (from === 'pdf' && LOCAL_PDF_TOOLS.has(to)) return true;
  return Boolean(CONVERSION_MAP[from]?.includes(to));
}

export function getPreferredEngine(fromExt, toExt) {
  const from = normalizeExt(fromExt);
  const to = normalizeExt(toExt);
  if (from === 'pdf' && LOCAL_PDF_TOOLS.has(to)) return 'local';
  if (LOCAL_CANVAS_INPUTS.has(from) && LOCAL_CANVAS_TARGETS.has(to)) return 'local';
  if (from === 'csv' && (to === 'json' || to === 'yaml')) return 'local';
  if (from === 'html' && to === 'txt') return 'local';
  if (from === 'md' && (to === 'html' || to === 'txt')) return 'local';
  if (['json', 'yaml', 'yml'].includes(from)) return 'local';
  return 'server';
}

export const TOOL_CATEGORIES = [
  { id: 'popular', label: 'Popular' },
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize PDF' },
  { id: 'convert', label: 'Convert PDF' },
  { id: 'edit', label: 'Edit & Sign' },
  { id: 'security', label: 'Security' },
  { id: 'images', label: 'Images & HEIC' },
  { id: 'media', label: 'Video & Audio' },
  { id: 'data', label: 'Data & Text' },
];

export const FEATURED_TOOLS = [
  { slug: 'merge-pdf', href: '/merge-pdf', title: 'Merge PDF', desc: 'Combine PDFs in order right inside your browser.', category: 'organize', color: '#e11d48', iconKey: 'merge', engine: 'local', popular: true },
  { slug: 'split-pdf', href: '/split-pdf', title: 'Split PDF', desc: 'Extract page ranges or burst every page into PDFs.', category: 'organize', color: '#e11d48', iconKey: 'split', engine: 'local', popular: true },
  { slug: 'compress-pdf', href: '/compress-pdf', title: 'Compress PDF', desc: 'Shrink PDF file size while keeping crisp text and graphics.', category: 'optimize', color: '#10b981', iconKey: 'compress', engine: 'server', popular: true },
  { slug: 'pdf-to-docx', href: '/convert/pdf-to-docx', title: 'PDF to Word', desc: 'Convert PDF documents into editable DOCX files.', category: 'convert', color: '#2563eb', iconKey: 'word', engine: 'server', popular: true },
  { slug: 'pdf-to-pptx', href: '/convert/pdf-to-pptx', title: 'PDF to PowerPoint', desc: 'Turn PDF slides into editable PPTX presentations.', category: 'convert', color: '#ea580c', iconKey: 'slides', engine: 'server', popular: true },
  { slug: 'docx-to-pdf', href: '/convert/docx-to-pdf', title: 'Word to PDF', desc: 'Convert DOC and DOCX files to exact print-ready PDF.', category: 'convert', color: '#2563eb', iconKey: 'word', engine: 'server', popular: true },
  { slug: 'pptx-to-pdf', href: '/convert/pptx-to-pdf', title: 'PowerPoint to PDF', desc: 'Turn PPT and PPTX decks into shareable PDFs.', category: 'convert', color: '#ea580c', iconKey: 'slides', engine: 'server', popular: false },
  { slug: 'xlsx-to-pdf', href: '/convert/xlsx-to-pdf', title: 'Excel to PDF', desc: 'Convert XLS and XLSX sheets to clean PDF.', category: 'convert', color: '#16a34a', iconKey: 'sheet', engine: 'server', popular: true },
  { slug: 'pdf-to-jpg', href: '/convert/pdf-to-jpg', title: 'PDF to JPG', desc: 'Export every PDF page at 150 or 300 DPI HD.', category: 'convert', color: '#f59e0b', iconKey: 'image', engine: 'server', popular: true },
  { slug: 'jpg-to-pdf', href: '/convert/jpg-to-pdf', title: 'JPG to PDF', desc: 'Combine JPG/PNG images into A4, Letter, or Fit PDF.', category: 'convert', color: '#f59e0b', iconKey: 'image', engine: 'local', popular: true },
  { slug: 'sign-pdf', href: '/sign-pdf', title: 'Sign PDF', desc: 'Draw or type your signature and stamp it on any page.', category: 'edit', color: '#8b5cf6', iconKey: 'sign', engine: 'local', popular: true },
  { slug: 'watermark-pdf', href: '/watermark-pdf', title: 'Watermark PDF', desc: 'Stamp custom diagonal or flat text across every page.', category: 'edit', color: '#ec4899', iconKey: 'watermark', engine: 'local', popular: false },
  { slug: 'rotate-pdf', href: '/rotate-pdf', title: 'Rotate PDF', desc: 'Fix sideways scans 90°, 180°, or 270° losslessly.', category: 'organize', color: '#0ea5e9', iconKey: 'rotate', engine: 'local', popular: true },
  { slug: 'unlock-pdf', href: '/unlock-pdf', title: 'Unlock PDF', desc: 'Remove PDF password restrictions cleanly.', category: 'security', color: '#14b8a6', iconKey: 'unlock', engine: 'server', popular: true },
  { slug: 'protect-pdf', href: '/protect-pdf', title: 'Protect PDF', desc: 'Encrypt PDFs with a password to prevent unauthorized access.', category: 'security', color: '#4f46e5', iconKey: 'lock', engine: 'server', popular: true },
  { slug: 'organize-pdf', href: '/organize-pdf', title: 'Organize PDF', desc: 'Reorder, duplicate, or drop specific PDF pages locally.', category: 'organize', color: '#e11d48', iconKey: 'organize', engine: 'local', popular: false },
  { slug: 'page-numbers', href: '/page-numbers', title: 'Page Numbers', desc: 'Add clean page numbers at top or bottom corners locally.', category: 'edit', color: '#a855f7', iconKey: 'hash', engine: 'local', popular: false },
  { slug: 'crop-pdf', href: '/crop-pdf', title: 'Crop PDF', desc: 'Trim extra white margins from all PDF pages locally.', category: 'edit', color: '#f97316', iconKey: 'crop', engine: 'local', popular: false },
  { slug: 'pdf-to-md', href: '/convert/pdf-to-md', title: 'PDF to Markdown', desc: 'Turn PDFs into clean Markdown ready for docs and LLMs.', category: 'convert', color: '#64748b', iconKey: 'markdown', engine: 'server', popular: false },

  // Images & HEIC
  { slug: 'heic-to-jpg', href: '/convert/heic-to-jpg', title: 'HEIC to JPG', desc: 'Convert Apple iPhone HEIC photos to universal JPG.', category: 'images', color: '#06b6d4', iconKey: 'phone', engine: 'server', popular: true },
  { slug: 'webp-to-png', href: '/convert/webp-to-png', title: 'WEBP to PNG', desc: 'Convert web images to lossless PNG inside your browser.', category: 'images', color: '#0ea5e9', iconKey: 'image', engine: 'local', popular: false },
  { slug: 'webp-to-jpg', href: '/convert/webp-to-jpg', title: 'WEBP to JPG', desc: 'Fix rejected .webp downloads in milliseconds locally.', category: 'images', color: '#f59e0b', iconKey: 'image', engine: 'local', popular: false },
  { slug: 'png-to-ico', href: '/convert/png-to-ico', title: 'PNG to ICO', desc: 'Create crisp 256px Windows & browser favicons.', category: 'images', color: '#6366f1', iconKey: 'image', engine: 'server', popular: false },

  // Video & Audio
  { slug: 'mp4-to-mp3', href: '/convert/mp4-to-mp3', title: 'MP4 to MP3', desc: 'Extract crisp 192kbps audio from video clips.', category: 'media', color: '#d946ef', iconKey: 'audio', engine: 'server', popular: true },
  { slug: 'mp4-to-gif', href: '/convert/mp4-to-gif', title: 'MP4 to GIF', desc: 'Turn short clips into palette-optimized looping GIFs.', category: 'media', color: '#ec4899', iconKey: 'video', engine: 'server', popular: false },
  { slug: 'mov-to-mp4', href: '/convert/mov-to-mp4', title: 'MOV to MP4', desc: 'Convert iPhone QuickTime videos to universal MP4.', category: 'media', color: '#8b5cf6', iconKey: 'video', engine: 'server', popular: false },
  { slug: 'flac-to-mp3', href: '/convert/flac-to-mp3', title: 'FLAC to MP3', desc: 'Convert lossless FLAC audio to portable MP3.', category: 'media', color: '#06b6d4', iconKey: 'audio', engine: 'server', popular: false },

  // Data & Text
  { slug: 'txt-to-pdf', href: '/convert/txt-to-pdf', title: 'TXT to PDF', desc: 'Turn plain text notes and logs into clean PDFs.', category: 'data', color: '#4f46e5', iconKey: 'text', engine: 'server', popular: false },
  { slug: 'txt-to-docx', href: '/convert/txt-to-docx', title: 'TXT to DOCX', desc: 'Convert plain .txt notes into formatted Word files.', category: 'data', color: '#2563eb', iconKey: 'word', engine: 'server', popular: false },
  { slug: 'json-to-csv', href: '/convert/json-to-csv', title: 'JSON to CSV', desc: 'Flatten JSON arrays into Excel-ready CSV locally.', category: 'data', color: '#16a34a', iconKey: 'data', engine: 'local', popular: false },
  { slug: 'csv-to-json', href: '/convert/csv-to-json', title: 'CSV to JSON', desc: 'Parse CSV tables into clean JSON inside browser.', category: 'data', color: '#0ea5e9', iconKey: 'data', engine: 'local', popular: false },
  { slug: 'md-to-pdf', href: '/convert/md-to-pdf', title: 'Markdown to PDF', desc: 'Render styled Markdown docs into clean PDFs.', category: 'data', color: '#64748b', iconKey: 'markdown', engine: 'server', popular: false },
];

const PAIR_OVERRIDES = {
  'pdf-to-docx': {
    title: 'PDF to Word (DOCX) Converter — Free & Clean | AnyToMarkdown',
    h1: 'Convert PDF to Editable Word (DOCX)',
    subtitle: 'Turn PDF documents into editable Microsoft Word DOCX files with zero watermarks and 15-minute auto-delete.',
    hook: 'Great for editing resumes, contracts, and forms without retyping.',
  },
  'pdf-to-pptx': {
    title: 'PDF to PowerPoint (PPTX) Converter — Editable Slides | AnyToMarkdown',
    h1: 'Convert PDF to PowerPoint (PPTX)',
    subtitle: 'Turn PDF slide decks into editable PowerPoint presentations cleanly.',
    hook: 'Zero watermarks, auto-deleted in 15 minutes.',
  },
  'pdf-to-md': {
    title: 'PDF to Markdown (MD) Converter — Ready for Notes & LLMs | AnyToMarkdown',
    h1: 'Convert PDF to Clean Markdown',
    subtitle: 'Extract structured headings, lists, and page breaks into lightweight .md files.',
    hook: 'Built for Obsidian, Notion, docs, and AI prompts.',
  },
  'txt-to-pdf': {
    title: 'TXT to PDF Converter — Clean Print-Ready PDF | AnyToMarkdown',
    h1: 'Convert TXT to PDF Instantly',
    subtitle: 'Turn plain text files, notes, and logs into clean, shareable PDF documents in seconds.',
    hook: 'Zero signup, zero watermarks, batch ZIP ready.',
  },
  'txt-to-docx': {
    title: 'TXT to DOCX Converter — Plain Text to Word | AnyToMarkdown',
    h1: 'Convert TXT to Word (DOCX)',
    subtitle: 'Convert plain .txt notes into formatted Microsoft Word .docx documents in one click.',
    hook: 'Works with single or batch text files.',
  },
  'doc-to-pdf': {
    title: 'DOC to PDF Converter — Free, Exact Formatting, Zero Watermarks',
    h1: 'Convert DOC to PDF Instantly',
    subtitle: 'Preserve Word fonts, tables, and margins with clean LibreOffice rendering. Auto-deleted in 15 minutes.',
    hook: 'Ideal for resumes, contracts, and university submissions.',
  },
  'docx-to-pdf': {
    title: 'DOCX to PDF Converter — Fast & Watermark-Free',
    h1: 'Convert DOCX to PDF in Seconds',
    subtitle: 'Turn Microsoft Word documents into crisp, print-ready PDFs with zero watermarks or signup.',
    hook: 'Supports batch upload up to 50 files and instant ZIP download.',
  },
  'jpg-to-jpeg': {
    title: 'JPG to JPEG Converter — 100% Private Browser Conversion',
    h1: 'Convert JPG to JPEG Instantly',
    subtitle: 'Fix strict portal file-extension checks right inside your browser. Zero upload, instant download.',
    hook: '100% on-device — your photos never leave your phone or PC.',
  },
  'jpg-to-pdf': {
    title: 'JPG to PDF Converter — Combine Images into A4 or Letter PDF',
    h1: 'Convert JPG Images to PDF Locally',
    subtitle: 'Convert one or multiple JPG/PNG photos into a single A4, US Letter, or Fit PDF right inside your browser.',
    hook: '100% on-device — adjust page size and margins before export.',
  },
  'heic-to-jpg': {
    title: 'HEIC to JPG Converter — Fix iPhone Photo Uploads Fast',
    h1: 'Convert iPhone HEIC to JPG',
    subtitle: 'Turn Apple HEIC/HEIF photos into universally accepted JPGs in one click, singly or in bulk.',
    hook: 'Built for portals, Windows PCs, and e-commerce listings.',
  },
  'webp-to-png': {
    title: 'WEBP to PNG Converter — Instant On-Device Quality',
    h1: 'Convert WEBP to PNG Locally',
    subtitle: 'Convert web images to lossless PNG inside your browser without uploading a single byte.',
    hook: 'Keeps transparency intact with zero quality drop.',
  },
  'webp-to-jpg': {
    title: 'WEBP to JPG Converter — Fast Batch Browser Tool',
    h1: 'Convert WEBP to JPG in One Click',
    subtitle: 'Fix rejected .webp downloads in milliseconds directly in your browser with quality control.',
    hook: 'Drag 20+ images at once and grab a single clean ZIP.',
  },
  'pdf-to-jpg': {
    title: 'PDF to JPG Converter — High-DPI Page Export',
    h1: 'Convert PDF Pages to JPG',
    subtitle: 'Render every PDF page at 150 or 300 DPI as a sharp JPG image ready for slides or print.',
    hook: 'Exports multi-page PDFs into a neat ZIP archive automatically.',
  },
  'mp4-to-mp3': {
    title: 'MP4 to MP3 Converter — Extract Clean Audio Fast',
    h1: 'Extract MP3 Audio from MP4 Video',
    subtitle: 'Pull crisp 192kbps MP3 audio from any MP4, MOV, or WEBM clip in seconds.',
    hook: 'Great for podcasts, lectures, and Reel voiceovers.',
  },
  'mp4-to-gif': {
    title: 'MP4 to GIF Converter — Smooth Looping Clips',
    h1: 'Convert MP4 Video to Smooth GIF',
    subtitle: 'Turn short clips into lightweight, shareable palette-optimized GIFs.',
    hook: 'Optimized color palette keeps file sizes sharp and small.',
  },
  'merge-pdf': {
    title: 'Merge PDF Files Online — 100% Private In-Browser',
    h1: 'Merge Multiple PDFs Locally',
    subtitle: 'Combine contracts, receipts, and slides directly in your browser. Nothing is uploaded.',
    hook: 'Zero server queue — merges instantly on your device.',
  },
  'split-pdf': {
    title: 'Split PDF Pages Online — 100% Private In-Browser',
    h1: 'Split or Extract PDF Pages Locally',
    subtitle: 'Extract specific pages (like 1-3, 5) or burst every page into individual PDFs right inside your browser.',
    hook: '100% on-device — your PDF never leaves your browser.',
  },
  'rotate-pdf': {
    title: 'Rotate PDF Pages Online — 100% Private In-Browser',
    h1: 'Rotate PDF Pages (90° / 180° / 270°)',
    subtitle: 'Fix sideways scans and upside-down documents instantly in browser memory with zero upload.',
    hook: 'Supports single or batch PDF rotation with instant download.',
  },
  'compress-pdf': {
    title: 'Compress PDF Online — Reduce File Size Free',
    h1: 'Compress PDF File Size',
    subtitle: 'Shrink bulky PDFs using Ghostscript optimization while keeping text sharp. Auto-deleted in 15 minutes.',
    hook: 'Choose Recommended, Extreme (smallest email size), or High Quality.',
  },
  'protect-pdf': {
    title: 'Protect PDF with Password — 128-Bit Encryption',
    h1: 'Password-Protect Any PDF',
    subtitle: 'Encrypt sensitive PDF contracts, IDs, and reports with a password before sharing.',
    hook: 'Files process in a zero-network sandbox and auto-delete in 15 minutes.',
  },
  'unlock-pdf': {
    title: 'Unlock PDF — Remove PDF Password Security',
    h1: 'Unlock Password-Protected PDF',
    subtitle: 'Strip known password locks and print/copy restrictions so you can edit or archive freely.',
    hook: 'Enter the document password (or leave blank for owner-only locks).',
  },
  'watermark-pdf': {
    title: 'Watermark PDF Online — 100% Private In-Browser',
    h1: 'Add Text Watermark to PDF Locally',
    subtitle: 'Stamp CONFIDENTIAL, DRAFT, or custom branding across every PDF page right inside your browser.',
    hook: '100% on-device — adjust text, opacity, and diagonal angle.',
  },
  'page-numbers': {
    title: 'Add Page Numbers to PDF — 100% Private In-Browser',
    h1: 'Add Page Numbers to PDF Locally',
    subtitle: 'Stamp clean 1 / N or Page 1 of N numbering at bottom or top corners inside your browser.',
    hook: 'Zero upload — updates PDFs instantaneously.',
  },
  'sign-pdf': {
    title: 'Sign PDF Online — Draw or Type Signature Locally',
    h1: 'Sign PDF Documents in Browser',
    subtitle: 'Draw your handwritten signature or type it cleanly, then place it on the last, first, or all pages.',
    hook: '100% private — your contracts and signature never leave your device.',
  },
  'crop-pdf': {
    title: 'Crop PDF Margins Online — 100% Private In-Browser',
    h1: 'Crop Margins from PDF Pages',
    subtitle: 'Trim excess whitespace from top, right, bottom, and left edges directly in your browser.',
    hook: 'Great for slides, e-readers, and scanned receipts.',
  },
  'organize-pdf': {
    title: 'Organize & Reorder PDF Pages — 100% Private In-Browser',
    h1: 'Reorder or Delete PDF Pages Locally',
    subtitle: 'Rearrange page sequence (e.g. 3, 1, 2) or omit unwanted pages in one click inside your browser.',
    hook: 'Zero upload — creates a clean reordered PDF instantaneously.',
  },
};

const POPULAR_PAIRS = [
  // Documents & Text
  ['pdf', 'docx'],
  ['pdf', 'pptx'],
  ['pdf', 'jpg'],
  ['pdf', 'png'],
  ['pdf', 'txt'],
  ['pdf', 'md'],
  ['pdf', 'html'],
  ['doc', 'pdf'],
  ['doc', 'docx'],
  ['docx', 'pdf'],
  ['txt', 'pdf'],
  ['txt', 'docx'],
  ['txt', 'html'],
  ['xls', 'xlsx'],
  ['xlsx', 'pdf'],
  ['ppt', 'pptx'],
  ['pptx', 'pdf'],
  ['md', 'pdf'],

  // Images
  ['jpg', 'png'],
  ['png', 'jpg'],
  ['png', 'webp'],
  ['webp', 'png'],
  ['webp', 'jpg'],
  ['jpg', 'webp'],
  ['jpg', 'avif'],
  ['png', 'avif'],
  ['webp', 'avif'],
  ['jpg', 'pdf'],
  ['png', 'pdf'],
  ['png', 'ico'],
  ['ico', 'png'],
  ['ico', 'jpg'],
  ['heic', 'jpg'],
  ['heic', 'png'],
  ['heic', 'pdf'],
  ['avif', 'jpg'],
  ['avif', 'png'],
  ['svg', 'png'],

  // Video & Audio
  ['mp4', 'mp3'],
  ['mp4', 'gif'],
  ['mp4', 'wav'],
  ['mov', 'mp4'],
  ['mov', 'mp3'],
  ['webm', 'mp4'],
  ['mp3', 'wav'],
  ['mp3', 'flac'],
  ['wav', 'mp3'],
  ['wav', 'flac'],
  ['m4a', 'mp3'],
  ['flac', 'mp3'],
  ['flac', 'wav'],
  ['gif', 'mp4'],

  // Data / Dev
  ['json', 'csv'],
  ['csv', 'json'],
  ['json', 'yaml'],
  ['yaml', 'json'],
  ['md', 'html'],
];

export const SPECIAL_TOOL_ROUTES = [
  // Local browser PDF tools
  { slug: 'merge-pdf', to: 'merge', mode: 'merge-pdf', engine: 'local', label: 'Merged PDF', q1: 'Does Merge PDF upload my documents?', a1: 'No. AnyToMarkdown merges PDFs right inside your browser using pdf-lib so sensitive documents stay on your device.' },
  { slug: 'split-pdf', to: 'split', mode: 'split-pdf', engine: 'local', label: 'Split PDFs', q1: 'Can I extract specific page ranges like 1-3, 5?', a1: 'Yes. Enter any page range (e.g. 1-3, 5) to extract a single PDF, or leave blank to split every page into individual PDFs.' },
  { slug: 'rotate-pdf', to: 'rotate', mode: 'rotate-pdf', engine: 'local', label: 'Rotated PDF', q1: 'Does rotating reduce PDF quality?', a1: 'No. AnyToMarkdown updates native PDF page rotation metadata losslessly inside your browser.' },
  { slug: 'watermark-pdf', to: 'watermark', mode: 'watermark-pdf', engine: 'local', label: 'Watermarked PDF', q1: 'Are watermarks applied locally?', a1: 'Yes. Text watermarks render directly inside your browser with zero file upload.' },
  { slug: 'page-numbers', to: 'pagenumbers', mode: 'page-numbers', engine: 'local', label: 'Numbered PDF', q1: 'Can I choose page number corner and format?', a1: 'Yes. Pick bottom or top corners and 1 / N, 1, or Page 1 of N format.' },
  { slug: 'sign-pdf', to: 'sign', mode: 'sign-pdf', engine: 'local', label: 'Signed PDF', q1: 'Is my signature uploaded to a server?', a1: 'Never. Drawn or typed signatures are stamped into the PDF inside browser memory.' },
  { slug: 'crop-pdf', to: 'crop', mode: 'crop-pdf', engine: 'local', label: 'Cropped PDF', q1: 'How does PDF cropping work?', a1: 'AnyToMarkdown trims page margins by adjusting the PDF CropBox locally on every page.' },
  { slug: 'organize-pdf', to: 'organize', mode: 'organize-pdf', engine: 'local', label: 'Organized PDF', q1: 'How do I reorder or delete pages?', a1: 'Enter the page order you want (e.g. 3, 1, 2) and omitted pages are removed automatically.' },

  // Server PDF tools
  { slug: 'compress-pdf', to: 'compress', mode: 'compress-pdf', engine: 'server', label: 'Compressed PDF', q1: 'How much smaller will my PDF get?', a1: 'Ghostscript optimizes images and fonts with Extreme, Recommended, or High Quality presets.' },
  { slug: 'protect-pdf', to: 'protect', mode: 'protect-pdf', engine: 'server', label: 'Protected PDF', q1: 'Does AnyToMarkdown store my PDF password?', a1: 'Never. Passwords pass only to the isolated encryption process and files auto-delete in 15 minutes.' },
  { slug: 'unlock-pdf', to: 'unlock', mode: 'unlock-pdf', engine: 'server', label: 'Unlocked PDF', q1: 'Can AnyToMarkdown remove owner-only print restrictions?', a1: 'Yes. Leave password blank for owner-only restrictions, or enter the open password to strip encryption.' },
];

export function buildPairTechnicalGuide(pair) {
  if (!pair) return null;
  if (pair.mode !== 'convert') {
    const isLocal = pair.engine === 'local';
    return {
      isSpecialTool: true,
      engineSummary: isLocal
        ? 'Runs 100% locally in your browser using pdf-lib. Documents stay in client memory and never touch AnyToMarkdown servers.'
        : 'Runs in a network-isolated server sandbox (Ghostscript / qpdf) with zero outbound access and automatic 15-minute deletion.',
      fromDetail: FORMAT_DETAILS.pdf,
      toDetail: null,
      tips: [
        'Supports batch selection or drag-and-drop directly from your desktop.',
        isLocal ? 'No daily file limit—local PDF tools are unlimited forever.' : 'Use Delete Now on the receipt to purge your output immediately instead of waiting 15 minutes.',
        'Outputs clean PDFs with zero added watermarks or branding.',
      ],
    };
  }

  const from = pair.from;
  const to = pair.to;
  const fromDetail = FORMAT_DETAILS[from] || { name: from.toUpperCase(), standard: '', summary: `${from.toUpperCase()} source file.` };
  const toDetail = FORMAT_DETAILS[to] || { name: to.toUpperCase(), standard: '', summary: `${to.toUpperCase()} target file.` };

  let engineSummary;
  if (pair.engine === 'local') {
    if (from === 'csv' || from === 'json' || from === 'yaml' || from === 'yml' || from === 'md' || from === 'html') {
      engineSummary = `Parsed and serialized 100% inside your browser (zero upload) with UTF-8 preservation.`;
    } else if (to === 'pdf') {
      engineSummary = `Assembled 100% on-device using pdf-lib with your chosen page size (Fit, A4, or US Letter) and margin.`;
    } else {
      engineSummary = `Decoded and re-encoded 100% locally via HTML5 Canvas with adjustable quality—zero upload wait.`;
    }
  } else if (from === 'pdf' && (to === 'docx' || to === 'pptx')) {
    engineSummary = `Uses PyMuPDF layout extraction to preserve graphics and place editable text boxes in ${to.toUpperCase()} without watermarks.`;
  } else if (from === 'pdf' && to === 'md') {
    engineSummary = `Extracts headings, lists, paragraphs, and page structure into clean Markdown ready for Obsidian, Notion, and AI workflows.`;
  } else if (from === 'pdf' && (to === 'jpg' || to === 'jpeg' || to === 'png')) {
    engineSummary = `Renders each PDF page at your selected 150 DPI or 300 DPI resolution using Poppler in an isolated sandbox.`;
  } else if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'html'].includes(from)) {
    engineSummary = `Rendered via headless LibreOffice with UTF-8 encoding in a network-isolated container; deleted within 15 minutes.`;
  } else if (['mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a', 'flac', 'gif'].includes(from)) {
    engineSummary = `Transcoded via FFmpeg in a zero-network sandbox with faststart streaming / palette optimization.`;
  } else {
    engineSummary = `Processed via Sharp (libvips) in an isolated server directory with transparent-to-white flattening for JPG outputs.`;
  }

  return {
    isSpecialTool: false,
    engineSummary,
    fromDetail,
    toDetail,
    tips: [
      `Converts ${from.toUpperCase()} (${fromDetail.standard}) cleanly to ${to.toUpperCase()} (${toDetail.standard}).`,
      pair.engine === 'local'
        ? 'Your files never leave your browser—ideal for private contracts, IDs, and internal data.'
        : 'All cloud inputs are deleted right after conversion and outputs auto-purge in 15 minutes.',
      'Drop multiple files at once to download them individually or bundled in a single ZIP archive.',
    ],
  };
}

export function buildSeoPairs() {
  const pairs = POPULAR_PAIRS.map(([from, to]) => {
    const slug = `${from}-to-${to}`;
    const FROM = from.toUpperCase();
    const TO = to.toUpperCase();
    const engine = getPreferredEngine(from, to);
    const custom = PAIR_OVERRIDES[slug] || {};
    const fromDet = FORMAT_DETAILS[from];
    const toDet = FORMAT_DETAILS[to];
    return {
      slug,
      from,
      to,
      mode: 'convert',
      engine,
      title: custom.title || `${FROM} to ${TO} Converter — Fast, Free & Clean | AnyToMarkdown`,
      h1: custom.h1 || `Convert ${FROM} to ${TO}`,
      subtitle:
        custom.subtitle ||
        (engine === 'local'
          ? `Convert ${fromDet?.name || FROM} to ${toDet?.name || TO} directly in your browser — 100% private, zero upload wait.`
          : `Convert ${fromDet?.name || FROM} to ${toDet?.name || TO} cleanly in seconds with zero watermarks and 15-minute auto-delete.`),
      hook:
        custom.hook ||
        (engine === 'local'
          ? `Runs 100% locally on your device—turn ${FROM} into ${TO} with batch ZIP support.`
          : `Clean ${TO} output with zero watermarks and instant download.`),
      faqs: [
        {
          q: `Why convert ${FROM} to ${TO}?`,
          a: `${fromDet?.summary || FROM} Converting to ${TO} gives you: ${toDet?.summary || TO}`,
        },
        {
          q: `Is converting ${FROM} to ${TO} free and private on AnyToMarkdown?`,
          a:
            engine === 'local'
              ? `Yes. ${FROM} to ${TO} runs 100% locally inside your browser with unlimited conversions—your files never leave your device.`
              : `Yes. AnyToMarkdown includes free daily ${FROM} to ${TO} conversions with zero watermarks. Uploaded files auto-delete within 15 minutes (or immediately via Delete Now).`,
        },
        {
          q: `Can I batch convert multiple ${FROM} files to ${TO}?`,
          a: `Yes. Drop multiple .${from} files at once and download each .${to} output individually or as one ZIP.`,
        },
      ],
    };
  });

  for (const t of SPECIAL_TOOL_ROUTES) {
    const custom = PAIR_OVERRIDES[t.slug];
    pairs.push({
      slug: t.slug,
      from: 'pdf',
      to: t.to,
      mode: t.mode,
      label: t.label,
      engine: t.engine,
      title: `${custom.title} | AnyToMarkdown`,
      h1: custom.h1,
      subtitle: custom.subtitle,
      hook: custom.hook,
      faqs: [
        { q: t.q1, a: t.a1 },
        {
          q: 'Is there any watermark added?',
          a: 'Never. Every output PDF is clean and ready to use.',
        },
      ],
    });
  }

  return pairs;
}

export const SEO_PAIRS = buildSeoPairs();
export const SEO_PAIR_MAP = new Map(SEO_PAIRS.map((p) => [p.slug, p]));
