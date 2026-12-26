'use strict';

const el = id => document.getElementById(id);
const LANG_KEY = 'zh-convert.language';
const PREF_KEY = 'zh-convert.prefs';
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_DIFF_MARKS = 12000;
const ALLOWED_EXT_RE = /\.(txt|md|srt)$/i;

const SAMPLE_SIMP = '这款软件的视频缓存和内存优化非常出色，默认通过网络同步数据库与服务器。清晨她洗完头发准备出发，在皇后大道后面的干燥街道上，干脆地和几位干部喝了一杯干杯茶。';
const SAMPLE_TRAD = '這款軟體的影片快取和記憶體最佳化非常出色，預設透過網路同步資料庫與伺服器。清晨她洗完頭髮準備出發，在皇后大道後面的乾燥街道上，乾脆地和幾位幹部喝了一杯乾杯茶。';

let converter = null;
try {
  converter = createConverter(typeof OPENCC_DATA !== 'undefined' ? OPENCC_DATA : null);
} catch {
  converter = null;
}

const state = {
  mode: 's2twp',
  diff: false,
  tw2sp: true,
  fileName: '',
  isSrt: false,
  lastOutput: '',
  lastResolved: 's2twp',
  undoText: null,
  undoFileName: ''
};

let diffMarkEntries = [];
let activeDiffIdx = -1;

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    if (['s2twp', 'tw2sp', 's2tw', 'auto'].includes(parsed.mode)) state.mode = parsed.mode;
    if (typeof parsed.diff === 'boolean') state.diff = parsed.diff;
    if (typeof parsed.tw2sp === 'boolean') state.tw2sp = parsed.tw2sp;
  } catch {
    // Ignore corrupted preferences and keep safe defaults.
  }
}

function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({
      schemaVersion: 1,
      mode: state.mode,
      diff: state.diff,
      tw2sp: state.tw2sp
    }));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function tDict() {
  return messages[currentLang()] || messages.en;
}

