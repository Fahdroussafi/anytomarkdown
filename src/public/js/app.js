import {
  canRunLocally,
  convertFileLocal,
  createZipBlob,
  cropPdfLocal,
  imagesToSinglePdfLocal,
  mergePdfsLocal,
  organizePdfLocal,
  pageNumbersPdfLocal,
  rotatePdfLocal,
  signPdfLocal,
  splitPdfLocal,
  watermarkPdfLocal,
} from './local-engine.js';

const boot = JSON.parse(document.getElementById('flipkit-boot')?.textContent || '{}');
const conversionMap = boot.conversionMap || {};
const preset = boot.preset || null;
const seoIndex = boot.seoIndex || [];

const el = {
  dropAlert: document.getElementById('drop-alert'),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('file-input'),
  workspace: document.getElementById('workspace'),
  fileList: document.getElementById('file-list'),
  queueCount: document.getElementById('queue-count'),
  queueSize: document.getElementById('queue-size'),
  engineIndicator: document.getElementById('engine-indicator'),
  targetSelect: document.getElementById('target-select'),
  targetPills: document.getElementById('target-pills'),
  qualityWrap: document.getElementById('quality-wrap'),
  qualitySlider: document.getElementById('quality-slider'),
  qualityVal: document.getElementById('quality-val'),
  dpiWrap: document.getElementById('dpi-wrap'),
  pdfDpi: document.getElementById('pdf-dpi'),
  imgpdfWrap: document.getElementById('imgpdf-wrap'),
  imgpdfSize: document.getElementById('imgpdf-size'),
  imgpdfMargin: document.getElementById('imgpdf-margin'),
  imgpdfCombineWrap: document.getElementById('imgpdf-combine-wrap'),
  imgpdfCombine: document.getElementById('imgpdf-combine'),
  compressWrap: document.getElementById('compress-wrap'),
  compressLevel: document.getElementById('compress-level'),
  passwordWrap: document.getElementById('password-wrap'),
  pdfPassword: document.getElementById('pdf-password'),
  splitWrap: document.getElementById('split-wrap'),
  splitRange: document.getElementById('split-range'),
  organizeWrap: document.getElementById('organize-wrap'),
  organizeOrder: document.getElementById('organize-order'),
  rotateWrap: document.getElementById('rotate-wrap'),
  rotateAngle: document.getElementById('rotate-angle'),
  watermarkWrap: document.getElementById('watermark-wrap'),
  wmText: document.getElementById('wm-text'),
  wmOpacity: document.getElementById('wm-opacity'),
  wmOpVal: document.getElementById('wm-op-val'),
  wmAngle: document.getElementById('wm-angle'),
  pagenumWrap: document.getElementById('pagenum-wrap'),
  pnPos: document.getElementById('pn-pos'),
  pnFmt: document.getElementById('pn-fmt'),
  cropWrap: document.getElementById('crop-wrap'),
  cropTop: document.getElementById('crop-top'),
  cropRight: document.getElementById('crop-right'),
  cropBottom: document.getElementById('crop-bottom'),
  cropLeft: document.getElementById('crop-left'),
  signWrap: document.getElementById('sign-wrap'),
  signCanvas: document.getElementById('sign-canvas'),
  signTyped: document.getElementById('sign-typed'),
  signPage: document.getElementById('sign-page'),
  signPos: document.getElementById('sign-pos'),
  signClearBtn: document.getElementById('sign-clear-btn'),
  convertBtn: document.getElementById('convert-btn'),
  addMoreBtn: document.getElementById('add-more-btn'),
  clearBtn: document.getElementById('clear-btn'),
  receipt: document.getElementById('receipt'),
  receiptBadge: document.getElementById('receipt-badge'),
  receiptHeadline: document.getElementById('receipt-headline'),
  receiptSub: document.getElementById('receipt-sub'),
  resultList: document.getElementById('result-list'),
  downloadZipBtn: document.getElementById('download-zip-btn'),
  resetBtn: document.getElementById('reset-btn'),
  quotaPill: document.getElementById('quota-pill'),
  liveStats: document.getElementById('live-stats'),
  toolSearch: document.getElementById('tool-search'),
  searchPairsWrap: document.getElementById('search-pairs-wrap'),
  searchPairsResults: document.getElementById('search-pairs-results'),
  searchEmpty: document.getElementById('search-empty'),
  themeToggle: document.getElementById('theme-toggle'),
  pricingDialog: document.getElementById('pricing-dialog'),
  waitlistForm: document.getElementById('waitlist-form'),
  waitlistEmail: document.getElementById('waitlist-email'),
  waitlistMsg: document.getElementById('waitlist-msg'),
};

const state = {
  queue: [],
  target: preset?.to || '',
  results: [],
  busy: false,
  hasDrawnSignature: false,
  activeCategory: 'popular',
};

const LOCAL_IMG_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const PDF_ACTION_SET = new Set([
  'merge',
  'split',
  'rotate',
  'compress',
  'protect',
  'unlock',
  'watermark',
  'pagenumbers',
  'sign',
  'crop',
  'organize',
]);

const TARGET_LABELS = {
  merge: 'Merge PDF',
  split: 'Split PDF',
  rotate: 'Rotate PDF',
  compress: 'Compress PDF',
  protect: 'Protect PDF',
  unlock: 'Unlock PDF',
  watermark: 'Watermark PDF',
  pagenumbers: 'Page Numbers',
  sign: 'Sign PDF',
  crop: 'Crop PDF',
  organize: 'Organize PDF',
};

function getExt(name) {
  const i = String(name || '').lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
}

