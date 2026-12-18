(() => {
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const $ = id => document.getElementById(id);
const canvas = $('stage'), ctx = canvas.getContext('2d'), overlay = $('overlay'), wrap = $('stageWrap');
const imgCache = new Map();

function defaultState() {
  const s = { v: 2, w: 1920, h: 1080, bgColor: '#1b1b2f', bgImage: null,
    font: 'Segoe UI', size: 40, color: '#ffffff', days: [], sel: null, image: null };
  s.header = { id: 'header', x: 20, y: 30, w: 1880, h: 150, title: 'My Stream Schedule', text: '',
    bgImage: null, boxColor: '#000000', opacity: 0, font: null, size: 80, color: null };
  const gap = 20, cw = (1920 - gap * 5) / 4, ch = 400, total3 = 3 * cw + 2 * gap;
  DAYS.forEach((d, i) => {
    const row = i < 4 ? 0 : 1, col = row ? i - 4 : i, x0 = row ? (1920 - total3) / 2 : gap;
    s.days.push({ id: i, x: x0 + col * (cw + gap), y: 200 + row * (ch + gap), w: cw, h: ch, title: d, text: 'OFF',
      bgImage: null, boxColor: '#000000', opacity: 0.45, font: null, size: null, color: null });
  });
  return s;
}
let S = defaultState();
try { const saved = localStorage.getItem('streamSchedule'); if (saved) { const p = JSON.parse(saved); if (p.v === 2) S = Object.assign(defaultState(), p); } } catch (e) {}
if (!Array.isArray(S.books)) S.books = [];
const save = () => { try { localStorage.setItem('streamSchedule', JSON.stringify(S)); } catch (e) {} };

// ---- text styles (bold / italic / outline / shadow) ----
// [data key, id suffix, kind]; details-role keys are prefixed with "t" (tBold, tOutlineColor, ...); defaults live on S.
const STYLE = [['bold','Bold','c'],['italic','Italic','c'],['outline','Out','c'],['outlineColor','OutC','v'],['outlineW','OutW','n'],
  ['shadow','Shd','c'],['shadowColor','ShdC','v'],['shadowX','ShdX','n'],['shadowY','ShdY','n'],['shadowBlur','ShdB','n']];
const DEF = { bold: false, italic: false, outline: false, outlineColor: '#000000', outlineW: 4, shadow: false, shadowColor: '#000000', shadowX: 3, shadowY: 3, shadowBlur: 6 };
const skey = (role, n) => role === 't' ? 't' + n[0].toUpperCase() + n.slice(1) : n;
function stv(d, role, n) {
  let v = d[skey(role, n)]; if (v == null) v = S[n];
  if (v == null) v = (n === 'bold' && role === 'd') ? true : DEF[n]; // titles have always been bold
  return v;
}
const styleOf = (d, role) => { const o = {}; STYLE.forEach(([n]) => o[n] = stv(d, role, n)); return o; };
const fontStr = (st, size, font) => `${st.italic ? 'italic ' : ''}${st.bold ? 'bold ' : ''}${size}px "${font}"`;
function drawText(t, x, y, maxW, st) {
  ctx.save(); ctx.lineJoin = 'round';
  const shadow = () => { ctx.shadowColor = st.shadowColor; ctx.shadowOffsetX = st.shadowX; ctx.shadowOffsetY = st.shadowY; ctx.shadowBlur = st.shadowBlur; };
  if (st.outline && st.outlineW > 0) {
    if (st.shadow) shadow();
    ctx.lineWidth = st.outlineW * 2; ctx.strokeStyle = st.outlineColor; ctx.strokeText(t, x, y, maxW);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  } else if (st.shadow) shadow();
  ctx.fillText(t, x, y, maxW);
  ctx.restore();
}

// ---- drop shadow for boxes and the image: on/off, color, X, Y, blur, opacity (keys live on the box / image object) ----
const SH = [['shOn','On','c',false],['shColor','C','v','#000000'],['shX','X','n',6],['shY','Y','n',6],['shBlur','B','n',12],['shOp','O','n',0.6]];
const SH_KEYS = SH.map(([k]) => k);
const shv = (o, k) => o[k] ?? SH.find(a => a[0] === k)[3];
const copyShadow = (to, from) => SH_KEYS.forEach(k => to[k] = from[k]);
function rgba(hex, a) { const n = parseInt(String(hex).slice(1), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
function applyShadow(o) {
  ctx.shadowColor = rgba(shv(o, 'shColor'), shv(o, 'shOp')); ctx.shadowOffsetX = shv(o, 'shX'); ctx.shadowOffsetY = shv(o, 'shY'); ctx.shadowBlur = Math.max(0, shv(o, 'shBlur'));
}
function shadowHTML(pfx) {
  const n = (k, label, extra) => `<label>${label} <input type="number" id="${pfx}${k}" ${extra}></label>`;
  return `<label><input type="checkbox" id="${pfx}shOn"> Shadow</label><label>Shadow color <input type="color" id="${pfx}shC"></label>` +
    n('shX', 'Shadow X', 'step="1"') + n('shY', 'Shadow Y', 'step="1"') + n('shB', 'Shadow blur', 'min="0" step="1"') +
    `<label>Shadow opacity <input type="range" id="${pfx}shO" min="0" max="1" step="0.05"></label>`;
}
function fillShadow(pfx, o) {
  SH.forEach(([k, id, kind]) => { const el = $(pfx + 'sh' + id), v = shv(o, k); if (kind === 'c') el.checked = v; else el.value = v; });
}
function bindShadow(pfx, get, after) {
  SH.forEach(([k, id, kind]) => $(pfx + 'sh' + id).addEventListener('input', () => {
    const o = get(); if (!o) return; const el = $(pfx + 'sh' + id);
    const v = kind === 'c' ? el.checked : kind === 'v' ? el.value : parseFloat(el.value); if (v !== v) return;
    o[k] = v; (after || (() => {}))(); draw(); save();
  }));
}

function loadImg(src) {
  if (!src) return null;
  let e = imgCache.get(src);
  if (!e) { e = new Image(); e.onload = draw; e.src = src; imgCache.set(src, e); }
  return e.complete && e.naturalWidth ? e : null;
}
function fit(img, x, y, w, h, mode) {
  if (mode === 'cover') return cover(img, x, y, w, h);
  if (mode === 'contain') {
    const r = Math.min(w / img.naturalWidth, h / img.naturalHeight), dw = img.naturalWidth * r, dh = img.naturalHeight * r;
    return ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  ctx.drawImage(img, x, y, w, h); // 'stretch' (default): whole image fits the space exactly
}
function cover(img, x, y, w, h) {
  const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / r, sh = h / r;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
function wrapLines(text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? line + ' ' + word : word;
      if (line && ctx.measureText(t).width > maxW) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}
function drawDay(d) {
  const r = 16;
  if (shv(d, 'shOn')) { // shadow only outside the box so a see-through box doesn't show it underneath
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); ctx.roundRect(d.x, d.y, d.w, d.h, r); ctx.clip('evenodd');
    applyShadow(d); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(d.x, d.y, d.w, d.h, r); ctx.fill(); ctx.restore();
  }
  ctx.save();
  ctx.beginPath(); ctx.roundRect(d.x, d.y, d.w, d.h, r); ctx.clip();
  ctx.globalAlpha = d.opacity; ctx.fillStyle = d.boxColor; ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.globalAlpha = 1;
  const img = loadImg(d.bgImage); if (img) fit(img, d.x, d.y, d.w, d.h, d.bgFit || 'stretch');
  ctx.restore();
  if ((d.borderW || 0) > 0 && (d.borderOp ?? 1) > 0) {
    ctx.save(); ctx.globalAlpha = d.borderOp ?? 1; ctx.strokeStyle = d.borderColor || '#ffffff'; ctx.lineWidth = d.borderW;
    ctx.beginPath(); ctx.roundRect(d.x + d.borderW / 2, d.y + d.borderW / 2, d.w - d.borderW, d.h - d.borderW, Math.max(0, r - d.borderW / 2)); ctx.stroke(); ctx.restore();
  }
  const font = d.font || S.font, size = d.size || S.size, color = d.color || S.color;
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const tt = d.ttl || { x: 12, y: 20, w: d.w - 24 };
  const maxW = Math.max(10, tt.w), cx = d.x + tt.x + maxW / 2;
  let y = d.y + tt.y;
  const ts = styleOf(d, 'd'), ds = styleOf(d, 't');
  ctx.font = fontStr(ts, size, font);
  const tl = wrapLines(d.title, maxW);
  for (const l of tl) { drawText(l, cx, y, maxW, ts); y += size * 1.25; }
  d._ttH = tl.length * size * 1.25;
  // details default spot is below the default title position, so moving the title never drags it along
  const defTitleBottom = 20 + wrapLines(d.title, d.w - 24).length * size * 1.25 + size * 0.4;
  const t = detRect(d, defTitleBottom);
  const tFont = d.tFont || font, tSize = d.tSize || Math.round(size * 0.8);
  ctx.fillStyle = d.tColor || color;
  ctx.font = fontStr(ds, tSize, tFont);
  ctx.save(); ctx.beginPath(); ctx.rect(d.x + t.x, d.y + t.y, t.w, t.h); ctx.clip();
  const dMax = Math.max(10, t.w - 24); let ty = d.y + t.y;
  for (const l of wrapLines(d.text, dMax)) { drawText(l, d.x + t.x + t.w / 2, ty, dMax, ds); ty += tSize * 1.25; }
  ctx.restore();
}
// Details box rect, relative to its day box. Until moved/resized it follows the default spot under the title.
function detRect(d, titleBottom) {
  if (d.det) return d.det;
  const y = titleBottom ?? d._autoY ?? 100;
  d._autoY = y;
  return { x: 12, y, w: Math.max(10, d.w - 24), h: Math.max(10, d.h - y - 12) };
}
const detOf = d => { const t = detRect(d); return d.det || { ...t }; };
const ttlOf = d => d.ttl || { x: 12, y: 20, w: Math.max(10, d.w - 24), h: d._ttH || 50 };
const ownTtl = d => { if (!d.ttl) d.ttl = { x: 12, y: 20, w: Math.max(10, d.w - 24) }; d.ttl.h = d._ttH || 50; return d.ttl; };
const ownDet = d => d.det || (d.det = { ...detRect(d) });
// Main background image rect: movable/resizable; defaults to the whole canvas.
function bgBox() {
  if (!S.bgImage) return null;
  if (!S.bgRect) S.bgRect = { x: 0, y: 0, w: S.w, h: S.h };
  S.bgRect.id = 'bg'; return S.bgRect;
}
const setBgImage = v => { S.bgImage = v; if (!v) { S.bgRect = null; if (S.sel === 'bg') S.sel = null; } else if (!S.bgRect) S.bgRect = { x: 0, y: 0, w: S.w, h: S.h }; syncBg(); placeBoxes(); };
const items = () => [S.header, ...S.days];
function draw() {
  if (canvas.width !== S.w) canvas.width = S.w;
  if (canvas.height !== S.h) canvas.height = S.h;
  ctx.clearRect(0, 0, S.w, S.h);
  ctx.fillStyle = S.bgColor; ctx.fillRect(0, 0, S.w, S.h);
  const bg = loadImg(S.bgImage), bb = bgBox(); if (bg && bb) fit(bg, bb.x, bb.y, bb.w, bb.h, S.bgFit || 'stretch');
  items().forEach(drawDay);
  if (S.image) { const im = loadImg(S.image.src); if (im) { ctx.save(); if (shv(S.image, 'shOn')) applyShadow(S.image); ctx.drawImage(im, S.image.x, S.image.y, S.image.w, S.image.h); ctx.restore(); } }
}

// ---- overlay (drag / resize) ----
function scale() { return canvas.getBoundingClientRect().width / S.w; }
function layout() {
  const ws = $('workspace'), aw = ws.clientWidth - 40, ah = ws.clientHeight - 40;
  const k = Math.min(aw / S.w, ah / S.h);
  wrap.style.width = S.w * k + 'px'; wrap.style.height = S.h * k + 'px';
  placeBoxes();
}
function placeBoxes() {
  const k = scale();
  overlay.innerHTML = '';
  placeBgBox();
  items().forEach(d => {
    const el = document.createElement('div');
    el.className = 'day' + (S.sel === d.id ? ' sel' : '');
    Object.assign(el.style, { left: d.x * k + 'px', top: d.y * k + 'px', width: d.w * k + 'px', height: d.h * k + 'px' });
    ['nw', 'ne', 'sw', 'se'].forEach(c => { const h = document.createElement('div'); h.className = 'h ' + c; h.dataset.c = c; el.appendChild(h); });
    el.addEventListener('pointerdown', e => startDrag(e, d, e.target.dataset.c || null, false));
    overlay.appendChild(el);
    if (S.sel === d.id) {
      const t = detOf(d), de = document.createElement('div');
      de.className = 'det'; de.title = 'Details box: drag to move, drag corners to resize';
      Object.assign(de.style, { left: (d.x + t.x) * k + 'px', top: (d.y + t.y) * k + 'px', width: t.w * k + 'px', height: t.h * k + 'px' });
      ['nw', 'ne', 'sw', 'se'].forEach(c => { const h = document.createElement('div'); h.className = 'h ' + c; h.dataset.c = c; de.appendChild(h); });
      de.addEventListener('pointerdown', e => { e.stopPropagation(); startDrag(e, d, e.target.dataset.c || null, true); });
      overlay.appendChild(de);
      const tt = ttlOf(d), te = document.createElement('div');
      te.className = 'det ttl'; te.title = 'Title box: drag to move, drag corners to resize width';
      Object.assign(te.style, { left: (d.x + tt.x) * k + 'px', top: (d.y + tt.y) * k + 'px', width: tt.w * k + 'px', height: (d._ttH || 50) * k + 'px' });
      ['nw', 'ne', 'sw', 'se'].forEach(c => { const h = document.createElement('div'); h.className = 'h ' + c; h.dataset.c = c; te.appendChild(h); });
      te.addEventListener('pointerdown', e => { e.stopPropagation(); startDrag(e, d, e.target.dataset.c || null, 'ttl'); });
      overlay.appendChild(te);
    }
  });
  placeImageBox();
}
function placeBgBox() {
  const m = bgBox(); if (!m) return;
  const k = scale(), el = document.createElement('div');
  el.className = 'day bgbox' + (S.sel === 'bg' ? ' sel' : '');
  Object.assign(el.style, { left: m.x * k + 'px', top: m.y * k + 'px', width: m.w * k + 'px', height: m.h * k + 'px' });
  ['nw', 'ne', 'sw', 'se'].forEach(c => { const h = document.createElement('div'); h.className = 'h ' + c; h.dataset.c = c; el.appendChild(h); });
  el.addEventListener('pointerdown', e => startDrag(e, m, e.target.dataset.c || null, false));
  overlay.appendChild(el);
}
function syncBg() {
  const m = bgBox(); $('bgControls').hidden = !m;
  if (!m) return;
  $('bW').value = Math.round(m.w); $('bH').value = Math.round(m.h); $('bX').value = Math.round(m.x); $('bY').value = Math.round(m.y);
}
function placeImageBox() {
  const m = S.image; if (!m) return;
  const k = scale(), el = document.createElement('div');
  el.className = 'day' + (S.sel === 'image' ? ' sel' : '');
  Object.assign(el.style, { left: m.x * k + 'px', top: m.y * k + 'px', width: m.w * k + 'px', height: m.h * k + 'px' });
  ['nw', 'ne', 'sw', 'se'].forEach(c => { const h = document.createElement('div'); h.className = 'h ' + c; h.dataset.c = c; el.appendChild(h); });
  el.addEventListener('pointerdown', e => startDrag(e, m, e.target.dataset.c || null, false));
  overlay.appendChild(el);
}
// Once the header's details box has been placed, moving/resizing the header box leaves the details where they are.
function keepDetails(d, dx, dy) { if (isHdr(d) && (dx || dy)) [d.det, d.ttl].forEach(r => { if (r) { r.x -= dx; r.y -= dy; } }); }
function startDrag(e, owner, corner, isDet) {
  e.preventDefault(); if (S.sel !== owner.id) select(owner.id);
  const d = isDet === 'ttl' ? ownTtl(owner) : isDet ? ownDet(owner) : owner;
  const k = scale(), sx = e.clientX, sy = e.clientY, o = { x: d.x, y: d.y, w: d.w, h: d.h }, MIN = isDet === 'ttl' ? 40 : isDet ? 20 : 60;
  const move = ev => {
    const dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k;
    const px = d.x, py = d.y;
    if (!corner) { d.x = o.x + dx; d.y = o.y + dy; }
    else {
      if (corner.includes('e')) d.w = Math.max(MIN, o.w + dx);
      if (corner.includes('s')) d.h = Math.max(MIN, o.h + dy);
      if (corner.includes('w')) { const w = Math.max(MIN, o.w - dx); d.x = o.x + o.w - w; d.w = w; }
      if (corner.includes('n')) { const h = Math.max(MIN, o.h - dy); d.y = o.y + o.h - h; d.h = h; }
    }
    if (!isDet) keepDetails(d, d.x - px, d.y - py);
    draw(); placeBoxes(); syncGeom(owner);
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
}

// ---- controls ----
let pickTarget = null;
function styleHTML(role) {
  const c = (n, label) => `<label><input type="checkbox" id="${role}${n}"> ${label}</label>`;
  const num = (n, label, min) => `<label>${label} <input type="number" id="${role}${n}" min="${min}" step="1"></label>`;
  return `<div class="fs"><div class="checks">${c('Bold', 'Bold')}${c('Italic', 'Italic')}${c('Out', 'Outline')}${c('Shd', 'Shadow')}</div>` +
    `<div class="sub"><label>Outline color <input type="color" id="${role}OutC"></label>${num('OutW', 'Outline width', 0)}</div>` +
    `<div class="sub"><label>Shadow color <input type="color" id="${role}ShdC"></label>${num('ShdX', 'Shadow X', -200)}${num('ShdY', 'Shadow Y', -200)}${num('ShdB', 'Shadow blur', 0)}</div></div>`;
}
$('dayShadow').innerHTML = shadowHTML('');
$('imgShadow').innerHTML = shadowHTML('i');
document.querySelectorAll('.fstyle').forEach(e => e.innerHTML = styleHTML(e.dataset.role));
function fillStyle(p, role, obj) {
  STYLE.forEach(([n, id, kind]) => { const el = $(p + role + id), v = role === 'def' ? (obj[n] ?? DEF[n]) : stv(obj, role, n);
    if (kind === 'c') el.checked = !!v; else el.value = v; });
}
function bindStyle(p, role, get) {
  STYLE.forEach(([n, id, kind]) => $(p + role + id).addEventListener('input', () => {
    const o = get(); if (!o) return; const el = $(p + role + id);
    let v = kind === 'c' ? el.checked : kind === 'v' ? el.value : parseFloat(el.value);
    if (kind === 'n') { if (isNaN(v)) return; if (n === 'outlineW' || n === 'shadowBlur') v = Math.max(0, v); }
    o[role === 'def' ? n : skey(role, n)] = v; draw(); save();
  }));
}
const styleKeys = () => ['d', 't'].flatMap(r => STYLE.map(([n]) => skey(r, n)));
const clearStyles = d => styleKeys().forEach(k => d[k] = null);
async function pickImage(cb, askAll) {
  const r = await window.api.pickImage(askAll);
  if (r) { cb(r.data, r.all); draw(); save(); }
}
$('fileInput').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f || !pickTarget) return;
  const r = new FileReader(); r.onload = () => { pickTarget(r.result); draw(); save(); }; r.readAsDataURL(f);
});
const sel = () => items().find(d => d.id === S.sel) || (S.sel === 'image' ? S.image : null) || (S.sel === 'bg' ? bgBox() : null);
function select(id) { S.sel = id; refreshPanel(); placeBoxes(); }
const isHdr = d => d && d.id === 'header';
const selDay = () => { const d = sel(); return d && !isHdr(d) && d.id !== 'image' && d.id !== 'bg' ? d : null; };
function syncGeom(d) {
  if (!d) return;
  if (d.id === 'image') return syncImage();
  if (d.id === 'bg') return syncBg();
  const p = isHdr(d) ? 'h_' : '';
  $(p + 'dW').value = Math.round(d.w); $(p + 'dH').value = Math.round(d.h);
  $(p + 'dX').value = Math.round(d.x); $(p + 'dY').value = Math.round(d.y);
  const tt = ttlOf(d); $(p + 'ttW').value = Math.round(tt.w); $(p + 'ttX').value = Math.round(tt.x); $(p + 'ttY').value = Math.round(tt.y);
  const t = detOf(d);
  $(p + 'tW').value = Math.round(t.w); $(p + 'tH').value = Math.round(t.h);
  $(p + 'tX').value = Math.round(t.x); $(p + 'tY').value = Math.round(t.y);
}
// ---- image overlay (hidden until a picture is uploaded) ----
function syncImage() {
  const m = S.image; $('imgControls').hidden = !m; $('imgHint').hidden = !!m;
  if (!m) return;
  fillShadow('i', m);
  $('iW').value = Math.round(m.w); $('iH').value = Math.round(m.h); $('iX').value = Math.round(m.x); $('iY').value = Math.round(m.y);
}
function uploadImage() {
  pickImage(src => {
    const im = new Image();
    im.onload = () => {
      const r = Math.min(1, (S.w * 0.5) / im.naturalWidth, (S.h * 0.5) / im.naturalHeight);
      const w = im.naturalWidth * r, h = im.naturalHeight * r;
      const old = S.image;
      S.image = old ? { ...old, src, w, h } : { src, w, h, x: (S.w - w) / 2, y: (S.h - h) / 2 };
      S.image.id = 'image'; S.sel = 'image';
      syncImage(); refreshPanel(); draw(); placeBoxes(); save();
    };
    im.src = src;
  });
}
function removeImage() { S.image = null; if (S.sel === 'image') S.sel = null; syncImage(); refreshPanel(); draw(); placeBoxes(); save(); }
[['iW', 'w', 10], ['iH', 'h', 10], ['iX', 'x', -99999], ['iY', 'y', -99999]].forEach(([id, key, min]) => $(id).addEventListener('input', () => {
  const n = parseFloat($(id).value); if (!S.image || isNaN(n)) return;
  S.image[key] = Math.max(min, n); draw(); placeBoxes(); save();
}));
bindShadow('i', () => S.image);
$('iUpload').onclick = uploadImage; $('iClear').onclick = removeImage;
$('ipClose').onclick = () => $('imagePanel').hidden = true;
function fillBox(p, d) {
  $(p + 'dTitle').value = d.title; $(p + 'dText').value = d.text;
  fillFontSelect($(p + 'dFont'), d.font, true); fillFontSelect($(p + 'tFont'), d.tFont, true);
  $(p + 'tSize').value = d.tSize || ''; $(p + 'tColor').value = d.tColor || d.color || S.color;
  $(p + 'dSize').value = d.size || ''; $(p + 'dColor').value = d.color || S.color;
  fillStyle(p, 'd', d); fillStyle(p, 't', d);
  syncGeom(d);
  $(p + 'dBorderColor').value = d.borderColor || '#ffffff'; $(p + 'dBorderW').value = d.borderW || 0; $(p + 'dBorderOp').value = d.borderOp ?? 1;
  $(p + 'dFit').value = d.bgFit || 'stretch';
  fillShadow(p, d);
  $(p + 'dBox').value = d.boxColor; $(p + 'dOpacity').value = d.opacity;
}
let refreshPanel = function () {
  $('stageSize').value = `${S.w}x${S.h}`; $('bgColor').value = S.bgColor; $('bgFit').value = S.bgFit || 'stretch';
  fillFontSelect($('font'), S.font, false); $('fontSize').value = S.size; $('fontColor').value = S.color; fillStyle('', 'def', S);
  fillBox('h_', S.header);
  syncImage(); syncBg();
  const d = selDay();
  $('dayControls').hidden = !d; $('dayHint').hidden = !!d; $('dayName').textContent = d ? d.title : 'none';
  if (d) fillBox('', d);
};
const on = (id, ev, fn) => $(id).addEventListener(ev, () => { fn(); draw(); save(); });
on('stageSize', 'change', () => { const [w, h] = $('stageSize').value.split('x').map(Number);
  const kx = w / S.w, ky = h / S.h; items().forEach(d => { d.x *= kx; d.w *= kx; d.y *= ky; d.h *= ky; if (d.ttl) { d.ttl.x *= kx; d.ttl.w *= kx; d.ttl.y *= ky; } if (d.det) { d.det.x *= kx; d.det.w *= kx; d.det.y *= ky; d.det.h *= ky; } });
  if (S.bgRect) { S.bgRect.x *= kx; S.bgRect.w *= kx; S.bgRect.y *= ky; S.bgRect.h *= ky; }
  S.w = w; S.h = h; layout(); });
on('bgColor', 'input', () => S.bgColor = $('bgColor').value);
on('bgFit', 'change', () => S.bgFit = $('bgFit').value);
on('font', 'change', () => S.font = $('font').value || 'Segoe UI');
on('fontSize', 'input', () => S.size = +$('fontSize').value || 40);
on('fontColor', 'input', () => S.color = $('fontColor').value);
bindStyle('', 'def', () => S);
$('applyAll').onclick = () => { S.days.forEach(d => { d.font = d.size = d.color = null; clearStyles(d); }); S.header.font = S.header.color = null; clearStyles(S.header); refreshPanel(); draw(); save(); };
function bindBox(p, get) {
  const o = (id, ev, fn) => $(p + id).addEventListener(ev, () => { const d = get(); if (!d) return; fn(d); draw(); save(); });
  const v = id => $(p + id).value;
  o('dTitle', 'input', d => { d.title = v('dTitle'); if (!p) $('dayName').textContent = d.title; });
  bindStyle(p, 'd', get); bindStyle(p, 't', get); bindShadow(p, get);
  o('dText', 'input', d => d.text = v('dText'));
  o('dFit', 'change', d => d.bgFit = v('dFit'));
  o('dBorderColor', 'input', d => d.borderColor = v('dBorderColor'));
  o('dBorderW', 'input', d => d.borderW = Math.max(0, +v('dBorderW') || 0));
  o('dBorderOp', 'input', d => d.borderOp = +v('dBorderOp'));
  o('tFont', 'change', d => d.tFont = v('tFont') || null);
  o('tSize', 'input', d => d.tSize = +v('tSize') || null);
  o('tColor', 'input', d => d.tColor = v('tColor'));
  o('dFont', 'change', d => d.font = v('dFont') || null);
  o('dSize', 'input', d => d.size = +v('dSize') || null);
  o('dColor', 'input', d => d.color = v('dColor'));
  o('dBox', 'input', d => d.boxColor = v('dBox'));
  o('dOpacity', 'input', d => d.opacity = +v('dOpacity'));
  [['dW', 'w', 60], ['dH', 'h', 60], ['dX', 'x', -99999], ['dY', 'y', -99999]].forEach(([id, key, min]) => $(p + id).addEventListener('input', () => {
    const d = get(), n = parseFloat(v(id)); if (!d || isNaN(n)) return;
    const ox = d.x, oy = d.y; d[key] = Math.max(min, n); keepDetails(d, d.x - ox, d.y - oy); draw(); placeBoxes(); syncGeom(d); save();
  }));
  [['tW', 'w', 20], ['tH', 'h', 20], ['tX', 'x', -99999], ['tY', 'y', -99999]].forEach(([id, key, min]) => $(p + id).addEventListener('input', () => {
    const d = get(), n = parseFloat(v(id)); if (!d || isNaN(n)) return;
    ownDet(d)[key] = Math.max(min, n); draw(); placeBoxes(); save();
  }));
  [['ttW', 'w', 40], ['ttX', 'x', -99999], ['ttY', 'y', -99999]].forEach(([id, key, min]) => $(p + id).addEventListener('input', () => {
    const d = get(), n = parseFloat(v(id)); if (!d || isNaN(n)) return;
    ownTtl(d)[key] = Math.max(min, n); draw(); placeBoxes(); save();
  }));
  $(p + 'ttAuto').onclick = () => { const d = get(); if (!d) return; d.ttl = null; draw(); syncGeom(d); placeBoxes(); save(); };
  $(p + 'tAuto').onclick = () => { const d = get(); if (!d) return; d.det = null; draw(); syncGeom(d); placeBoxes(); save(); };
  $(p + 'dReset').onclick = () => { const d = get(); if (!d) return; d.font = d.size = d.color = d.tFont = d.tSize = d.tColor = null; clearStyles(d); refreshPanel(); draw(); save(); };
  $(p + 'dUpload').onclick = () => { const d = get(); if (d) uploadDay(d); };
  $(p + 'dClear').onclick = () => { const d = get(); if (d) clearDay(d); };
}
// the header box has its own copy of the box controls in the Header menu panel
$('headerControls').innerHTML = $('dayControls').innerHTML.replace(/ id="(\w+)"/g, ' id="h_$1"');
['sameSize', 'sameTextColor', 'sameColor'].forEach(id => { const e = $('h_' + id); if (e) e.remove(); });
bindBox('', selDay); bindBox('h_', () => S.header);
$('sameSize').onclick = () => {
  const d = selDay(); if (!d) return;
  S.days.forEach(o => { o.w = d.w; o.h = d.h; o.det = d.det ? { ...d.det } : null; o.ttl = d.ttl ? { ...d.ttl } : null; });
  draw(); placeBoxes(); save();
};
$('sameTextColor').onclick = () => {
  const d = selDay(); if (!d) return;
  const title = d.color || S.color, details = d.tColor || title;
  S.days.forEach(o => { o.color = title; o.tColor = details; styleKeys().forEach(k => o[k] = d[k] ?? null); });
  draw(); save();
};
$('sameColor').onclick = () => {
  const d = selDay(); if (!d) return;
  S.days.forEach(o => { o.boxColor = d.boxColor; o.opacity = d.opacity; o.borderColor = d.borderColor; o.borderW = d.borderW; o.borderOp = d.borderOp; copyShadow(o, d); });
  draw(); save();
};
window.api.onMenu(async action => {
  if (action === 'export') return doExport();
  const togglePanel = id => { ['boxPanel', 'headerPanel', 'canvasPanel', 'imagePanel', 'booksPanel'].forEach(p => { if (p !== id) $(p).hidden = true; }); $(id).hidden = !$(id).hidden; };
  if (action === 'box') return togglePanel('boxPanel');
  if (action === 'header') return togglePanel('headerPanel');
  if (action === 'canvas') return togglePanel('canvasPanel');
  if (action === 'image') return togglePanel('imagePanel');
  if (action === 'books') return togglePanel('booksPanel');
  if (action === 'image-upload') return uploadImage();
  if (action === 'image-clear') return removeImage();
  if (action === 'header-upload') return uploadDay(S.header);
  if (action === 'header-clear') return clearDay(S.header);
  if (action === 'bg-upload') return pickImage(v => setBgImage(v));
  if (action === 'bg-clear') { setBgImage(null); draw(); save(); return; }
  const d = selDay();
  if (!d) { alert('Click a day on the canvas first.'); return; }
  if (action === 'day-upload') uploadDay(d);
  if (action === 'day-clear') clearDay(d);
});
function uploadDay(d) {
  pickImage((v, all) => { if (all) S.days.forEach(o => { o.bgImage = v; o.bgFit = d.bgFit; o.boxColor = d.boxColor; o.opacity = d.opacity; o.borderColor = d.borderColor; o.borderW = d.borderW; o.borderOp = d.borderOp; copyShadow(o, d); }); else d.bgImage = v; }, d.id !== 'header');
}
async function clearDay(d) {
  const choice = d.id === 'header' ? 'one' : await window.api.confirmClearAll();
  if (choice === 'cancel') return;
  if (choice === 'all') S.days.forEach(o => o.bgImage = null); else d.bgImage = null;
  draw(); save();
}
$('cpClose').onclick = () => $('canvasPanel').hidden = true;
$('cUpload').onclick = () => pickImage(v => setBgImage(v));
$('cClear').onclick = () => { setBgImage(null); draw(); save(); };
[['bW', 'w', 10], ['bH', 'h', 10], ['bX', 'x', -99999], ['bY', 'y', -99999]].forEach(([id, key, min]) => $(id).addEventListener('input', () => {
  const n = parseFloat($(id).value), m = bgBox(); if (!m || isNaN(n)) return;
  m[key] = Math.max(min, n); draw(); placeBoxes(); save();
}));
$('bReset').onclick = () => { const m = bgBox(); if (!m) return; Object.assign(m, { x: 0, y: 0, w: S.w, h: S.h }); syncBg(); draw(); placeBoxes(); save(); };
$('export').onclick = doExport;
$('hpClose').onclick = () => $('headerPanel').hidden = true;
$('tpClose').onclick = () => $('boxPanel').hidden = true;
async function doExport() {
  draw();
  const p = await window.api.savePng(canvas.toDataURL('image/png'));
  if (p) alert('Saved to ' + p);
};
wrap.addEventListener('pointerdown', e => { if (e.target === wrap || e.target === overlay || e.target === canvas) select(null); });
addEventListener('resize', layout);

// font list: every font installed on this computer
let fontNames = [];
function fillFontSelect(sel, current, withDefault) {
  const names = fontNames.includes(current) || !current ? fontNames : [current, ...fontNames];
  sel.innerHTML = (withDefault ? '<option value="">(default)</option>' : '') +
    names.map(n => { const e = n.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      return `<option value="${e}" style="font-family:'${e}'">${e}</option>`; }).join('');
  sel.value = current || '';
}
function refreshFonts() {
  fillFontSelect($('font'), S.font, false);
  const d = selDay(); fillFontSelect($('dFont'), d && d.font, true); fillFontSelect($('tFont'), d && d.tFont, true);
  fillFontSelect($('h_dFont'), S.header.font, true); fillFontSelect($('h_tFont'), S.header.tFont, true);
}
(async () => {
  let names = [], err = null;
  try { const r = await window.api.listFonts(); names = r.fonts || []; err = r.error; } catch (e) { err = String(e); }
  if (!names.length) {
    try { if (window.queryLocalFonts) names = (await window.queryLocalFonts()).map(x => x.family); } catch (e) { err = (err || '') + ' ' + e; }
  }
  const found = names.length;
  if (!found) names = ['Segoe UI','Arial','Verdana','Tahoma','Georgia','Impact','Comic Sans MS','Courier New','Times New Roman','Trebuchet MS','Consolas'];
  fontNames = [...new Set(names.map(n => String(n).replace(/^"|"$/g, '').trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y));
  $('fontStatus').textContent = found ? `${found} installed fonts available.` : 'Could not read installed fonts (' + (err || 'unknown error') + '). Showing a basic list.';
  refreshFonts();
})();


// ---- book list (owned / Kindle+) ----
const esc = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const bookText = b => [b.title, b.author ? 'by ' + b.author : '', [b.owned ? 'Owned' : '', b.kindle ? 'Kindle+' : ''].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
const findBook = t => S.books.find(b => b.title.toLowerCase() === String(t).trim().toLowerCase());
function applyBook(d, b) { // writes the book into the day's details text
  d.book = { title: b.title, author: b.author || '', owned: !!b.owned, kindle: !!b.kindle };
  d.text = b.title || b.author ? bookText(d.book) : '';
  $('dText').value = d.text; draw(); save();
}
function fillBook(d) {
  const b = d.book || { title: '', author: '', owned: false, kindle: false };
  $('bkTitle').value = b.title; $('bkAuthor').value = b.author; $('bkOwned').checked = b.owned; $('bkKindle').checked = b.kindle;
}
function renderBooks() {
  $('bkList').innerHTML = S.books.map(b => `<option value="${esc(b.title)}">${esc(b.author)}</option>`).join('');
  $('bookHint').hidden = S.books.length > 0;
  const rows = $('bookRows'); rows.innerHTML = '';
  S.books.forEach((b, i) => {
    const r = document.createElement('div'); r.className = 'bookrow';
    r.innerHTML = `<div class="bt"><b>${esc(b.title)}</b>${b.author ? ' <span>by ' + esc(b.author) + '</span>' : ''}</div>` +
      `<label><input type="checkbox" data-k="owned"${b.owned ? ' checked' : ''}> Owned</label> <label><input type="checkbox" data-k="kindle"${b.kindle ? ' checked' : ''}> Kindle+</label>` +
      `<div class="row"><button data-a="use">Use on selected day</button><button data-a="del">Remove</button></div>`;
    r.querySelectorAll('input').forEach(el => el.addEventListener('input', () => { b[el.dataset.k] = el.checked; save(); }));
    r.querySelector('[data-a=use]').onclick = () => { const d = selDay(); if (!d) return alert('Click a day on the canvas first.'); applyBook(d, b); fillBook(d); };
    r.querySelector('[data-a=del]').onclick = () => { S.books.splice(i, 1); renderBooks(); save(); };
    rows.appendChild(r);
  });
}
function upsertBook(b) {
  b.title = b.title.trim(); if (!b.title) return;
  const e = findBook(b.title);
  if (e) Object.assign(e, b); else S.books.push({ id: Date.now() + Math.random(), ...b });
  S.books.sort((x, y) => x.title.localeCompare(y.title)); renderBooks(); save();
}
$('nbAdd').onclick = () => {
  const b = { title: $('nbTitle').value, author: $('nbAuthor').value.trim(), owned: $('nbOwned').checked, kindle: $('nbKindle').checked };
  if (!b.title.trim()) return; upsertBook(b);
  $('nbTitle').value = $('nbAuthor').value = ''; $('nbOwned').checked = $('nbKindle').checked = false;
};
const dayBook = () => ({ title: $('bkTitle').value, author: $('bkAuthor').value, owned: $('bkOwned').checked, kindle: $('bkKindle').checked });
['bkTitle', 'bkAuthor', 'bkOwned', 'bkKindle'].forEach(id => $(id).addEventListener('input', () => {
  const d = selDay(); if (!d) return;
  if (id === 'bkTitle') { const m = findBook($('bkTitle').value); if (m) { $('bkAuthor').value = m.author; $('bkOwned').checked = m.owned; $('bkKindle').checked = m.kindle; } }
  applyBook(d, dayBook());
}));
$('bkSave').onclick = () => upsertBook(dayBook());
$('bkClear').onclick = () => { const d = selDay(); if (!d) return; d.book = null; d.text = ''; $('dText').value = ''; fillBook(d); draw(); save(); };
$('bpClose').onclick = () => $('booksPanel').hidden = true;
const baseRefresh = refreshPanel;
refreshPanel = function () { baseRefresh(); const d = selDay(); if (d) fillBook(d); };
renderBooks();

refreshPanel(); layout(); draw();
})();
