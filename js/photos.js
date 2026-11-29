// Inspo photos: importing, and the full-screen viewer with colour dropper + crop.
import { rgbToHex } from './colour.js';
import { db, uid, canvasToBlob } from './store.js';
import { withImageType } from './cloud.js';

const MAX_EDGE = 2048;
/** iPhones cap the memory all canvases can use together and only free it slowly, so finished canvases are emptied right away. */
export function freeCanvas(c) { if (c) { c.width = 0; c.height = 0; } }
const freeBitmap = (b) => { try { b && b.close && b.close(); } catch (_) {} };

export async function importPhoto(file, keepAlpha = false) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  freeBitmap(bmp);
  const blob = await canvasToBlob(c, keepAlpha ? 'image/png' : 'image/jpeg', 0.9);
  freeCanvas(c);
  const rec = { id: uid(), blob, w, h, created: Date.now() };
  await db.put('photos', rec);
  return rec;
}

/** Decode a stored photo: a bitmap where the browser can, otherwise a plain <img> (iPhones can refuse one way and allow the other). */
export async function decodePhoto(rec) {
  if (!rec || !rec.blob) throw new Error('This photo is still downloading. Try again in a moment.');
  // some saved photos lost their file type, which Safari needs
  const blob = await withImageType(rec.blob);
  try { return await createImageBitmap(blob); } catch (_) { /* fall back below */ }
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
/** Load an <img> by its load event (Safari's img.decode() can fail on pictures that show fine). */
export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => (img.naturalWidth ? resolve(img) : reject(new Error('empty image')));
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = url;
  });
}

// cached per photo and version (a repaired photo gets a fresh picture)
const urlCache = new Map();
const verKey = (rec) => `${rec.id}:${rec.blob ? rec.blob.size : 0}`;
export function photoURL(rec) {
  const k = verKey(rec);
  if (!urlCache.has(k)) urlCache.set(k, URL.createObjectURL(rec.blob));
  return urlCache.get(k);
}

/** A lighter copy (longest side 900px) for the Board, so lots of photos stay quick to draw and drag. */
const thumbCache = new Map();
export function thumbURL(rec) {
  const k = verKey(rec);
  if (!thumbCache.has(k)) {
    thumbCache.set(k, (async () => {
      try {
        const bmp = await createImageBitmap(rec.blob);
        const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
        if (k >= 1) { freeBitmap(bmp); return photoURL(rec); }
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k);
        c.height = Math.round(bmp.height * k);
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(bmp, 0, 0, c.width, c.height);
        freeBitmap(bmp);
        const blob = await canvasToBlob(c, rec.sticker ? 'image/png' : 'image/jpeg', 0.88);
        freeCanvas(c);
        return URL.createObjectURL(blob);
      } catch (_) {
        return photoURL(rec);
      }
    })());
  }
  return thumbCache.get(k);
}

/**
 * Sticker cut-out: removes the background colour connected to the crop's edges
 * (works best on a plain or light background), with a soft edge.
 */
export function removeBackground(c) {
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  // background colour: average of the border
  let r = 0, gg = 0, b = 0, n = 0;
  const add = (x, y) => { const i = (y * W + x) * 4; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; };
  for (let x = 0; x < W; x += 2) { add(x, 0); add(x, H - 1); }
  for (let y = 0; y < H; y += 2) { add(0, y); add(W - 1, y); }
  r /= n; gg /= n; b /= n;
  const tol = 70;
  const near = (i) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - gg) + Math.abs(d[i + 2] - b) < tol * 1.6;
  const gone = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop();
    if (gone[p] || !near(p * 4)) continue;
    gone[p] = 1;
    const x = p % W, y = (p - x) / W;
    if (x > 0) stack.push(p - 1);
    if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W);
    if (y < H - 1) stack.push(p + W);
  }
  for (let p = 0; p < W * H; p++) {
    if (gone[p]) { d[p * 4 + 3] = 0; continue; }
    const x = p % W, y = (p - x) / W;
    const edge = (x > 0 && gone[p - 1]) || (x < W - 1 && gone[p + 1]) || (y > 0 && gone[p - W]) || (y < H - 1 && gone[p + W]);
    if (edge) d[p * 4 + 3] = 140;
  }
  g.putImageData(img, 0, 0);
}

