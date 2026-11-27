// Inspo photos: importing, and the full-screen viewer with colour dropper + crop.
import { rgbToHex } from './colour.js';
import { db, uid } from './store.js';

const MAX_EDGE = 2048;

export async function importPhoto(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  const rec = { id: uid(), blob, w, h, created: Date.now() };
  await db.put('photos', rec);
  return rec;
}

const urlCache = new Map();
export function photoURL(rec) {
  if (!urlCache.has(rec.id)) urlCache.set(rec.id, URL.createObjectURL(rec.blob));
  return urlCache.get(rec.id);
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
    new ResizeObserver(() => this.isOpen && this._layout()).observe(this.cv);
  }

  async open(rec, handlers) {
    this.rec = rec;
    this.handlers = handlers;
    this.bmp = await createImageBitmap(rec.blob);
    const src = document.createElement('canvas');
    src.width = this.bmp.width;
    src.height = this.bmp.height;
    const g = src.getContext('2d', { willReadFrequently: true });
    g.drawImage(this.bmp, 0, 0);
    this.src = src;
    this.srcCtx = g;
    const w = this.bmp.width, h = this.bmp.height;
    const cw = Math.min(w, h) * 0.5;
    this.crop = { x: (w - cw * 0.7) / 2, y: (h - cw) / 2, w: cw * 0.7, h: cw };
    this.isOpen = true;
    this.root.hidden = false;
    this.setMode('pick');
    requestAnimationFrame(() => this._layout());
  }

  close() {
    this.isOpen = false;
    this.root.hidden = true;
    this.loupe.hidden = true;
    this.bmp = null;
    this.src = null;
  }

  setMode(mode) {
    this.mode = mode;
    this.root.dataset.mode = mode;
    this.root.querySelectorAll('[data-vmode]').forEach((b) => b.classList.toggle('on', b.dataset.vmode === mode));
    this._draw();
  }

  _layout() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.cv.width = Math.round(r.width * this.dpr);
    this.cv.height = Math.round(r.height * this.dpr);
    const pad = 16;
    const s = Math.min((r.width - pad * 2) / this.bmp.width, (r.height - pad * 2) / this.bmp.height);
    this.fit = { s, x: (r.width - this.bmp.width * s) / 2, y: (r.height - this.bmp.height * s) / 2 };
    this._draw();
  }

  _draw() {
    if (!this.bmp || !this.fit) return;
    const { ctx, dpr, fit } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.bmp, fit.x, fit.y, this.bmp.width * fit.s, this.bmp.height * fit.s);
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
    if (ci >= 0) this.drag = { id: e.pointerId, type: 'corner', ci, p0: p, c0: { ...this.crop } };
    else this.drag = { id: e.pointerId, type: 'move', p0: p, c0: { ...this.crop } };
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
    if (d.type === 'move') {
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
    this._draw();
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

  async cropBlob() {
    const { crop } = this;
    const k = Math.min(1, 1200 / Math.max(crop.w, crop.h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(crop.w * k));
    c.height = Math.max(1, Math.round(crop.h * k));
    c.getContext('2d').drawImage(this.src, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
    const img = await createImageBitmap(blob);
    return { blob, img };
  }
}