function formatMsg(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

// Global error escape hatch
function showErrorBanner() {
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
}
window.addEventListener('error', showErrorBanner);
window.addEventListener('unhandledrejection', showErrorBanner);
el('errorReload').onclick = () => location.reload();
el('errorReset').onclick = () => {
  try { localStorage.removeItem(PREF_KEY); } catch {}
  try { localStorage.removeItem(LANG_KEY); } catch {}
  location.reload();
};

// Render non-clickable version + author attribution (R042)
function renderVersion() {
  const node = el('version');
  if (!node) return;
  const ver = typeof RELEASE === 'string' ? RELEASE : 'v001';
  const tag = document.createElement('span');
  tag.className = 'author-tag';
  tag.textContent = 'by TaiOne';
  node.replaceChildren(document.createTextNode(ver + ' · Beta '), tag);
}

// Non-shifting Top Layer Toast with optional Undo action (R098 / R099)
let toastTimer = null;
function hideToast() {
  const toast = el('toast');
  const undoBtn = el('undoBtn');
  if (!toast) return;
  try { toast.hidePopover?.(); } catch {}
  toast.hidden = true;
  if (undoBtn) undoBtn.hidden = true;
}
function showToast(text, options = {}) {
  const toast = el('toast');
  const msg = el('toastText');
  const undoBtn = el('undoBtn');
  if (!toast || !msg) return;
  msg.textContent = text;
  if (undoBtn) undoBtn.hidden = !options.undo;
  toast.hidden = false;
  try { toast.hidePopover?.(); } catch {}
  try { toast.showPopover?.(); } catch {}
  clearTimeout(toastTimer);
  const ms = options.duration || (options.undo ? 4200 : 1800);
  toastTimer = setTimeout(() => {
    hideToast();
    if (!options.undo) {
      state.undoText = null;
      state.undoFileName = '';
    }
  }, ms);
}

// Language selector setup
const language = el('language');
const dialog = document.querySelector('dialog');
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

function setBoldParagraph(node, lead, body) {
  if (!node) return;
  const strong = document.createElement('strong');
  strong.textContent = lead;
  node.replaceChildren(strong, document.createTextNode(body));
}

function translate() {
  const code = currentLang();
  const t = messages[code] || messages.en;
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  el('appTitle').textContent = t.appTitle;
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (Object.hasOwn(t, key)) node.textContent = t[key];
  }

  for (const id of ['language', 'help', 'close']) {
    el(id).setAttribute('aria-label', t[id]);
  }
  el('pasteBtn').setAttribute('aria-label', t.paste);
  el('mobilePasteBtn').setAttribute('aria-label', t.paste);
  el('openFileBtn').setAttribute('aria-label', t.openFile);
  el('clearBtn').setAttribute('aria-label', t.clear);
  el('copyBtn').setAttribute('aria-label', t.copy);
  el('mobileCopyBtn').setAttribute('aria-label', t.copy);
  el('downloadFileBtn').setAttribute('aria-label', t.saveFile);
  el('swapBtn').setAttribute('aria-label', t.swap);
  el('swapBtn').setAttribute('title', t.swap);
  el('mobileSwapBtn').setAttribute('aria-label', t.swap);
  el('mobileSwapBtn').setAttribute('title', t.swap);
  el('sourceInput').setAttribute('placeholder', t.sourcePlaceholder);
  el('outputText').setAttribute('placeholder', t.targetPlaceholder);
  el('outputText').setAttribute('aria-label', t.targetLabel);
  el('outputDiff').setAttribute('aria-label', t.targetLabel);

  setBoldParagraph(el('helpModes'), t.helpModesLead, t.helpModesBody);
  setBoldParagraph(el('helpFiles'), t.helpFilesLead, t.helpFilesBody);
  setBoldParagraph(el('helpShortcuts'), t.helpShortcutsLead, t.helpShortcutsBody);

  const ver = typeof RELEASE === 'string' ? RELEASE : 'v001';
  const fb = el('feedback');
  if (fb) {
    const params = new URLSearchParams({ app: 'zh-convert', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  const more = el('moreApps');
  if (more) more.setAttribute('aria-label', t.moreAppsAria);

  runConversion();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(LANG_KEY, choice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => { if (!choice) translate(); });

// Mode controls
const modeButtons = [...document.querySelectorAll('.mode-btn')];
function syncControls() {
  for (const btn of modeButtons) {
    btn.setAttribute('aria-pressed', btn.dataset.mode === state.mode ? 'true' : 'false');
  }
  el('diffToggle').setAttribute('aria-pressed', state.diff ? 'true' : 'false');
  el('prefTw2sp').checked = state.tw2sp;
  el('outputText').hidden = state.diff;
  el('outputDiff').hidden = !state.diff;
  el('diffLegend').hidden = !state.diff;
  if (!state.diff) el('diffInspect').hidden = true;
}

for (const btn of modeButtons) {
  btn.onclick = () => {
    state.mode = btn.dataset.mode;
    savePrefs();
    syncControls();
    runConversion();
  };
}

el('diffToggle').onclick = () => {
  state.diff = !state.diff;
  savePrefs();
  syncControls();
  runConversion();
};

el('prefTw2sp').onchange = () => {
  state.tw2sp = el('prefTw2sp').checked;
  savePrefs();
  runConversion();
};

function closeInspect() {
  if (activeDiffIdx >= 0 && diffMarkEntries[activeDiffIdx]) {
    diffMarkEntries[activeDiffIdx].mark.classList.remove('is-active');
  }
  activeDiffIdx = -1;
  const box = el('diffInspect');
  if (box) box.hidden = true;
}

function showInspectAt(index) {
  if (!diffMarkEntries.length) return;
  const total = diffMarkEntries.length;
  const idx = ((index % total) + total) % total;
  if (activeDiffIdx >= 0 && diffMarkEntries[activeDiffIdx]) {
    diffMarkEntries[activeDiffIdx].mark.classList.remove('is-active');
  }
  activeDiffIdx = idx;
  const { seg, mark } = diffMarkEntries[idx];
  mark.classList.add('is-active');
  mark.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

  const box = el('diffInspect');
  if (!box) return;
  const t = tDict();

  const info = document.createElement('div');
  info.className = 'diff-inspect-info';
  const label = document.createElement('strong');
  label.textContent = seg.kind === 'phrase' ? t.inspectPhrase : t.inspectChar;
  const orig = document.createElement('code');
  orig.textContent = seg.src;
  const arrow = document.createElement('span');
  arrow.textContent = '→';
  const dst = document.createElement('code');
  dst.textContent = seg.dst;
  const pos = document.createElement('span');
  pos.className = 'diff-inspect-pos';
  pos.dir = 'ltr';
  pos.textContent = (idx + 1) + ' / ' + total;
  info.append(label, orig, arrow, dst, pos);

  const nav = document.createElement('div');
  nav.className = 'diff-inspect-nav';
  if (total > 1) {
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'diff-nav-btn';
    prevBtn.textContent = '↑';
    prevBtn.setAttribute('aria-label', t.diffPrev);
    prevBtn.title = t.diffPrev;
    prevBtn.onclick = () => showInspectAt(activeDiffIdx - 1);

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'diff-nav-btn';
    nextBtn.textContent = '↓';
    nextBtn.setAttribute('aria-label', t.diffNext);
    nextBtn.title = t.diffNext;
    nextBtn.onclick = () => showInspectAt(activeDiffIdx + 1);
    nav.append(prevBtn, nextBtn);
  }
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'diff-nav-btn';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', t.close);
  closeBtn.title = t.close;
  closeBtn.onclick = closeInspect;
  nav.append(closeBtn);

  box.replaceChildren(info, nav);
  box.hidden = false;
}

function renderDiff(segments, outputFallback) {
  const container = el('outputDiff');
  container.replaceChildren();
  diffMarkEntries = [];
  closeInspect();
  if (!segments || !segments.length) return { truncated: false, marks: 0 };

  let marks = 0;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].changed) marks++;
  }
  if (marks > MAX_DIFF_MARKS) {
    // Fallback to plain selectable text if input is extraordinarily large.
    container.textContent = outputFallback;
    return { truncated: true, marks };
  }

  const frag = document.createDocumentFragment();
  const t = tDict();
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg.changed) {
      frag.appendChild(document.createTextNode(seg.dst));
      continue;
    }
    const mark = document.createElement('mark');
    mark.className = 'diff-mark' + (seg.kind === 'phrase' ? ' is-phrase' : '');
    mark.tabIndex = 0;
    const kindLabel = seg.kind === 'phrase' ? t.inspectPhrase : t.inspectChar;
    mark.title = seg.src + ' → ' + seg.dst + ' (' + kindLabel + ')';
    mark.textContent = seg.dst;
    const entryIndex = diffMarkEntries.length;
    diffMarkEntries.push({ seg, mark });
    mark.onclick = () => showInspectAt(entryIndex);
    mark.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        showInspectAt(entryIndex);
      }
    };
    frag.appendChild(mark);
  }
  container.appendChild(frag);
  return { truncated: false, marks };
}