/** The five main colours of an image (simple k-means on a small copy), most common first. */
export function extractPalette(source, k = 5) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data;
  const px = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  let cent = Array.from({ length: k }, (_, i) => px[Math.floor(((i + 0.5) / k) * px.length)].slice());
  let counts = new Array(k).fill(0);
  for (let it = 0; it < 8; it++) {
    const sum = cent.map(() => [0, 0, 0]);
    counts = new Array(k).fill(0);
    for (const p of px) {
      let best = 0, bd = Infinity;
      cent.forEach((q, j) => { const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < bd) { bd = dd; best = j; } });
      sum[best][0] += p[0]; sum[best][1] += p[1]; sum[best][2] += p[2]; counts[best]++;
    }
    cent = cent.map((q, j) => (counts[j] ? sum[j].map((v) => v / counts[j]) : q));
  }
  return cent.map((q, j) => ({ hex: rgbToHex({ r: q[0], g: q[1], b: q[2] }), n: counts[j] })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.hex);
}

export class PhotoViewer {
  constructor(root) {
    this.root = root;
    this.cv = root.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.loupe = root.querySelector('.loupe');
    this.loupeCv = this.loupe.querySelector('canvas');
    this.mode = 'pick';
    this.crop = null;
    this.drag = null;
    this.cv.addEventListener('pointerdown', (e) => this._down(e));
    this.cv.addEventListener('pointermove', (e) => this._move(e));
    this.cv.addEventListener('pointerup', (e) => this._up(e));
    this.cv.addEventListener('pointercancel', () => this._cancel());
    this.cv.addEventListener('lostpointercapture', (e) => { if (this.drag && this.drag.id === e.pointerId) this._up(e); });
    new ResizeObserver(() => this.isOpen && this._layout()).observe(this.cv);
  }