function fmtBytes(b) {
  if (!b || b < 1024) return `${b || 0} B`;
  const u = ['KB', 'MB', 'GB'];
  let v = b / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 10 ? 1 : 2)} ${u[i]}`;
}

function revokeResults() {
  for (const r of state.results) {
    if (r.objectUrl) URL.revokeObjectURL(r.objectUrl);
  }
  state.results = [];
}

function getCommonTargets() {
  if (!state.queue.length) return [];
  const allPdf = state.queue.every((q) => q.ext === 'pdf');
  const lists = state.queue.map((q) => conversionMap[q.ext] || []);
  let common = lists[0] ? [...lists[0]] : [];
  for (let i = 1; i < lists.length; i += 1) {
    common = common.filter((t) => lists[i].includes(t));
  }
  if (allPdf) {
    const pdfExtras = ['split', 'rotate', 'watermark', 'pagenumbers', 'sign', 'crop', 'organize'];
    for (const tool of pdfExtras) common.push(tool);
    if (state.queue.length >= 2 || preset?.mode === 'merge-pdf') common.unshift('merge');
  }
  return [...new Set(common)];
}

function showDropAlert(message) {
  if (!el.dropAlert) return;
  if (!message) {
    el.dropAlert.textContent = '';
    el.dropAlert.classList.add('hidden');
    return;
  }
  el.dropAlert.textContent = message;
  el.dropAlert.classList.remove('hidden');
}

function getAllowedExts() {
  if (preset?.from) return [preset.from];
  if (!state.queue.length) return null;
  const firstExt = state.queue[0].ext;
  const firstCat = boot.formatMeta?.[firstExt]?.category;
  if (firstCat === 'image' && LOCAL_IMG_EXTS.has(firstExt)) {
    return ['jpg', 'jpeg', 'png', 'webp'];
  }
  return [firstExt];
}

function syncFileInputAccept() {
  if (!el.fileInput) return;
  const allowed = getAllowedExts();
  if (allowed) {
    el.fileInput.accept =
      allowed.length === 1 && allowed[0] === 'pdf'
        ? '.pdf,application/pdf'
        : allowed.map((ext) => `.${ext}`).join(',');
    return;
  }
  el.fileInput.accept = Object.keys(conversionMap).map((ext) => `.${ext}`).join(',');
}

function buildSignatureDataUrl() {
  if (state.hasDrawnSignature && el.signCanvas) {
    return el.signCanvas.toDataURL('image/png');
  }
  const typed = (el.signTyped?.value || '').trim();
  if (!typed) return '';
  const tmp = document.createElement('canvas');
  tmp.width = 420;
  tmp.height = 110;
  const ctx = tmp.getContext('2d');
  ctx.clearRect(0, 0, tmp.width, tmp.height);
  ctx.font = 'italic 44px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'middle';
  ctx.fillText(typed, 18, 56, 384);
  return tmp.toDataURL('image/png');
}

function renderTargetControls(targets) {
  if (el.targetSelect) {
    el.targetSelect.innerHTML = '';
    if (!targets.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No shared output format';
      el.targetSelect.appendChild(opt);
      el.targetSelect.disabled = true;
    } else {
      el.targetSelect.disabled = false;
      const formatTargets = targets.filter((t) => !PDF_ACTION_SET.has(t));
      const toolTargets = targets.filter((t) => PDF_ACTION_SET.has(t));

      const appendGroup = (label, items) => {
        if (!items.length) return;
        const grp = document.createElement('optgroup');
        grp.label = label;
        for (const t of items) {
          const opt = document.createElement('option');
          opt.value = t;
          opt.textContent = TARGET_LABELS[t] || `Convert to ${t.toUpperCase()}`;
          if (state.target === t) opt.selected = true;
          grp.appendChild(opt);
        }
        el.targetSelect.appendChild(grp);
      };

      appendGroup('Convert Format', formatTargets);
      appendGroup('PDF Tools', toolTargets);
      el.targetSelect.value = state.target;
    }
  }

  if (el.targetPills) {
    el.targetPills.innerHTML = '';
    if (!targets.length) {
      const warn = document.createElement('span');
      warn.className = 'pill pill-warn';
      warn.textContent = 'Mix has no shared output format — convert one type at a time';
      el.targetPills.appendChild(warn);
      el.targetPills.classList.remove('hidden');
    } else if (preset?.to || targets.length > 6) {
      // Hide pill wall on dedicated pages or large sets; dropdown keeps UI clean
      const quick = targets.slice(0, 5);
      if (preset?.to && !quick.includes(preset.to)) quick.unshift(preset.to);
      el.targetPills.classList.toggle('hidden', Boolean(preset?.to));
      if (!preset?.to) {
        for (const t of quick) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `target-pill${state.target === t ? ' active' : ''}`;
          btn.textContent = TARGET_LABELS[t] || t;
          btn.addEventListener('click', () => {
            state.target = t;
            renderWorkspace();
          });
          el.targetPills.appendChild(btn);
        }
      }
    } else {
      el.targetPills.classList.remove('hidden');
      for (const t of targets) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `target-pill${state.target === t ? ' active' : ''}`;
        btn.textContent = TARGET_LABELS[t] || t;
        btn.addEventListener('click', () => {
          state.target = t;
          renderWorkspace();
        });
        el.targetPills.appendChild(btn);
      }
    }
  }
}

function renderWorkspace() {
  if (!el.workspace) return;
  syncFileInputAccept();
  const hasFiles = state.queue.length > 0;
  el.workspace.classList.toggle('hidden', !hasFiles);
  el.dropzone.classList.toggle('hidden', hasFiles);
  if (!hasFiles) return;

  const totalBytes = state.queue.reduce((acc, q) => acc + q.file.size, 0);
  el.queueCount.textContent = `${state.queue.length} ${state.queue.length === 1 ? 'file' : 'files'}`;
  el.queueSize.textContent = fmtBytes(totalBytes);

  const targets = getCommonTargets();
  if (!targets.includes(state.target)) {
    state.target = targets[0] || '';
  }

  const allLocal = state.target && state.queue.every((q) => canRunLocally(q.ext, state.target));
  el.engineIndicator.className = `pill ${allLocal ? 'pill-local' : 'pill-accent'}`;
  el.engineIndicator.textContent = allLocal ? '● 100% On-Device (0 Upload)' : '⚡ Encrypted Cloud Worker';

  renderTargetControls(targets);

  const allPdf = state.queue.every((q) => q.ext === 'pdf');
  const allLocalImg = state.queue.every((q) => LOCAL_IMG_EXTS.has(q.ext));
  const allImg = state.queue.every((q) => boot.formatMeta?.[q.ext]?.category === 'image');

  el.qualityWrap?.classList.toggle('hidden', !['jpg', 'jpeg', 'webp', 'avif'].includes(state.target));
  el.dpiWrap?.classList.toggle('hidden', !(allPdf && ['jpg', 'jpeg', 'png'].includes(state.target)));
  el.imgpdfWrap?.classList.toggle('hidden', !(allImg && state.target === 'pdf'));
  el.imgpdfCombineWrap?.classList.toggle('hidden', !(allLocalImg && state.target === 'pdf' && state.queue.length >= 2));
  el.compressWrap?.classList.toggle('hidden', state.target !== 'compress');
  el.passwordWrap?.classList.toggle('hidden', !['protect', 'unlock'].includes(state.target));
  if (el.pdfPassword) {
    el.pdfPassword.placeholder = state.target === 'unlock' ? 'Password (blank if owner-lock)' : 'Enter PDF password';
  }
  el.splitWrap?.classList.toggle('hidden', state.target !== 'split');
  el.organizeWrap?.classList.toggle('hidden', state.target !== 'organize');
  el.rotateWrap?.classList.toggle('hidden', state.target !== 'rotate');
  el.watermarkWrap?.classList.toggle('hidden', state.target !== 'watermark');
  el.pagenumWrap?.classList.toggle('hidden', state.target !== 'pagenumbers');
  el.cropWrap?.classList.toggle('hidden', state.target !== 'crop');
  el.signWrap?.classList.toggle('hidden', state.target !== 'sign');

  el.convertBtn.disabled = state.busy || !state.target || !targets.length;
  const labelTarget = TARGET_LABELS[state.target];
  el.convertBtn.textContent = state.busy
    ? 'Processing...'
    : labelTarget
      ? `${labelTarget} (${state.queue.length})`
      : `Convert ${state.queue.length} ${state.queue.length === 1 ? 'File' : 'Files'} → ${state.target.toUpperCase()}`;

  el.fileList.innerHTML = '';
  for (const item of state.queue) {
    const li = document.createElement('li');
    li.className = 'file-row';

    const meta = document.createElement('div');
    meta.className = 'file-meta';
    const badge = document.createElement('span');
    badge.className = 'ext-badge';
    badge.textContent = item.ext || '?';
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = item.file.name;
    meta.append(badge, name);

    const right = document.createElement('div');
    right.className = 'file-right';
    const size = document.createElement('span');
    size.className = 'muted mono';
    size.style.fontSize = '.8rem';
    size.textContent = fmtBytes(item.file.size);

    const st = document.createElement('span');
    st.className = `status-text ${item.status === 'done' ? 'status-ok' : item.status === 'error' ? 'status-err' : ''}`;
    st.textContent = item.error || (item.status === 'working' ? 'Working…' : item.status === 'done' ? 'Done' : '');

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'btn btn-sm btn-ghost';
    rm.textContent = '×';
    rm.disabled = state.busy;
    rm.setAttribute('aria-label', `Remove ${item.file.name}`);
    rm.addEventListener('click', () => {
      state.queue = state.queue.filter((x) => x.id !== item.id);
      renderWorkspace();
    });

    right.append(size, st, rm);
    li.append(meta, right);
    el.fileList.appendChild(li);
  }
}

function renderReceipt(elapsedMs) {
  el.workspace.classList.add('hidden');
  el.receipt.classList.remove('hidden');

  const okItems = state.results.filter((r) => !r.error);
  const totalIn = okItems.reduce((a, r) => a + r.bytesIn, 0);
  const totalOut = okItems.reduce((a, r) => a + r.bytesOut, 0);
  const sec = (elapsedMs / 1000).toFixed(2);
  const savedPct = totalIn > 0 && totalOut < totalIn ? Math.round(((totalIn - totalOut) / totalIn) * 100) : 0;
  const allLocal = okItems.length > 0 && okItems.every((r) => r.isLocal);

  el.receiptBadge.className = `pill ${allLocal ? 'pill-local' : 'pill-accent'}`;
  el.receiptBadge.textContent = allLocal
    ? '● 100% On-Device • Never Uploaded'
    : '⚡ Encrypted Cloud • Auto-Deletes in 15m';

  el.receiptHeadline.textContent = `Done — ${okItems.length} ${okItems.length === 1 ? 'file' : 'files'} in ${sec}s`;
  el.receiptSub.textContent = totalIn
    ? `${fmtBytes(totalIn)} → ${fmtBytes(totalOut)}${savedPct > 0 ? ` • ${savedPct}% smaller` : ''}`
    : '';

  el.downloadZipBtn.classList.toggle('hidden', okItems.length < 2);
  el.resultList.innerHTML = '';

  for (const res of state.results) {
    const li = document.createElement('li');
    li.className = 'file-row';

    const meta = document.createElement('div');
    meta.className = 'file-meta';
    const badge = document.createElement('span');
    badge.className = 'ext-badge';
    badge.textContent = res.error ? 'ERR' : getExt(res.filename) || 'OK';
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = res.filename;
    meta.append(badge, name);

    const right = document.createElement('div');
    right.className = 'file-right';

    if (res.error) {
      const errSpan = document.createElement('span');
      errSpan.className = 'status-text status-err';
      errSpan.textContent = res.error;
      right.appendChild(errSpan);
    } else {
      const size = document.createElement('span');
      size.className = 'muted mono';
      size.style.fontSize = '.8rem';
      size.textContent = fmtBytes(res.bytesOut);

      const dl = document.createElement('a');
      dl.className = 'btn btn-sm btn-primary';
      dl.href = res.objectUrl || res.downloadUrl;
      dl.download = res.filename;
      dl.textContent = 'Download';

      right.append(size, dl);

      if (res.deleteUrl) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-sm btn-danger-ghost';
        del.textContent = 'Delete Now';
        del.addEventListener('click', async () => {
          await fetch(res.deleteUrl, { method: 'DELETE' }).catch(() => {});
          del.textContent = 'Deleted';
          del.disabled = true;
          dl.classList.add('hidden');
        });
        right.appendChild(del);
      }
    }

    li.append(meta, right);
    el.resultList.appendChild(li);
  }
}

async function addFiles(fileList) {
  showDropAlert('');
  const incoming = Array.from(fileList || []).slice(0, 50 - state.queue.length);
  const rejected = [];

  for (const file of incoming) {
    const ext = getExt(file.name);
    const allowed = getAllowedExts();
    const isSupported = Boolean(conversionMap[ext]) || (ext === 'pdf' && preset?.from === 'pdf');

    if (!isSupported) {
      rejected.push(`${file.name} (unsupported .${ext || 'unknown'} format)`);
      continue;
    }
    if (allowed && !allowed.includes(ext)) {
      const expected = allowed.map((e) => `.${e.toUpperCase()}`).join(' / ');
      rejected.push(`${file.name} (only ${expected} allowed here)`);
      continue;
    }

    state.queue.push({
      id: crypto.randomUUID(),
      file,
      ext,
      status: 'ready',
      error: '',
    });
  }

  if (rejected.length) {
    const preview = rejected.slice(0, 3).join(', ');
    const more = rejected.length > 3 ? ` +${rejected.length - 3} more` : '';
    const hint = preset?.from
      ? ' Switch to another tool from the header for other formats.'
      : ' Clear the current batch to convert a different format.';
    showDropAlert(`Blocked: ${preview}${more}.${hint}`);
  }

  if (state.queue.length) {
    el.receipt.classList.add('hidden');
  }
  renderWorkspace();
}

function sendTelemetry(count, bytesIn, bytesOut) {
  fetch('/api/telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count, bytesIn, bytesOut }),
  }).catch(() => {});
}

async function runBatch() {
  if (state.busy || !state.queue.length || !state.target) return;
  state.busy = true;
  revokeResults();
  renderWorkspace();

  const started = performance.now();
  const quality = Number(el.qualitySlider?.value || 88);
  const imgPdfOpts = {
    pageSize: el.imgpdfSize?.value || 'fit',
    margin: Number(el.imgpdfMargin?.value || 0),
  };

  const combineImages =
    state.target === 'pdf' &&
    state.queue.length >= 2 &&
    state.queue.every((q) => LOCAL_IMG_EXTS.has(q.ext)) &&
    el.imgpdfCombine?.checked;

  if (state.target === 'merge' || combineImages) {
    try {
      const out =
        state.target === 'merge'
          ? await mergePdfsLocal(state.queue.map((q) => q.file))
          : await imagesToSinglePdfLocal(state.queue.map((q) => q.file), imgPdfOpts);
      const bytesIn = state.queue.reduce((a, q) => a + q.file.size, 0);
      state.results.push({
        filename: out.filename,
        bytesIn,
        bytesOut: out.blob.size,
        blob: out.blob,
        objectUrl: URL.createObjectURL(out.blob),
        isLocal: true,
      });
      sendTelemetry(state.queue.length, bytesIn, out.blob.size);
    } catch (err) {
      state.results.push({ filename: 'Operation failed', error: err.message });
    }
  } else {
    let localCount = 0;
    let localIn = 0;
    let localOut = 0;
    const signatureDataUrl = state.target === 'sign' ? buildSignatureDataUrl() : '';

    for (const item of state.queue) {
      item.status = 'working';
      renderWorkspace();
      try {
        if (item.ext === 'pdf' && state.target === 'split') {
          const outs = await splitPdfLocal(item.file, el.splitRange?.value || '');
          item.status = 'done';
          localCount += 1;
          localIn += item.file.size;
          for (const out of outs) {
            localOut += out.blob.size;
            state.results.push({
              filename: out.filename,
              bytesIn: item.file.size,
              bytesOut: out.blob.size,
              blob: out.blob,
              objectUrl: URL.createObjectURL(out.blob),
              isLocal: true,
            });
          }
        } else if (item.ext === 'pdf' && canRunLocally('pdf', state.target)) {
          let out;
          if (state.target === 'rotate') out = await rotatePdfLocal(item.file, Number(el.rotateAngle?.value || 90));
          else if (state.target === 'watermark') {
            out = await watermarkPdfLocal(item.file, {
              text: el.wmText?.value || 'CONFIDENTIAL',
              opacity: Number(el.wmOpacity?.value || 30) / 100,
              angle: Number(el.wmAngle?.value || 45),
            });
          } else if (state.target === 'pagenumbers') {
            out = await pageNumbersPdfLocal(item.file, {
              position: el.pnPos?.value || 'bottom-center',
              format: el.pnFmt?.value || '1/n',
            });
          } else if (state.target === 'crop') {
            out = await cropPdfLocal(item.file, {
              top: Number(el.cropTop?.value || 0),
              right: Number(el.cropRight?.value || 0),
              bottom: Number(el.cropBottom?.value || 0),
              left: Number(el.cropLeft?.value || 0),
            });
          } else if (state.target === 'organize') {
            out = await organizePdfLocal(item.file, el.organizeOrder?.value || '');
          } else if (state.target === 'sign') {
            out = await signPdfLocal(item.file, {
              signatureDataUrl,
              pageMode: el.signPage?.value || 'last',
              position: el.signPos?.value || 'bottom-right',
            });
          }
          item.status = 'done';
          localCount += 1;
          localIn += item.file.size;
          localOut += out.blob.size;
          state.results.push({
            filename: out.filename,
            bytesIn: item.file.size,
            bytesOut: out.blob.size,
            blob: out.blob,
            objectUrl: URL.createObjectURL(out.blob),
            isLocal: true,
          });
        } else if (canRunLocally(item.ext, state.target)) {
          const out = await convertFileLocal(item.file, item.ext, state.target, quality, imgPdfOpts);
          item.status = 'done';
          localCount += 1;
          localIn += item.file.size;
          localOut += out.blob.size;
          state.results.push({
            filename: out.filename,
            bytesIn: item.file.size,
            bytesOut: out.blob.size,
            blob: out.blob,
            objectUrl: URL.createObjectURL(out.blob),
            isLocal: true,
          });
        } else {
          const fd = new FormData();
          fd.append('file', item.file);
          fd.append('target', state.target);
          fd.append('quality', String(quality));
          if (el.pdfDpi?.value) fd.append('dpi', el.pdfDpi.value);
          if (el.compressLevel?.value) fd.append('level', el.compressLevel.value);
          if (el.pdfPassword?.value) fd.append('password', el.pdfPassword.value);
          if (el.imgpdfSize?.value) fd.append('pageSize', el.imgpdfSize.value);
          if (el.imgpdfMargin?.value) fd.append('margin', el.imgpdfMargin.value);

          const res = await fetch('/api/convert', { method: 'POST', body: fd });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Server conversion failed');
          item.status = 'done';
          state.results.push({
            filename: data.filename,
            bytesIn: data.bytesIn,
            bytesOut: data.bytesOut,
            downloadUrl: data.downloadUrl,
            deleteUrl: data.deleteUrl,
            isLocal: false,
          });
        }
      } catch (err) {
        item.status = 'error';
        item.error = err.message;
        state.results.push({ filename: item.file.name, error: err.message });
      }
    }

    if (localCount > 0) sendTelemetry(localCount, localIn, localOut);
  }

  state.busy = false;
  refreshQuota();
  renderReceipt(performance.now() - started);
}

async function refreshQuota() {
  try {
    const res = await fetch('/api/quota');
    if (!res.ok) return;
    const data = await res.json();
    const quotaText = data.unlimited ? 'Unlimited' : `${data.remaining}/${data.dailyLimit}`;
    if (el.quotaPill) el.quotaPill.textContent = quotaText;
    if (el.liveStats && data.stats) {
      const hasQuotaPill = Boolean(el.liveStats.querySelector('#quota-pill'));
      el.liveStats.innerHTML = `<span class="mono">${data.stats.totalConversions.toLocaleString()}</span> files flipped${
        data.stats.bytesSaved > 0 ? ` • <span class="mono">${fmtBytes(data.stats.bytesSaved)}</span> saved` : ''
      }${hasQuotaPill ? ` • <span id="quota-pill" class="mono">${quotaText}</span> cloud${data.unlimited ? '' : ' left'}` : ''}`;
      el.quotaPill = document.getElementById('quota-pill');
    }
  } catch {
    // Ignore transient network errors
  }
}

function applyDirectoryFilter() {
  const q = (el.toolSearch?.value || '').trim().toLowerCase();
  const cat = state.activeCategory;
  let visibleCards = 0;
  const shownSlugs = new Set();

  for (const card of document.querySelectorAll('#featured-grid .feat-card')) {
    let show = false;
    if (q) {
      show = card.dataset.search.includes(q);
    } else if (cat === 'popular') {
      show = card.dataset.popular === '1';
    } else {
      show = card.dataset.cat === cat;
    }
    card.classList.toggle('hidden', !show);
    if (show) {
      visibleCards += 1;
      const href = card.getAttribute('href') || '';
      const slug = href.split('/').pop();
      if (slug) shownSlugs.add(slug);
    }
  }

  let pairMatches = [];
  if (q && seoIndex.length && el.searchPairsResults && el.searchPairsWrap) {
    pairMatches = seoIndex
      .filter((p) => !shownSlugs.has(p.slug) && (p.slug.includes(q) || p.label.toLowerCase().includes(q)))
      .slice(0, 16);

    el.searchPairsResults.innerHTML = '';
    for (const p of pairMatches) {
      const a = document.createElement('a');
      a.className = 'pair-mini-card';
      a.href = p.href;
      const label = document.createElement('span');
      label.textContent = p.label;
      const tag = document.createElement('span');
      tag.className = p.engine === 'local' ? 'badge-local' : 'badge-cloud';
      tag.textContent = p.engine === 'local' ? 'Local' : 'Cloud';
      a.append(label, tag);
      el.searchPairsResults.appendChild(a);
    }
    el.searchPairsWrap.classList.toggle('hidden', pairMatches.length === 0);
  } else {
    el.searchPairsWrap?.classList.add('hidden');
  }

  el.searchEmpty?.classList.toggle('hidden', !(q && visibleCards === 0 && pairMatches.length === 0));
}

// Theme toggle (light default, optional dark persisted)
el.themeToggle?.addEventListener('click', () => {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const next = isDark ? 'light' : 'dark';
  if (next === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem('flipkit-theme', next);
  } catch {
    // Ignore storage failures
  }
});

// Close mega-menu popovers when clicking a link inside
for (const menu of document.querySelectorAll('.mega-popover')) {
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a') && typeof menu.hidePopover === 'function') {
      menu.hidePopover();
    }
  });
}

// Signature pad pointer drawing
if (el.signCanvas) {
  const ctx = el.signCanvas.getContext('2d');
  let drawing = false;
  const pt = (e) => {
    const r = el.signCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * el.signCanvas.width,
      y: ((e.clientY - r.top) / r.height) * el.signCanvas.height,
    };
  };
  el.signCanvas.addEventListener('pointerdown', (e) => {
    drawing = true;
    state.hasDrawnSignature = true;
    el.signCanvas.setPointerCapture(e.pointerId);
    const p = pt(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  });
  el.signCanvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pt(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });
  const stopDraw = () => {
    drawing = false;
  };
  el.signCanvas.addEventListener('pointerup', stopDraw);
  el.signCanvas.addEventListener('pointercancel', stopDraw);
  el.signClearBtn?.addEventListener('click', () => {
    ctx.clearRect(0, 0, el.signCanvas.width, el.signCanvas.height);
    state.hasDrawnSignature = false;
    if (el.signTyped) el.signTyped.value = '';
  });
}

// Wire converter interactions
if (el.dropzone && el.fileInput) {
  el.dropzone.addEventListener('click', () => el.fileInput.click());
  el.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      el.fileInput.click();
    }
  });
  el.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropzone.classList.add('drag-over');
  });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('drag-over'));
  el.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropzone.classList.remove('drag-over');
    addFiles(e.dataTransfer?.files);
  });
  el.fileInput.addEventListener('change', () => {
    addFiles(el.fileInput.files);
    el.fileInput.value = '';
  });
  document.addEventListener('paste', (e) => {
    const files = e.clipboardData?.files;
    if (files?.length) addFiles(files);
  });

  el.targetSelect?.addEventListener('change', () => {
    if (el.targetSelect.value) {
      state.target = el.targetSelect.value;
      renderWorkspace();
    }
  });
  el.addMoreBtn?.addEventListener('click', () => el.fileInput.click());
  el.clearBtn?.addEventListener('click', () => {
    showDropAlert('');
    state.queue = [];
    renderWorkspace();
  });
  el.qualitySlider?.addEventListener('input', () => {
    el.qualityVal.textContent = `${el.qualitySlider.value}%`;
  });
  el.wmOpacity?.addEventListener('input', () => {
    if (el.wmOpVal) el.wmOpVal.textContent = `${el.wmOpacity.value}%`;
  });
  el.convertBtn?.addEventListener('click', runBatch);
  el.resetBtn?.addEventListener('click', () => {
    showDropAlert('');
    revokeResults();
    state.queue = [];
    el.receipt.classList.add('hidden');
    el.dropzone.classList.remove('hidden');
    syncFileInputAccept();
  });
  el.downloadZipBtn?.addEventListener('click', async () => {
    const okItems = state.results.filter((r) => !r.error);
    if (!okItems.length) return;
    el.downloadZipBtn.disabled = true;
    el.downloadZipBtn.textContent = 'Zipping...';
    try {
      const zipBlob = await createZipBlob(okItems);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'flipkit-batch.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      el.downloadZipBtn.disabled = false;
      el.downloadZipBtn.textContent = 'Download All (.ZIP)';
    }
  });
}

// Category tabs & search filter
for (const tab of document.querySelectorAll('[data-cat-tab]')) {
  tab.addEventListener('click', () => {
    state.activeCategory = tab.dataset.catTab;
    for (const t of document.querySelectorAll('[data-cat-tab]')) {
      t.classList.toggle('active', t === tab);
    }
    if (el.toolSearch?.value) el.toolSearch.value = '';
    applyDirectoryFilter();
  });
}
el.toolSearch?.addEventListener('input', applyDirectoryFilter);

// Native <dialog> for PayPal Checkout + Monthly/Annual toggle
if (el.pricingDialog) {
  let billingCycle = 'monthly';
  let paypalLoaded = false;
  let paypalLoading = false;

  const ppStatusEl = document.getElementById('paypal-status');
  const proPriceEl = document.getElementById('dialog-pro-price');

  function showPayPalStatus(html, isErr = false) {
    if (!ppStatusEl) return;
    ppStatusEl.className = `paypal-result${isErr ? ' paypal-result-err' : ''}`;
    ppStatusEl.innerHTML = html;
    ppStatusEl.classList.remove('hidden');
  }

  async function initPayPalSdk() {
    const pp = boot.paypal;
    if (!pp?.enabled || paypalLoaded || paypalLoading) return;
    paypalLoading = true;
    try {
      await new Promise((resolve, reject) => {
        if (window.paypal) return resolve();
        const s = document.createElement('script');
        s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(pp.clientId)}&currency=USD&intent=capture&vault=true`;
        s.onload = resolve;
        s.onerror = () => reject(new Error('Failed to load PayPal SDK'));
        document.head.appendChild(s);
      });
      paypalLoaded = true;

      const wrap24 = document.getElementById('pp-btn-24h');
      if (wrap24 && window.paypal) {
        window.paypal
          .Buttons({
            style: { layout: 'vertical', shape: 'rect', label: 'pay', height: 40 },
            createOrder: async () => {
              const r = await fetch('/api/paypal/create-order', { method: 'POST' });
              const d = await r.json();
              if (!r.ok) throw new Error(d.error || 'Could not start order');
              return d.id;
            },
            onApprove: async (data) => {
              const r = await fetch('/api/paypal/capture-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderID: data.orderID }),
              });
              const d = await r.json();
              if (!r.ok) throw new Error(d.error || 'Capture failed');
              showPayPalStatus('<strong>24-Hour Pass active!</strong> Unlimited cloud conversions &amp; 250 MB uploads unlocked on this device.');
              refreshQuota();
            },
            onError: (err) => showPayPalStatus(err?.message || 'PayPal checkout failed', true),
          })
          .render(wrap24);
      }

      const wrapPro = document.getElementById('pp-btn-pro');
      if (wrapPro && window.paypal) {
        window.paypal
          .Buttons({
            style: { layout: 'vertical', shape: 'rect', label: 'subscribe', height: 40 },
            createSubscription: async (_data, actions) => {
              const targetPlan = billingCycle === 'annual' ? 'pro-annual' : 'pro-monthly';
              const chk = await fetch('/api/paypal/check-plan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ plan: targetPlan }),
              });
              const chkData = await chk.json();
              if (!chk.ok) throw new Error(chkData.error || 'Plan change not allowed');
              const planId = billingCycle === 'annual' ? pp.planAnnual : pp.planMonthly;
              return actions.subscription.create({ plan_id: planId });
            },
            onApprove: async (data) => {
              const r = await fetch('/api/paypal/activate-subscription', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subscriptionID: data.subscriptionID }),
              });
              const d = await r.json();
              if (!r.ok) throw new Error(d.error || 'Subscription activation failed');
              const keyLine = d.apiKey
                ? `<div class="mono" style="margin-top:6px;word-break:break-all">API Key (save now): <code>${d.apiKey}</code></div>`
                : d.existingKeyPreserved
                  ? '<div style="margin-top:6px">Your existing REST API key remains active.</div>'
                  : '';
              showPayPalStatus(`<strong>AnyToMarkdown Pro active!</strong> Unlimited cloud &amp; 500 MB unlocked.${keyLine}`);
              refreshQuota();
            },
            onError: (err) => showPayPalStatus(err?.message || 'PayPal subscription failed', true),
          })
          .render(wrapPro);
      }
    } catch (err) {
      showPayPalStatus(err.message || 'PayPal unavailable', true);
    } finally {
      paypalLoading = false;
    }
  }

  function syncProBillingCard() {
    const proBtnWrap = document.getElementById('pp-btn-pro');
    const proLockNote = document.getElementById('pp-pro-lock-note');
    if (!proBtnWrap || !proLockNote) return;
    const rankMap = { free: 0, '24h-pass': 1, 'pro-monthly': 2, 'pro-annual': 3 };
    const curPlan = boot.account?.plan || 'free';
    const curRank = rankMap[curPlan] || 0;
    const targetPlan = billingCycle === 'annual' ? 'pro-annual' : 'pro-monthly';
    const targetRank = rankMap[targetPlan];
    const expStr = boot.account?.expiresAt
      ? new Date(boot.account.expiresAt).toISOString().slice(0, 10)
      : 'expiration';

    if (curRank > 0 && curRank === targetRank && !boot.account?.cancelledPermanently) {
      proBtnWrap.classList.add('hidden');
      proLockNote.textContent = `Current plan active until ${expStr}.`;
      proLockNote.classList.remove('hidden');
    } else if (curRank > targetRank) {
      proBtnWrap.classList.add('hidden');
      proLockNote.textContent = `Downgrade unavailable until your current plan expires on ${expStr}.`;
      proLockNote.classList.remove('hidden');
    } else {
      proBtnWrap.classList.remove('hidden');
      if (curPlan === 'pro-monthly' && targetPlan === 'pro-annual') {
        proLockNote.textContent = 'Upgrading to Annual automatically cancels your Monthly subscription so you are never double-billed.';
        proLockNote.classList.remove('hidden');
      } else if (boot.account?.cancelledPermanently && curRank === targetRank) {
        proLockNote.textContent = 'Starts a new PayPal subscription (your previous one was cancelled).';
        proLockNote.classList.remove('hidden');
      } else {
        proLockNote.classList.add('hidden');
      }
    }
  }
  syncProBillingCard();

  for (const btn of document.querySelectorAll('[data-billing-cycle]')) {
    btn.addEventListener('click', () => {
      billingCycle = btn.dataset.billingCycle === 'annual' ? 'annual' : 'monthly';
      for (const b of document.querySelectorAll('[data-billing-cycle]')) {
        b.classList.toggle('active', b === btn);
      }
      if (proPriceEl) {
        proPriceEl.innerHTML =
          billingCycle === 'annual' ? '\$48 <span>/ year (\$4/mo)</span>' : '\$7 <span>/ month</span>';
      }
      syncProBillingCard();
    });
  }

  for (const btn of document.querySelectorAll('[data-open-pricing]')) {
    btn.addEventListener('click', () => {
      el.pricingDialog.showModal();
      initPayPalSdk();
    });
  }
  for (const btn of document.querySelectorAll('[data-close-pricing]')) {
    btn.addEventListener('click', () => el.pricingDialog.close());
  }
  for (const btn of document.querySelectorAll('[data-select-plan]')) {
    btn.addEventListener('click', () => {
      if (el.waitlistMsg) {
        el.waitlistMsg.textContent = 'PayPal checkout is coming soon — drop your email below for early access.';
        el.waitlistEmail?.focus();
      }
    });
  }
  const accountMenu = document.getElementById('menu-account');
  if (accountMenu) {
    accountMenu.addEventListener('click', (e) => {
      if (e.target.closest('button') && typeof accountMenu.hidePopover === 'function') {
        accountMenu.hidePopover();
      }
    });
  }

  for (const btn of document.querySelectorAll('#logout-btn, #dialog-logout-btn')) {
    btn.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.reload();
    });
  }

  for (const btn of document.querySelectorAll('#logout-all-btn, #menu-logout-all-btn, #settings-logout-all-btn')) {
    btn.addEventListener('click', async () => {
      await fetch('/api/auth/logout-all', { method: 'POST' });
      window.location.reload();
    });
  }

  async function triggerResendVerify(btn, onDone) {
    if (btn) btn.disabled = true;
    try {
      const r = await fetch('/api/auth/resend-verification', { method: 'POST' });
      const d = await r.json();
      onDone(r.ok, d);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  document.getElementById('resend-verify-btn')?.addEventListener('click', (e) => {
    triggerResendVerify(e.currentTarget, (ok, d) => {
      showPayPalStatus(
        ok ? 'Confirmation email sent — check your inbox and click the link.' : d.error || 'Could not send email',
        !ok
      );
    });
  });

  document.getElementById('menu-resend-btn')?.addEventListener('click', (e) => {
    triggerResendVerify(e.currentTarget, (ok, d) => {
      const toast = document.getElementById('auth-toast');
      if (toast) {
        toast.className = `auth-toast${ok ? '' : ' auth-toast-err'}`;
        toast.textContent = ok ? 'Confirmation email sent — check your inbox.' : d.error || 'Could not send email';
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 5000);
      }
    });
  });

  document.getElementById('rotate-key-btn')?.addEventListener('click', async () => {
    const res = await fetch('/api/account/rotate-key', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showPayPalStatus(data.error || 'Could not rotate API key', true);
      return;
    }
    showPayPalStatus(
      `<strong>New API Key (save now):</strong> <code class="mono" style="word-break:break-all">${data.apiKey}</code>`
    );
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dlg of [el.pricingDialog, document.getElementById('auth-dialog')].filter(Boolean)) {
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dlg); });
      dlg.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dlg)) dlg.close(); });
    }
  }
}