function updateStats(input, output) {
  const t = tDict();
  const s = converter ? converter.countStats(input) : { chars: Array.from(input).length, cjk: 0, lines: input ? input.split('\n').length : 0 };
  const d = converter ? converter.countStats(output) : { chars: Array.from(output).length, cjk: 0, lines: output ? output.split('\n').length : 0 };
  el('sourceStats').textContent = formatMsg(t.statsFormat, s);
  el('targetStats').textContent = formatMsg(t.statsFormat, d);
}

function runConversion() {
  const input = el('sourceInput').value;
  const t = tDict();
  el('sampleBtn').hidden = input.length > 0;
  el('clearBtn').hidden = input.length === 0;

  if (!converter) {
    showErrorBanner();
    return;
  }

  // Always compute diff counts accurately for reasonable text sizes so users see changes at a glance.
  const wantSegments = state.diff || input.length <= 20000;
  const res = converter.convert(input, {
    mode: state.mode,
    diff: wantSegments,
    tw2sp: state.tw2sp,
    filename: state.fileName
  });

  state.lastOutput = res.output;
  state.lastResolved = res.resolvedMode;
  state.isSrt = res.isSrt;

  // Authentic glyph shaping per script direction
  const outLang = res.resolvedMode.startsWith('tw2') ? 'zh-CN' : 'zh-TW';
  const inLang = res.resolvedMode.startsWith('tw2') ? 'zh-TW' : 'zh-CN';
  el('outputText').setAttribute('lang', outLang);
  el('outputDiff').setAttribute('lang', outLang);
  el('sourceInput').setAttribute('lang', inLang);

  el('outputText').value = res.output;
  el('srtBadge').hidden = !res.isSrt;

  const badge = el('detectedBadge');
  if (state.mode === 'auto' && input.trim()) {
    badge.hidden = false;
    badge.textContent = res.detection?.script === 'trad'
      ? t.detectedTrad
      : res.detection?.script === 'simp' ? t.detectedSimp : t.detectedNeutral;
  } else {
    badge.hidden = true;
  }

  const summary = el('diffSummary');
  let diffTruncated = false;
  if (state.diff) {
    const diffRes = renderDiff(res.segments, res.output);
    diffTruncated = Boolean(diffRes?.truncated);
  }

  if (diffTruncated) {
    summary.textContent = t.diffTooLarge;
  } else if (input && res.segments) {
    summary.textContent = res.phraseCount > 0
      ? formatMsg(t.diffSummaryPhrase, { n: res.changedCount, p: res.phraseCount })
      : formatMsg(t.diffSummary, { n: res.changedCount });
  } else {
    summary.textContent = '';
  }
  updateStats(input, res.output);
}