  async open(rec, handlers) {
    this.rec = rec;
    this.handlers = handlers;
    this._free();
    // Load the photo first. Only once it's ready is the app hidden behind it, so a photo that
    // can't be read never leaves a blank screen.
    const img = await decodePhoto(rec);
    if (this.rec !== rec) { freeBitmap(img); return false; } // another photo was opened meanwhile
    const iw = img.width, ih = img.height;
    const kk = Math.min(1, 1600 / Math.max(iw, ih));
    // the working copy is a plain canvas (iPhones don't all support resizing a bitmap while decoding)
    const src = document.createElement('canvas');
    src.width = Math.max(1, Math.round(iw * kk));
    src.height = Math.max(1, Math.round(ih * kk));
    const g = src.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, src.width, src.height);
    freeBitmap(img);
    if (img instanceof HTMLImageElement) img.src = '';
    this.bmp = src;
    this.src = src;
    this.srcCtx = g;
    const w = src.width, h = src.height;
    const cw = Math.min(w, h) * 0.5;
    this.crop = { x: (w - cw * 0.7) / 2, y: (h - cw) / 2, w: cw * 0.7, h: cw };
    this.isOpen = true;
    this.root.hidden = false;
    document.body.classList.add('viewer-open');
    this.fit = null;
    this.setMode('pick');
    this._layoutSoon();
    return true;
  }
  /** Lay out once the screen has its real size (it can be 0 for a frame on iPhone). */
  _layoutSoon(tries = 0) {
    requestAnimationFrame(() => {
      if (!this.isOpen) return;
      const r = this.cv.getBoundingClientRect();
      if ((r.width < 40 || r.height < 40) && tries < 30) { this._layoutSoon(tries + 1); return; }
      this._layout();
    });
  }

  close() {
    this.isOpen = false;
    document.body.classList.remove('viewer-open');
    this.root.hidden = true;
    this.loupe.hidden = true;
    this._free();
    this.drag = null;
    // shrink the on-screen canvas too until the next photo opens
    this.cv.width = 0;
    this.cv.height = 0;
  }
  _free() {
    if (this.bmp !== this.src) freeBitmap(this.bmp);
    freeCanvas(this.src);
    freeCanvas(this.preview);
    this.bmp = null;
    this.src = null;
    this.srcCtx = null;
    this.preview = null;
  }

  setMode(mode) {
    this.mode = mode;
    this.root.dataset.mode = mode;
    this.root.querySelectorAll('[data-vmode]').forEach((b) => b.classList.toggle('on', b.dataset.vmode === mode));
    this._draw();
  }

  _layout() {
    if (!this.bmp) return;
    const r = this.cv.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(r.width * this.dpr);
    this.cv.height = Math.round(r.height * this.dpr);
    const pad = 16;
    const s = Math.min((r.width - pad * 2) / this.bmp.width, (r.height - pad * 2) / this.bmp.height);
    this.fit = { s, x: (r.width - this.bmp.width * s) / 2, y: (r.height - this.bmp.height * s) / 2 };
    const pw = Math.max(1, Math.round(this.bmp.width * s * this.dpr)), ph = Math.max(1, Math.round(this.bmp.height * s * this.dpr));
    freeCanvas(this.preview);
    this.preview = document.createElement('canvas');
    this.preview.width = pw;
    this.preview.height = ph;
    const pg = this.preview.getContext('2d');
    pg.imageSmoothingQuality = 'high';
    pg.drawImage(this.bmp, 0, 0, pw, ph);
    this._draw();
  }
  /** Redraw at most once per screen refresh, however fast the finger moves. */
  _queueDraw() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this._draw(); });
  }

  _draw() {
    if (!this.bmp || !this.fit) return;
    const { ctx, dpr, fit } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.preview || this.bmp, fit.x, fit.y, this.bmp.width * fit.s, this.bmp.height * fit.s);
    if (this.mode === 'crop') {
      const c = this._cropScreen();
      ctx.fillStyle = 'rgba(60, 30, 40, 0.5)';
      ctx.beginPath();
      ctx.rect(fit.x, fit.y, this.bmp.width * fit.s, this.bmp.height * fit.s);
      ctx.rect(c.x, c.y, c.w, c.h);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(c.x + (c.w * i) / 3, c.y); ctx.lineTo(c.x + (c.w * i) / 3, c.y + c.h);
        ctx.moveTo(c.x, c.y + (c.h * i) / 3); ctx.lineTo(c.x + c.w, c.y + (c.h * i) / 3);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      for (const [x, y] of this._corners(c)) {
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d2577f';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }

  _cropScreen() {
    const { fit, crop } = this;
    return { x: fit.x + crop.x * fit.s, y: fit.y + crop.y * fit.s, w: crop.w * fit.s, h: crop.h * fit.s };
  }
  _corners(c) {
    return [[c.x, c.y], [c.x + c.w, c.y], [c.x, c.y + c.h], [c.x + c.w, c.y + c.h]];
  }
  _pt(e) {
    const r = this.cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  _toImg(p) {
    return { x: (p.x - this.fit.x) / this.fit.s, y: (p.y - this.fit.y) / this.fit.s };
  }

  _down(e) {
    e.preventDefault();
    if (this.drag && this.drag.id === e.pointerId) this.drag = null;
    if (this.drag && e.isPrimary) this.drag = null; // an earlier touch never finished: start fresh
    if (this.drag) return;
    try { this.cv.setPointerCapture(e.pointerId); } catch (_) {}
    const p = this._pt(e);
    if (this.mode === 'pick') {
      this.drag = { id: e.pointerId, type: 'pick' };
      this._pick(p);
      return;
    }
    const c = this._cropScreen();
    const corners = this._corners(c);
    const ci = corners.findIndex(([x, y]) => Math.hypot(p.x - x, p.y - y) < 34);
    const inside = p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
    if (ci >= 0) this.drag = { id: e.pointerId, type: 'corner', ci, p0: p, c0: { ...this.crop } };
    else if (inside) this.drag = { id: e.pointerId, type: 'move', p0: p, c0: { ...this.crop } };
    else this.drag = { id: e.pointerId, type: 'new', p0: p, c0: { ...this.crop } }; // outside: draw a new box from here
  }

  _move(e) {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const p = this._pt(e);
    if (d.type === 'pick') return this._pick(p);
    const s = this.fit.s;
    const dx = (p.x - d.p0.x) / s, dy = (p.y - d.p0.y) / s;
    const W = this.bmp.width, H = this.bmp.height;
    const c = { ...d.c0 };
    const min = 24 / s;
    if (d.type === 'new') {
      const ax = Math.max(0, Math.min(W, (d.p0.x - this.fit.x) / s)), ay = Math.max(0, Math.min(H, (d.p0.y - this.fit.y) / s));
      const bx = Math.max(0, Math.min(W, (p.x - this.fit.x) / s)), by = Math.max(0, Math.min(H, (p.y - this.fit.y) / s));
      if (Math.abs(bx - ax) < min || Math.abs(by - ay) < min) return; // too small yet: keep the old box
      Object.assign(c, { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) });
    } else if (d.type === 'move') {
      c.x = Math.max(0, Math.min(W - c.w, c.x + dx));
      c.y = Math.max(0, Math.min(H - c.h, c.y + dy));
    } else {
      const left = d.ci === 0 || d.ci === 2, topC = d.ci === 0 || d.ci === 1;
      let x1 = c.x, y1 = c.y, x2 = c.x + c.w, y2 = c.y + c.h;
      if (left) x1 = Math.max(0, Math.min(x2 - min, x1 + dx)); else x2 = Math.min(W, Math.max(x1 + min, x2 + dx));
      if (topC) y1 = Math.max(0, Math.min(y2 - min, y1 + dy)); else y2 = Math.min(H, Math.max(y1 + min, y2 + dy));
      Object.assign(c, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
    }
    this.crop = c;
    this._queueDraw();
  }

  _up(e) {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (d.type === 'pick') {
      this.loupe.hidden = true;
      if (this.picked) this.handlers.onPick(this.picked);
    }
  }
  _cancel() {
    this.drag = null;
    this.loupe.hidden = true;
  }

  _pick(p) {
    const ip = this._toImg(p);
    const x = Math.round(ip.x), y = Math.round(ip.y);
    if (x < 1 || y < 1 || x >= this.src.width - 1 || y >= this.src.height - 1) {
      this.picked = null;
      this.loupe.hidden = true;
      return;
    }
    const d = this.srcCtx.getImageData(x - 1, y - 1, 3, 3).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    this.picked = rgbToHex({ r: r / 9, g: g / 9, b: b / 9 });
    // loupe: magnified view above the finger
    const L = this.loupe;
    L.hidden = false;
    const size = 110;
    const rr = this.root.getBoundingClientRect();
    const cr = this.cv.getBoundingClientRect();
    let lx = cr.left - rr.left + p.x - size / 2;
    let ly = cr.top - rr.top + p.y - size - 60;
    if (ly < 8) ly = cr.top - rr.top + p.y + 50;
    lx = Math.max(8, Math.min(rr.width - size - 8, lx));
    L.style.transform = `translate(${lx}px, ${ly}px)`;
    L.style.setProperty('--picked', this.picked);
    const lc = this.loupeCv;
    lc.width = lc.height = 110;
    const lg = lc.getContext('2d');
    lg.imageSmoothingEnabled = false;
    const span = 11;
    lg.drawImage(this.src, x - (span >> 1), y - (span >> 1), span, span, 0, 0, 110, 110);
    lg.strokeStyle = '#fff';
    lg.lineWidth = 2;
    lg.strokeRect(50, 50, 10, 10);
    L.querySelector('.hex').textContent = this.picked.toUpperCase();
  }

  async cropBlob(removeBg = false) {
    const { crop } = this;
    const k = Math.min(1, 1200 / Math.max(crop.w, crop.h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(crop.w * k));
    c.height = Math.max(1, Math.round(crop.h * k));
    c.getContext('2d').drawImage(this.src, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
    if (removeBg) removeBackground(c);
    const blob = await canvasToBlob(c, removeBg ? 'image/png' : 'image/jpeg', 0.92);
    freeCanvas(c);
    const img = await createImageBitmap(blob);
    return { blob, img };
  }
}