// Show/hide password toggle & password strength meter across auth + reset forms
for (const btn of document.querySelectorAll('[data-pw-toggle]')) {
  btn.addEventListener('click', () => {
    const input = btn.closest('.pw-wrap')?.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
}

function scorePassword(pw) {
  if (!pw) return { score: 0, label: 'Minimum 8 characters' };
  if (pw.length < 8) return { score: 1, label: 'Too short (min 8 chars)' };
  let pts = 1;
  if (pw.length >= 12) pts += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) pts += 1;
  if (/\d/.test(pw) && /[^a-zA-Z0-9]/.test(pw)) pts += 1;
  const labels = ['', 'Weak — add numbers or symbols', 'Fair password', 'Good password', 'Strong password'];
  return { score: pts, label: labels[pts] };
}

for (const inp of document.querySelectorAll('[data-pw-strength]')) {
  const meter = document.getElementById(`pw-meter-${inp.dataset.pwStrength}`);
  const lbl = meter?.querySelector('.pw-label');
  inp.addEventListener('input', () => {
    const { score, label } = scorePassword(inp.value);
    if (meter) meter.dataset.score = String(score);
    if (lbl) lbl.textContent = label;
  });
}

// Auth Dialog (Sign In / Create Account / Forgot Password / Check Inbox)
const authDialog = document.getElementById('auth-dialog');
if (authDialog) {
  const authMsg = document.getElementById('auth-msg');
  const authSeg = document.getElementById('auth-seg');
  const authTitle = document.getElementById('auth-dialog-title');
  const authSub = document.getElementById('auth-dialog-sub');
  const verifyView = document.getElementById('auth-verify-view');
  const verifyCopy = document.getElementById('auth-verify-copy');
  const forms = {
    login: document.getElementById('login-form'),
    register: document.getElementById('register-form'),
    forgot: document.getElementById('forgot-form'),
  };

  const VIEW_META = {
    login: ['Welcome back', 'Sign in to access your passes and API keys', true],
    register: ['Create your account', 'Save purchases and API keys across all devices', true],
    forgot: ['Reset your password', 'We will email you a 30-minute reset link', false],
    verify: ['Almost there', 'One click in your inbox unlocks PayPal checkout', false],
  };

  function switchAuthTab(tab) {
    const mode = VIEW_META[tab] ? tab : 'login';
    if (authMsg) authMsg.classList.add('hidden');
    authTitle.textContent = VIEW_META[mode][0];
    authSub.textContent = VIEW_META[mode][1];
    authSeg?.classList.toggle('hidden', !VIEW_META[mode][2]);
    verifyView?.classList.toggle('hidden', mode !== 'verify');
    for (const b of document.querySelectorAll('[data-auth-tab]')) {
      b.classList.toggle('active', b.dataset.authTab === mode);
    }
    for (const [k, f] of Object.entries(forms)) {
      f?.classList.toggle('hidden', k !== mode);
    }
  }

  function showAuthMsg(text, isErr = false) {
    if (!authMsg) return;
    authMsg.className = `auth-alert${isErr ? ' auth-alert-err' : ''}`;
    authMsg.textContent = text;
    authMsg.classList.remove('hidden');
  }

  function setLoading(form, loading, busyText) {
    const btn = form?.querySelector('button[type="submit"]');
    if (!btn) return;
    btn.disabled = loading;
    btn.textContent = loading ? busyText : btn.dataset.submitLabel || 'Submit';
  }

  for (const btn of document.querySelectorAll('[data-open-auth]')) {
    btn.addEventListener('click', () => {
      if (el.pricingDialog?.open) el.pricingDialog.close();
      const tab = btn.dataset.openAuth || 'login';
      switchAuthTab(tab);
      authDialog.showModal();
      forms[tab]?.querySelector('input')?.focus();
    });
  }
  for (const btn of document.querySelectorAll('[data-close-auth]')) {
    btn.addEventListener('click', () => authDialog.close());
  }
  for (const btn of document.querySelectorAll('[data-auth-tab]')) {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  }

  forms.login?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setLoading(forms.login, true, 'Signing in…');
    try {
      const fd = new FormData(forms.login);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(fd)),
      });
      const data = await res.json();
      if (!res.ok) return showAuthMsg(data.error || 'Sign in failed', true);
      window.location.reload();
    } finally {
      setLoading(forms.login, false);
    }
  });

  forms.register?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setLoading(forms.register, true, 'Creating account…');
    try {
      const fd = new FormData(forms.register);
      const payload = Object.fromEntries(fd);
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) return showAuthMsg(data.error || 'Registration failed', true);
      if (verifyCopy) {
        verifyCopy.textContent = data.emailSent
          ? `We sent a confirmation link to ${payload.email}. Click it to verify your account and unlock PayPal checkout.`
          : `Account created for ${payload.email}.`;
      }
      switchAuthTab('verify');
    } finally {
      setLoading(forms.register, false);
    }
  });

  forms.forgot?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setLoading(forms.forgot, true, 'Sending reset link…');
    try {
      const fd = new FormData(forms.forgot);
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(fd)),
      });
      const data = await res.json();
      if (!res.ok) return showAuthMsg(data.error || 'Request failed', true);
      showAuthMsg(data.message);
    } finally {
      setLoading(forms.forgot, false);
    }
  });

  document.getElementById('verify-resend-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const r = await fetch('/api/auth/resend-verification', { method: 'POST' });
      const d = await r.json();
      showAuthMsg(r.ok ? 'Confirmation email resent — check your inbox.' : d.error || 'Could not resend', !r.ok);
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('verify-continue-btn')?.addEventListener('click', () => {
    window.location.reload();
  });
}