// Debounced input handling keeps typing responsive even on large texts.
let convertTimer = null;
el('sourceInput').oninput = () => {
  if (!el('sourceInput').value) {
    state.fileName = '';
    el('fileNameTag').hidden = true;
    el('fileNameTag').textContent = '';
  }
  clearTimeout(convertTimer);
  if (el('sourceInput').value.length > 4000) {
    convertTimer = setTimeout(runConversion, 80);
  } else {
    runConversion();
  }
};

// Action buttons
el('sampleBtn').onclick = () => {
  state.fileName = '';
  el('fileNameTag').hidden = true;
  el('sourceInput').value = state.mode.startsWith('tw2') ? SAMPLE_TRAD : SAMPLE_SIMP;
  runConversion();
  el('sourceInput').focus();
};

async function handlePaste() {
  const t = tDict();
  try {
    if (!navigator.clipboard?.readText) throw Error('unavailable');
    const text = await navigator.clipboard.readText();
    el('sourceInput').value = text;
    state.fileName = '';
    el('fileNameTag').hidden = true;
    runConversion();
    showToast(t.toastPasted);
  } catch {
    el('sourceInput').focus();
    showToast(t.toastPasteFail);
  }
}
el('pasteBtn').onclick = handlePaste;
el('mobilePasteBtn').onclick = handlePaste;

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below.
  }
  try {
    const out = el('outputText');
    const wasHidden = out.hidden;
    if (wasHidden) {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      const ok = document.execCommand('copy');
      tmp.remove();
      return ok;
    }
    out.select();
    const ok = document.execCommand('copy');
    out.setSelectionRange(0, 0);
    return ok;
  } catch {
    return false;
  }
}

async function handleCopy() {
  const t = tDict();
  const text = state.lastOutput;
  if (!text) {
    showToast(t.toastNothing);
    return;
  }
  const ok = await copyTextSafe(text);
  showToast(ok ? t.toastCopied : t.toastCopyFail);
}
el('copyBtn').onclick = handleCopy;
el('mobileCopyBtn').onclick = handleCopy;

el('clearBtn').onclick = () => {
  const prev = el('sourceInput').value;
  if (!prev) return;
  state.undoText = prev;
  state.undoFileName = state.fileName;
  el('sourceInput').value = '';
  state.fileName = '';
  el('fileNameTag').hidden = true;
  el('fileNameTag').textContent = '';
  closeInspect();
  runConversion();
  showToast(tDict().toastCleared, { undo: true });
};

el('undoBtn').onclick = () => {
  if (state.undoText === null) return;
  el('sourceInput').value = state.undoText;
  state.fileName = state.undoFileName || '';
  if (state.fileName) {
    el('fileNameTag').textContent = state.fileName;
    el('fileNameTag').hidden = false;
  } else {
    el('fileNameTag').textContent = '';
    el('fileNameTag').hidden = true;
  }
  state.undoText = null;
  state.undoFileName = '';
  runConversion();
  showToast(tDict().toastRestored);
};