const resetPageForm = document.getElementById('reset-page-form');
resetPageForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById('reset-msg');
  const btn = resetPageForm.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Updating password…'; }
  try {
    const fd = new FormData(resetPageForm);
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(fd)),
    });
    const data = await res.json();
    if (msgEl) {
      msgEl.className = `auth-alert${res.ok ? '' : ' auth-alert-err'}`;
      msgEl.textContent = data.message || data.error || 'Done.';
      msgEl.classList.remove('hidden');
    }
    if (res.ok) {
      resetPageForm.reset();
      setTimeout(() => { window.location.href = '/'; }, 1600);
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.submitLabel || 'Update password'; }
  }
});

// Account & Settings Page Interactions
function showInlineAlert(elNode, text, isErr = false) {
  if (!elNode) return;
  elNode.className = `auth-alert${isErr ? ' auth-alert-err' : ''}`;
  elNode.textContent = text;
  elNode.classList.remove('hidden');
}

const settingsProfileForm = document.getElementById('settings-profile-form');
settingsProfileForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('profile-msg');
  const btn = settingsProfileForm.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  try {
    const fd = new FormData(settingsProfileForm);
    const res = await fetch('/api/account/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(fd)),
    });
    const data = await res.json();
    if (!res.ok) return showInlineAlert(msg, data.error || 'Could not update profile', true);
    showInlineAlert(msg, 'Profile updated.');
    setTimeout(() => window.location.reload(), 600);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.submitLabel || 'Save changes'; }
  }
});

document.getElementById('settings-resend-btn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const msg = document.getElementById('profile-msg');
  btn.disabled = true;
  try {
    const res = await fetch('/api/auth/resend-verification', { method: 'POST' });
    const data = await res.json();
    showInlineAlert(
      msg,
      res.ok ? 'Confirmation email sent — check your inbox.' : data.error || 'Could not send email',
      !res.ok
    );
  } finally {
    btn.disabled = false;
  }
});

const autoRenewToggle = document.getElementById('auto-renew-toggle');
autoRenewToggle?.addEventListener('change', async () => {
  const desired = autoRenewToggle.checked;
  const msg = document.getElementById('billing-msg');
  const copy = document.getElementById('auto-renew-copy');
  autoRenewToggle.disabled = true;
  try {
    const res = await fetch('/api/billing/auto-renew', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: desired }),
    });
    const data = await res.json();
    if (!res.ok) {
      autoRenewToggle.checked = !desired;
      showInlineAlert(msg, data.error || 'Could not update auto-billing', true);
      return;
    }
    showInlineAlert(msg, data.message || (desired ? 'Auto-billing enabled.' : 'Auto-billing paused.'));
    if (copy && data.expiresAt) {
      const expStr = new Date(data.expiresAt).toISOString().slice(0, 10);
      copy.textContent = desired
        ? `Enabled — automatically bills next cycle around ${expStr}.`
        : `Paused — auto-billing is off. You keep Pro access until ${expStr} with zero future charges.`;
    }
    setTimeout(() => window.location.reload(), 900);
  } catch {
    autoRenewToggle.checked = !desired;
    showInlineAlert(msg, 'Network error while updating auto-billing', true);
  } finally {
    autoRenewToggle.disabled = false;
  }
});