function handleSwap() {
  const out = state.lastOutput;
  if (!out && !el('sourceInput').value) return;
  el('sourceInput').value = out;
  if (state.mode === 's2twp' || state.mode === 's2tw') {
    state.mode = 'tw2sp';
  } else if (state.mode === 'tw2sp') {
    state.mode = 's2twp';
  }
  savePrefs();
  syncControls();
  runConversion();
  showToast(tDict().toastSwapped);
}
el('swapBtn').onclick = handleSwap;
el('mobileSwapBtn').onclick = handleSwap;

// File import / drag-and-drop / export
function buildExportName() {
  const suffix = state.lastResolved.startsWith('tw2') ? 'cn' : 'tw';
  if (state.fileName) {
    const dot = state.fileName.lastIndexOf('.');
    const base = dot > 0 ? state.fileName.slice(0, dot) : state.fileName;
    const ext = dot > 0 ? state.fileName.slice(dot) : (state.isSrt ? '.srt' : '.txt');
    return base + '.' + suffix + ext;
  }
  return 'converted.' + suffix + (state.isSrt ? '.srt' : '.txt');
}

el('openFileBtn').onclick = () => el('fileInput').click();
el('fileInput').onchange = () => {
  const file = el('fileInput').files?.[0];
  el('fileInput').value = '';
  if (file) loadLocalFile(file);
};

async function loadLocalFile(file) {
  const t = tDict();
  if (!ALLOWED_EXT_RE.test(file.name)) {
    showToast(t.toastFileType);
    return;
  }
  if (file.size > MAX_FILE_BYTES) {
    showToast(t.toastFileSize);
    return;
  }
  try {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    if (text.includes('\uFFFD')) {
      const tryEncodings = state.mode.startsWith('tw2') ? ['big5', 'gb18030'] : ['gb18030', 'big5'];
      for (const enc of tryEncodings) {
        try {
          const candidate = new TextDecoder(enc, { fatal: true }).decode(buf);
          if (!candidate.includes('\uFFFD')) {
            text = candidate;
            break;
          }
        } catch {
          // Fallback to UTF-8 text if encoding unsupported or invalid.
        }
      }
    }
    state.fileName = file.name;
    el('fileNameTag').textContent = file.name;
    el('fileNameTag').hidden = false;
    el('sourceInput').value = text;
    runConversion();
    showToast(formatMsg(t.toastFileLoaded, { name: file.name }));
  } catch {
    showToast(t.toastFileReadFail);
  }
}

el('downloadFileBtn').onclick = () => {
  const t = tDict();
  if (!state.lastOutput) {
    showToast(t.toastNothing);
    return;
  }
  const name = buildExportName();
  const blob = new Blob([state.lastOutput], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', name);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(formatMsg(t.toastDownloaded, { name }));
};

let dragDepth = 0;
function hasFiles(event) {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes('Files');
}
window.addEventListener('dragenter', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  el('dropOverlay').hidden = false;
});
window.addEventListener('dragover', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
});
window.addEventListener('dragleave', e => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) el('dropOverlay').hidden = true;
});
window.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  el('dropOverlay').hidden = true;
  const file = e.dataTransfer?.files?.[0];
  if (file) loadLocalFile(file);
});

// Share tool (R053: personal utility -> inside Help dialog, zero user text ever included!)
el('shareBtn').onclick = async () => {
  const t = tDict();
  const lang = currentLang();
  const canonical = location.protocol === 'file:'
    ? 'https://peterkuo.github.io/zh-convert/?lang=' + encodeURIComponent(lang)
    : location.origin + location.pathname + (choice ? '?lang=' + encodeURIComponent(choice) : '');
  try {
    if (navigator.share) {
      await navigator.share({ title: t.appTitle, url: canonical });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }
  const ok = await copyTextSafe(canonical);
  showToast(ok ? t.toastShared : t.toastCopyFail);
};

// Help & keyboard shortcuts
el('help').onclick = () => dialog.showModal();
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !dialog.open && !el('diffInspect').hidden) {
    closeInspect();
    return;
  }
  const activeTag = document.activeElement?.tagName;
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) && !dialog.open) {
    e.preventDefault();
    dialog.showModal();
  }
});

// Boot
renderVersion();
loadPrefs();
syncControls();
translate();