const cancelSubBtn = document.getElementById('cancel-sub-btn');
if (cancelSubBtn) {
  let armed = false;
  let armTimer = null;
  cancelSubBtn.addEventListener('click', async () => {
    const msg = document.getElementById('billing-msg');
    if (!armed) {
      armed = true;
      cancelSubBtn.textContent = 'Click again to confirm cancel';
      armTimer = setTimeout(() => {
        armed = false;
        cancelSubBtn.textContent = 'Cancel Subscription';
      }, 4500);
      return;
    }
    clearTimeout(armTimer);
    cancelSubBtn.disabled = true;
    cancelSubBtn.textContent = 'Cancelling…';
    try {
      const res = await fetch('/api/billing/cancel-subscription', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showInlineAlert(msg, data.error || 'Could not cancel subscription', true);
        cancelSubBtn.disabled = false;
        cancelSubBtn.textContent = 'Cancel Subscription';
        armed = false;
        return;
      }
      showInlineAlert(msg, data.message || 'Subscription cancelled.');
      setTimeout(() => window.location.reload(), 900);
    } catch {
      showInlineAlert(msg, 'Network error while cancelling', true);
      cancelSubBtn.disabled = false;
      cancelSubBtn.textContent = 'Cancel Subscription';
      armed = false;
    }
  });
}

document.getElementById('settings-rotate-key-btn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const msg = document.getElementById('api-msg');
  const box = document.getElementById('settings-new-key-box');
  const valEl = document.getElementById('settings-new-key-val');
  const prefEl = document.getElementById('settings-key-prefix');
  btn.disabled = true;
  try {
    const res = await fetch('/api/account/rotate-key', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) return showInlineAlert(msg, data.error || 'Could not rotate key', true);
    if (prefEl && data.keyPrefix) prefEl.textContent = `${data.keyPrefix}…`;
    if (valEl) valEl.textContent = data.apiKey;
    box?.classList.remove('hidden');
    showInlineAlert(msg, 'New API key generated. Your previous key has been revoked.');
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('settings-copy-key-btn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const val = document.getElementById('settings-new-key-val')?.textContent || '';
  if (!val) return;
  try {
    await navigator.clipboard.writeText(val);
    btn.textContent = 'Copied';
    setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
  } catch {
    btn.textContent = 'Copy manually';
  }
});

const settingsPwForm = document.getElementById('settings-password-form');
settingsPwForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('pw-msg');
  const btn = settingsPwForm.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Updating…'; }
  try {
    const fd = new FormData(settingsPwForm);
    const res = await fetch('/api/account/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(fd)),
    });
    const data = await res.json();
    showInlineAlert(
      msg,
      res.ok ? data.message || 'Password updated.' : data.error || 'Could not update password',
      !res.ok
    );
    if (res.ok) settingsPwForm.reset();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.submitLabel || 'Update password'; }
  }
});

const settingsDeleteForm = document.getElementById('settings-delete-form');
settingsDeleteForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('delete-msg');
  const btn = settingsDeleteForm.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Deleting…'; }
  try {
    const fd = new FormData(settingsDeleteForm);
    const res = await fetch('/api/account/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(fd)),
    });
    const data = await res.json();
    if (!res.ok) {
      showInlineAlert(msg, data.error || 'Could not delete account', true);
      if (btn) { btn.disabled = false; btn.textContent = btn.dataset.submitLabel || 'Permanently delete account'; }
      return;
    }
    window.location.href = '/';
  } catch {
    showInlineAlert(msg, 'Network error', true);
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.submitLabel || 'Permanently delete account'; }
  }
});

const contactForm = document.getElementById('contact-form');
contactForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('contact-msg');
  const btn = contactForm.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
  try {
    const fd = new FormData(contactForm);
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(fd)),
    });
    const data = await res.json();
    showInlineAlert(
      msg,
      res.ok ? data.message || 'Message received!' : data.error || 'Could not send message',
      !res.ok
    );
    if (res.ok) contactForm.reset();
  } catch {
    showInlineAlert(msg, 'Network error while sending message', true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.submitLabel || 'Send message'; }
  }
});

// Show query-param confirmation notice after clicking email verification link
const authParam = new URLSearchParams(window.location.search).get('auth');
if (authParam === 'verified' || authParam === 'verify-invalid') {
  const toast = document.getElementById('auth-toast');
  if (toast) {
    toast.className = `auth-toast${authParam === 'verify-invalid' ? ' auth-toast-err' : ''}`;
    toast.textContent =
      authParam === 'verified'
        ? 'Email confirmed! You can now unlock 24-Hour Pass or Pro.'
        : 'Email confirmation link is invalid or expired. Request a new one in account settings.';
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 6000);
  }
  window.history.replaceState({}, '', window.location.pathname);
}
