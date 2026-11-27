// The drawing surface: view transform, touch/stylus gestures, tools, history, and set data.
import {
  NW, NH, RES, CX, BASE_Y, HALF, widthOf, skinHex,
  nailPath, nailTop, handLayout, singleLayout, layoutBounds,
  frenchPath, halfMoonPath, heartPath, starPath,
} from './nails.js';
import { effectTexture } from './effects.js';
import { makeArt, isStamp, isPattern } from './art.js';
import { drawNail, drawLabel, drawFinger, itemCorner, drawItem } from './render.js';
import { FINGERS } from './nails.js';
import { hexToRgb, rgbToHex } from './colour.js';
import { uid, canvasToBlob } from './store.js';

const W = NW * RES;
const H = NH * RES;
const HISTORY_LIMIT = 30;

function raster() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
}

/** One paint layer on a nail. `ops` records how it was made, for the application plan. */
export class PaintLayer {
  constructor(name = 'Base', canvas = null) {
    this.canvas = canvas || raster();
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    this.name = name;
    this.visible = true;
    this.opacity = 1;
    this.ops = [];
    this.blob = null; // cached PNG
    this.key = uid(); // identifies this exact pixel content; changes with every edit (used for sync)
  }
  changed() {
    this.blob = null;
    this.key = uid();
  }
  record(op) {
    const sig = JSON.stringify(op);
    if (!this.ops.some((o) => JSON.stringify(o) === sig)) this.ops.push(op);
    if (this.ops.length > 40) this.ops.shift();
  }
  copy() {
    const c = raster();
    c.getContext('2d').drawImage(this.canvas, 0, 0);
    const l = new PaintLayer(this.name, c);
    Object.assign(l, { visible: this.visible, opacity: this.opacity, ops: this.ops.map((o) => ({ ...o })) });
    return l;
  }
}

/**
 * A nail: paint layers (bottom to top) with design pieces (items) above them.
 * `canvas`/`ctx` always mean the active paint layer, so tools paint into whichever layer is chosen.
 */
export class NailState {
  constructor() {
    this.layers = [new PaintLayer('Base')];
    this.active = 0;
    this.items = [];
    this.finish = 'glossy';
    this.shape = null; // overrides the set's shape for a feature nail
    this._content = false;
  }
  get layer() { return this.layers[Math.min(this.active, this.layers.length - 1)]; }
  get canvas() { return this.layer.canvas; }
  get ctx() { return this.layer.ctx; }
  changed() {
    this.layer.changed();
    this._content = undefined;
  }
  clear() {
    this.layers = [new PaintLayer('Base')];
    this.active = 0;
    this.items = [];
    this._content = undefined;
  }
  hasContent() {
    if (this.items.some((i) => !i.hidden)) return true;
    if (this._content === undefined) {
      this._content = false;
      for (const l of this.layers) {
        if (!l.visible) continue;
        const d = l.ctx.getImageData(0, 0, W, H).data;
        for (let i = 3; i < d.length; i += 16) if (d[i]) { this._content = true; break; }
        if (this._content) break;
      }
    }
    return this._content;
  }
}

export function newHands() {
  const mk = () => Array.from({ length: 5 }, () => new NailState());
  return { R: mk(), L: mk() };
}

const cloneItem = (it) => ({ ...it });

export class Editor extends EventTarget {
  constructor(canvas) {
    super();
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.hitCtx = document.createElement('canvas').getContext('2d');

    this.shape = 'almond';
    this.length = 'medium';
    this.skin = 'presson';
    this.sizes = null; // press-on sizes per hand, shown under the nails
    this.hands = newHands();
    this.hand = 'R';
    this.mode = 'hand';
    this.finger = 2;

    this.tool = 'brush';
    this.colour = '#c9707f';
    this.size = 10;
    this.shapeKind = 'dot';
    this.effect = 'cateye';
    this.effectStyle = 'classic';
    this.strength = 1;

    this.view = { s: 1, tx: 0, ty: 0 };
    this.cw = 1;
    this.ch = 1;
    this.dpr = 1;

    this.undoStack = [];
    this.redoStack = [];
    this.selected = null; // { nail, item }

    this.pointers = new Map();
    this.action = null;
    this.gesture = null;
    this.gestureLock = false;
    this.penSeen = false;

    this.stroke = raster();
    this.strokeCtx = this.stroke.getContext('2d');
    this.mask = raster();
    this.maskCtx = this.mask.getContext('2d');

    this._raf = 0;
    this._bind();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  // ---------------------------------------------------------------- layout & view
  get layout() {
    return this.mode === 'hand' ? handLayout(this.hand) : singleLayout(this.finger);
  }
  get currentNail() {
    return this.hands[this.hand][this.finger];
  }
  nailOf(entry) {
    return this.hands[this.hand][entry.finger];
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    this.cv.width = Math.round(this.cw * this.dpr);
    this.cv.height = Math.round(this.ch * this.dpr);
    // keep the user's zoom when the panel below the canvas changes height
    if (this.userZoomed && this.fitScale) this.requestRender();
    else this.fit();
  }

  fit() {
    const b = layoutBounds(this.layout, this.length, this.skin === 'presson' ? BASE_Y + 95 : BASE_Y + 190);
    const pad = this.mode === 'hand' ? 18 : 28;
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const padTop = 60; // keep the shape chip and view buttons clear of the nails
    const s = Math.min((this.cw - pad * 2) / bw, (this.ch - padTop - pad) / bh);
    this.fitScale = s;
    this.userZoomed = false;
    this.view = {
      s,
      tx: (this.cw - bw * s) / 2 - b.minX * s,
      ty: padTop + (this.ch - padTop - pad - bh * s) / 2 - b.minY * s,
    };
    this.requestRender();
    this.emit('view');
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.fit();
    this.emit('state');
  }
  setHand(hand) {
    if (hand === this.hand) return;
    this.hand = hand;
    this.deselect();
    this.fit();
    this.emit('state');
  }
  selectFinger(f) {
    if (f === this.finger) return;
    this.finger = f;
    if (this.selected && this.selected.nail !== this.currentNail) this.deselect();
    if (this.mode === 'single') this.fit();
    this.requestRender();
    this.emit('state');
  }
  /** Set the shape for the whole set, or (forNail) only the selected nail; null resets a nail to the set's shape. */
  setShape(shape, forNail = false) {
    if (forNail) {
      const n = this.currentNail;
      this._push([n]);
      n.shape = shape && shape !== this.shape ? shape : null;
      n.changed();
    } else {
      this.shape = shape;
    }
    this.requestRender();
    this.emit('change');
    this.emit('state');
  }
  shapeOf(nail) {
    return nail.shape || this.shape;
  }
  setSkin(skin) {
    this.skin = skin;
    this.fit();
    this.emit('change');
    this.emit('state');
  }
  setLength(length) {
    this.length = length;
    this.fit();
    this.emit('change');
    this.emit('state');
  }
  setTool(tool) {
    if (tool !== 'photo' && tool !== 'shape') this.deselect();
    this.tool = tool;
    this.emit('state');
  }

  screenToWorld(x, y) {
    return { x: (x - this.view.tx) / this.view.s, y: (y - this.view.ty) / this.view.s };
  }
  toLocal(entry, x, y) {
    const w = this.screenToWorld(x, y);
    const p = entry.matrix.inverse().transformPoint(new DOMPoint(w.x, w.y));
    return { x: p.x, y: p.y };
  }
  pxInLocal(entry) {
    const m = entry.matrix;
    return 1 / (this.view.s * Math.hypot(m.a, m.b));
  }

  hitNail(x, y, tolUnits = 26) {
    const layout = this.layout;
    const h = this.hitCtx;
    // check the nail you're inside first, then close-to-edge
    for (const strict of [true, false]) {
      for (let i = layout.length - 1; i >= 0; i--) {
        const e = layout[i];
        const l = this.toLocal(e, x, y);
        const path = nailPath(this.shapeOf(this.nailOf(e)), this.length, widthOf(e.finger));
        if (h.isPointInPath(path, l.x, l.y)) return { entry: e, local: l };
        if (!strict) {
          h.lineWidth = tolUnits * 2;
          if (h.isPointInStroke(path, l.x, l.y)) return { entry: e, local: l };
        }
      }
    }
    return null;
  }

  zoomAt(x, y, factor) {
    const v = this.view;
    const min = this.fitScale * 0.4, max = this.fitScale * (this.mode === 'hand' ? 14 : 9);
    const s = Math.max(min, Math.min(max, v.s * factor));
    const wx = (x - v.tx) / v.s, wy = (y - v.ty) / v.s;
    this.view = { s, tx: x - wx * s, ty: y - wy * s };
    this.userZoomed = true;
    this.requestRender();
  }

  // ---------------------------------------------------------------- events
  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  _bind() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => this._down(e));
    cv.addEventListener('pointermove', (e) => this._move(e));
    cv.addEventListener('pointerup', (e) => this._up(e, false));
    cv.addEventListener('pointercancel', (e) => this._up(e, true));
    cv.addEventListener('lostpointercapture', (e) => { if (this.pointers.has(e.pointerId)) this._up(e, true); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this._pt(e);
      if (e.ctrlKey || e.metaKey || !e.shiftKey) this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
      else { this.view.tx -= e.deltaX; this.view.ty -= e.deltaY; this.requestRender(); }
    }, { passive: false });
    // Safari pinch-zoom of the page
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) cv.addEventListener(t, (e) => e.preventDefault());
  }

  _pt(e) {
    const r = this.cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _gestureTouches() {
    return [...this.pointers.entries()].filter(([, p]) => p.gesture);
  }

  _startGesture() {
    const touches = this._gestureTouches();
    this.gesture = {
      ids: touches.map(([id]) => id),
      start: touches.map(([, p]) => ({ x: p.x, y: p.y })),
      view: { ...this.view },
    };
  }

  _down(e) {
    e.preventDefault();
    try { this.cv.setPointerCapture(e.pointerId); } catch (_) {}
    const p = this._pt(e);
    const type = e.pointerType;
    if (type === 'pen') this.penSeen = true;

    // Mouse: right/middle button pans
    if (type === 'mouse' && e.button !== 0) {
      this.pointers.set(e.pointerId, { ...p, gesture: true });
      this._startGesture();
      return;
    }

    const drawsWithThis = type === 'pen' || type === 'mouse' || (type === 'touch' && !this.penSeen);

    if (type === 'touch') {
      const touchCount = [...this.pointers.values()].filter((q) => q.type === 'touch').length + 1;
      if (!drawsWithThis || touchCount >= 2 || this.gestureLock) {
        // gesture finger(s): turn any finger-drawn action into a gesture
        if (this.action && this.action.pointerType === 'touch') {
          const id = this.action.pointerId;
          this._cancelAction();
          const q = this.pointers.get(id);
          if (q) q.gesture = true;
        }
        this.pointers.set(e.pointerId, { ...p, type, gesture: true });
        if (touchCount >= 2) this.gestureLock = true;
        this._startGesture();
        return;
      }
    }

    this.pointers.set(e.pointerId, { ...p, type, gesture: false });
    if (this.action) return; // already drawing with another pointer
    this._beginAction(p, e);
  }

  _move(e) {
    const q = this.pointers.get(e.pointerId);
    if (!q) return;
    const p = this._pt(e);
    q.x = p.x;
    q.y = p.y;
    if (q.gesture) {
      this._updateGesture();
      return;
    }
    if (this.action && this.action.pointerId === e.pointerId) {
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const list = events.length ? events : [e];
      for (const ev of list) this._actionMove(this._pt(ev), ev);
      this._afterMove();
    }
  }

  _up(e, cancelled) {
    const q = this.pointers.get(e.pointerId);
    if (!q) return;
    this.pointers.delete(e.pointerId);
    if (q.gesture) {
      if (this._gestureTouches().length) this._startGesture();
      else this.gesture = null;
    } else if (this.action && this.action.pointerId === e.pointerId) {
      if (cancelled) this._cancelAction();
      else this._endAction(this._pt(e));
    }
    if (![...this.pointers.values()].some((p) => p.type === 'touch')) this.gestureLock = false;
  }

  _updateGesture() {
    const g = this.gesture;
    if (!g) return;
    const cur = g.ids.map((id) => this.pointers.get(id)).filter(Boolean);
    if (cur.length !== g.ids.length || !cur.length) return;
    const v = g.view;
    if (cur.length === 1) {
      this.view = { s: v.s, tx: v.tx + cur[0].x - g.start[0].x, ty: v.ty + cur[0].y - g.start[0].y };
    } else {
      const [a0, b0] = g.start, [a, b] = cur;
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const min = this.fitScale * 0.4, max = this.fitScale * (this.mode === 'hand' ? 14 : 9);
      const s = Math.max(min, Math.min(max, v.s * (d / d0)));
      const wx = (m0.x - v.tx) / v.s, wy = (m0.y - v.ty) / v.s;
      this.view = { s, tx: m.x - wx * s, ty: m.y - wy * s };
    }
    this.userZoomed = true;
    this.requestRender();
  }

  // ---------------------------------------------------------------- actions
  _beginAction(p, e) {
    const base = { pointerId: e.pointerId, pointerType: e.pointerType, start: p, moved: false, t0: performance.now() };
    if (this.tool === 'dropper') {
      this.action = { ...base, type: 'dropper' };
      this._sample(p);
      return;
    }
    if ((this.tool === 'photo' || this.tool === 'shape') && this.selected) {
      // handle of the selected item?
      const entry = this.layout.find((en) => this.nailOf(en) === this.selected.nail);
      if (entry) {
        const l = this.toLocal(entry, p.x, p.y);
        const c = itemCorner(this.selected.item);
        const px = this.pxInLocal(entry);
        if (Math.hypot(l.x - c.x, l.y - c.y) < 22 * px) {
          const it = this.selected.item;
          this.action = {
            ...base, type: 'item-xform', entry, item: it, nail: this.selected.nail,
            a0: Math.atan2(l.y - it.y, l.x - it.x), d0: Math.hypot(l.x - it.x, l.y - it.y),
            s0: it.scale, r0: it.rot, before: null,
          };
          return;
        }
      }
    }
    const hit = this.hitNail(p.x, p.y);
    if (!hit) {
      if (this.tool === 'photo' || this.tool === 'shape') this.deselect();
      this.action = { ...base, type: 'pan', view: { ...this.view } };
      return;
    }
    const { entry, local } = hit;
    const nail = this.nailOf(entry);
    if (entry.finger !== this.finger) this.selectFinger(entry.finger);

    switch (this.tool) {
      case 'photo': {
        const it = this._hitItem(nail, local);
        if (it) {
          this.selected = { nail, item: it };
          this.emit('itemselect');
          this.action = { ...base, type: 'item-move', entry, nail, item: it, l0: local, x0: it.x, y0: it.y, before: null };
        } else {
          this.deselect();
          this.action = { ...base, type: 'pan', view: { ...this.view } };
        }
        this.requestRender();
        return;
      }
      case 'fill':
        this.action = { ...base, type: 'fill', entry, nail, local };
        return;
      case 'shape': {
        const kind = this.shapeKind;
        const art = isStamp(kind) || isPattern(kind);
        // editable art: tap a placed piece to move it; otherwise place a new one
        const hit = art ? this._hitItem(nail, local, (it) => it.type === 'art' && (isPattern(kind) || !isPattern(it.art))) : null;
        if (hit) {
          this.selected = { nail, item: hit };
          this.emit('itemselect');
          this.action = { ...base, type: 'item-move', entry, nail, item: hit, l0: local, x0: hit.x, y0: hit.y, before: null };
          this.requestRender();
          return;
        }
        if (isStamp(kind)) {
          const before = this._snapshot(nail);
          const it = makeArt(kind, this.colour, local.x, local.y, this._stampRadius());
          it.key = uid();
          nail.items.push(it);
          this.selected = { nail, item: it, fresh: true }; // just placed: keep the palette open
          this.emit('itemselect');
          this.action = { ...base, type: 'item-create', entry, nail, item: it, l0: local, before };
          this.requestRender();
          return;
        }
        if (isPattern(kind)) {
          this.action = { ...base, type: 'pattern', entry, nail };
          return;
        }
        this.action = { ...base, type: 'shape', entry, nail, l0: local, l: local };
        this._drawShapePreview();
        this.requestRender();
        return;
      }
      default: {
        // brush, eraser, effect
        const erase = this.tool === 'eraser';
        const texture = this.tool === 'effect' ? effectTexture(this.effect, this.colour, { style: this.effectStyle, top: nailTop(this.length) }) : null;
        this.strokeCtx.clearRect(0, 0, W, H);
        this.maskCtx.clearRect(0, 0, W, H);
        this.action = {
          ...base, type: 'stroke', entry, nail, erase, texture,
          alpha: texture ? this.strength : 1,
          last: local, lastW: this._width(e),
        };
        this._dab(local, local, this._width(e), this._width(e));
        this._afterMove();
      }
    }
  }

  _width(e) {
    const base = this.tool === 'eraser' ? this.size * 1.6 : this.size;
    if (e.pointerType === 'pen' && e.pressure > 0) return base * (0.25 + 1.05 * e.pressure);
    return base;
  }

  _dab(a, b, wa, wb) {
    const act = this.action;
    const g = act.erase || act.texture ? this.maskCtx : this.strokeCtx;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.fillStyle = g.strokeStyle = act.erase || act.texture ? '#fff' : this.colour;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.5, Math.min(wa, wb) * 0.25)));
    // variable width: draw short segments with interpolated widths
    let px = a.x, py = a.y;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      g.lineWidth = wa + (wb - wa) * t;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(x, y);
      g.stroke();
      px = x; py = y;
    }
    g.beginPath();
    g.arc(b.x, b.y, wb / 2, 0, Math.PI * 2);
    g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  _actionMove(p, e) {
    const act = this.action;
    if (!act) return;
    if (Math.hypot(p.x - act.start.x, p.y - act.start.y) > 6) act.moved = true;
    switch (act.type) {
      case 'pan':
        this.view = { s: act.view.s, tx: act.view.tx + p.x - act.start.x, ty: act.view.ty + p.y - act.start.y };
        if (act.moved) this.userZoomed = true;
        break;
      case 'dropper':
        this._sample(p);
        break;
      case 'stroke': {
        const l = this.toLocal(act.entry, p.x, p.y);
        const w = this._width(e);
        // light smoothing for wobbly fingers
        const sm = { x: act.last.x + (l.x - act.last.x) * 0.75, y: act.last.y + (l.y - act.last.y) * 0.75 };
        const lw = act.lastW + (w - act.lastW) * 0.5;
        this._dab(act.last, sm, act.lastW, lw);
        act.last = sm;
        act.lastW = lw;
        break;
      }
      case 'shape':
        act.l = this.toLocal(act.entry, p.x, p.y);
        this._drawShapePreview();
        break;
      case 'item-create': {
        const l = this.toLocal(act.entry, p.x, p.y);
        const d = Math.hypot(l.x - act.l0.x, l.y - act.l0.y);
        if (d > 4) {
          act.item.scale = (Math.max(this._stampRadius() * 0.5, d) * 2) / act.item.w;
          act.item.rot = Math.atan2(l.y - act.l0.y, l.x - act.l0.x) + Math.PI / 2;
        }
        this.emit('itemselect');
        break;
      }
      case 'item-move': {
        if (!act.before) act.before = this._snapshot(act.nail);
        const l = this.toLocal(act.entry, p.x, p.y);
        act.item.x = act.x0 + l.x - act.l0.x;
        act.item.y = act.y0 + l.y - act.l0.y;
        this.emit('itemselect');
        break;
      }
      case 'item-xform': {
        if (!act.before) act.before = this._snapshot(act.nail);
        const l = this.toLocal(act.entry, p.x, p.y);
        const it = act.item;
        const a = Math.atan2(l.y - it.y, l.x - it.x);
        const d = Math.hypot(l.x - it.x, l.y - it.y);
        it.scale = Math.max(0.01, act.s0 * (d / Math.max(1, act.d0)));
        it.rot = act.r0 + (a - act.a0);
        this.emit('itemselect');
        break;
      }
    }
  }

  _afterMove() {
    const act = this.action;
    if (act && act.type === 'stroke' && act.texture) {
      const g = this.strokeCtx;
      g.globalCompositeOperation = 'copy';
      g.drawImage(this.mask, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.drawImage(act.texture, 0, 0);
      g.globalCompositeOperation = 'source-over';
    }
    this.requestRender();
  }

  _drawShapePreview() {
    const act = this.action;
    const g = this.strokeCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.fillStyle = g.strokeStyle = this.colour;
    const { l0, l } = act;
    const r = Math.max(this.size * 0.9, Math.hypot(l.x - l0.x, l.y - l0.y));
    switch (this.shapeKind) {
      case 'dot':
        g.beginPath();
        g.arc(l.x, l.y, Math.max(1.5, this.size / 2), 0, Math.PI * 2);
        g.fill();
        break;
      case 'line':
        g.lineCap = 'round';
        g.lineWidth = Math.max(1, this.size * 0.5);
        g.beginPath();
        g.moveTo(l0.x, l0.y);
        g.lineTo(l.x, l.y);
        g.stroke();
        break;
      case 'french':
        g.fill(frenchPath(l.y));
        break;
      case 'halfmoon':
        g.fill(halfMoonPath(l.y));
        break;
      case 'heart':
        g.fill(heartPath(l0.x, l0.y, r));
        break;
      case 'star':
        g.fill(starPath(l0.x, l0.y, r));
        break;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  _endAction(p) {
    const act = this.action;
    this.action = null;
    if (!act) return;
    switch (act.type) {
      case 'pan':
        if (!act.moved && this.mode === 'hand') {
          // a tap off the nails does nothing else
        }
        break;
      case 'dropper':
        this._sample(p, true);
        break;
      case 'fill':
        this._push([act.nail]);
        this._floodFill(act.nail, act.local, act.entry.finger);
        act.nail.layer.record({ op: 'fill', colour: this.colour });
        this.emit('used', this.colour);
        this._changed(act.nail);
        break;
      case 'stroke':
        if (act.texture && !act.moved && performance.now() - act.t0 < 350) {
          // a tap with an effect covers the whole nail
          this._push([act.nail]);
          act.nail.ctx.globalAlpha = this.strength;
          act.nail.ctx.drawImage(act.texture, 0, 0);
          act.nail.ctx.globalAlpha = 1;
          act.nail.layer.record({ op: 'effect', effect: this.effect, style: this.effect === 'cateye' ? this.effectStyle : null, colour: this.colour, whole: true });
          this.emit('used', this.colour);
        } else {
          if (!act.erase) act.nail.layer.record(act.texture ? { op: 'effect', effect: this.effect, style: this.effect === 'cateye' ? this.effectStyle : null, colour: this.colour } : { op: 'brush', colour: this.colour });
          if (!act.erase) this.emit('used', this.colour);
          this._push([act.nail]);
          const g = act.nail.ctx;
          g.globalAlpha = act.alpha;
          if (act.erase) g.globalCompositeOperation = 'destination-out';
          g.drawImage(act.erase ? this.mask : this.stroke, 0, 0);
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1;
        }
        this.strokeCtx.clearRect(0, 0, W, H);
        this.maskCtx.clearRect(0, 0, W, H);
        this._changed(act.nail);
        break;
      case 'shape':
        this._push([act.nail]);
        act.nail.ctx.drawImage(this.stroke, 0, 0);
        act.nail.layer.record({ op: 'shape', kind: this.shapeKind, colour: this.colour });
        this.emit('used', this.colour);
        this.strokeCtx.clearRect(0, 0, W, H);
        this._changed(act.nail);
        break;
      case 'item-create':
        this._pushSnap([act.before]);
        this._changed(act.nail);
        if (act.item.colour) this.emit('used', act.item.colour);
        break;
      case 'pattern': {
        this._push([act.nail]);
        const it = makeArt(this.shapeKind, this.colour, 0, 0, 0, 0, nailTop(this.length));
        it.key = uid();
        act.nail.items.push(it);
        this.selected = { nail: act.nail, item: it, fresh: true };
        this._changed(act.nail);
        this.emit('itemselect');
        this.emit('used', this.colour);
        break;
      }
      case 'item-move':
      case 'item-xform':
        if (act.before) {
          this._pushSnap([act.before]);
          this._changed(act.nail);
        }
        break;
    }
    this.requestRender();
  }

  _cancelAction() {
    const act = this.action;
    this.action = null;
    if (!act) return;
    if ((act.type === 'item-move' || act.type === 'item-xform' || act.type === 'item-create') && act.before) this._restore(act.before);
    if (act.type === 'item-create') this.selected = null;
    if (act.type === 'pan') this.view = act.view;
    this.strokeCtx.clearRect(0, 0, W, H);
    this.maskCtx.clearRect(0, 0, W, H);
    this.emit('dropper', null);
    this.requestRender();
  }

  _sample(p, done = false) {
    this.renderNow();
    const x = Math.round(p.x * this.dpr), y = Math.round(p.y * this.dpr);
    if (x < 0 || y < 0 || x >= this.cv.width || y >= this.cv.height) return;
    const d = this.ctx.getImageData(x, y, 1, 1).data;
    if (d[3] < 10) {
      this.emit('dropper', done ? null : { x: p.x, y: p.y, colour: null });
      return;
    }
    const colour = rgbToHex({ r: d[0], g: d[1], b: d[2] });
    this.emit('dropper', done ? null : { x: p.x, y: p.y, colour });
    if (done) this.emit('picked', colour);
  }

  // ---------------------------------------------------------------- fill
  _outlineMask(finger, shape) {
    const key = shape + this.length + finger;
    if (this._maskKey === key) return this._maskData;
    const c = raster();
    const g = c.getContext('2d');
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const path = nailPath(shape, this.length, widthOf(finger));
    g.fill(path);
    g.lineWidth = 2.5;
    g.stroke(path);
    this._maskData = g.getImageData(0, 0, W, H).data;
    this._maskKey = key;
    return this._maskData;
  }

  _floodFill(nail, local, finger) {
    const sx = Math.round(local.x * RES), sy = Math.round(local.y * RES);
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
    const mask = this._outlineMask(finger, this.shapeOf(nail));
    if (!mask[(sy * W + sx) * 4 + 3]) return;
    const img = nail.ctx.getImageData(0, 0, W, H);
    const d = img.data;
    const si = (sy * W + sx) * 4;
    const tr = d[si], tg = d[si + 1], tb = d[si + 2], ta = d[si + 3];
    const { r, g, b } = hexToRgb(this.colour);
    const tol = 70;
    const filled = new Uint8Array(W * H);
    const match = (i) => {
      const k = i * 4;
      if (!mask[k + 3]) return false;
      if (ta < 8 && d[k + 3] < 8) return true;
      return Math.abs(d[k] - tr) + Math.abs(d[k + 1] - tg) + Math.abs(d[k + 2] - tb) + Math.abs(d[k + 3] - ta) <= tol * 1.6;
    };
    const stack = [sy * W + sx];
    while (stack.length) {
      let i = stack.pop();
      if (filled[i]) continue;
      let x = i % W;
      const y = (i - x) / W;
      // walk left
      while (x > 0 && !filled[i - 1] && match(i - 1)) { i--; x--; }
      let up = false, down = false;
      while (x < W && !filled[i] && match(i)) {
        filled[i] = 1;
        if (y > 0) {
          const u = i - W;
          if (!filled[u] && match(u)) { if (!up) { stack.push(u); up = true; } } else up = false;
        }
        if (y < H - 1) {
          const dn = i + W;
          if (!filled[dn] && match(dn)) { if (!down) { stack.push(dn); down = true; } } else down = false;
        }
        i++; x++;
      }
    }
    // paint filled pixels, then tuck colour under the anti-aliased edge ring
    for (let i = 0; i < filled.length; i++) {
      if (!filled[i]) continue;
      const k = i * 4;
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (filled[i]) continue;
        if (!(filled[i - 1] || filled[i + 1] || filled[i - W] || filled[i + W])) continue;
        const k = i * 4;
        const a = d[k + 3] / 255;
        if (a >= 0.99) continue;
        // existing pixel over the fill colour
        d[k] = d[k] * a + r * (1 - a);
        d[k + 1] = d[k + 1] * a + g * (1 - a);
        d[k + 2] = d[k + 2] * a + b * (1 - a);
        d[k + 3] = 255;
      }
    }
    nail.ctx.putImageData(img, 0, 0);
  }

  // ---------------------------------------------------------------- photos on nails
  _hitItem(nail, l, filter = null) {
    for (let i = nail.items.length - 1; i >= 0; i--) {
      const it = nail.items[i];
      if (filter && !filter(it)) continue;
      const dx = l.x - it.x, dy = l.y - it.y;
      const c = Math.cos(-it.rot), s = Math.sin(-it.rot);
      const u = (dx * c - dy * s) / it.scale, v = (dx * s + dy * c) / it.scale;
      if (Math.abs(u) <= it.w / 2 && Math.abs(v) <= it.h / 2) return it;
    }
    return null;
  }

  addPhotoItem(blob, img) {
    const nail = this.currentNail;
    const top = nailTop(this.length);
    const w = img.width, h = img.height;
    const scale = Math.max((HALF * 2) / w, (BASE_Y - top) / h);
    const it = { key: uid(), blob, img, w, h, x: CX, y: (top + BASE_Y) / 2 - 10, scale, rot: 0, opacity: 1, clip: true, flip: false };
    this._push([nail]);
    nail.items.push(it);
    this.selected = { nail, item: it };
    this.tool = 'photo';
    this._changed(nail);
    this.emit('state');
    this.emit('itemselect');
    this.requestRender();
  }

  deselect() {
    if (!this.selected) return;
    this.selected = null;
    this._itemBefore = null;
    this.emit('itemselect');
    this.requestRender();
  }

  /** Live slider edits: first input snapshots, 'commit' pushes history. */
  setItemProp(prop, value) {
    const sel = this.selected;
    if (!sel) return;
    if (!this._itemBefore) this._itemBefore = this._snapshot(sel.nail);
    sel.item[prop] = value;
    this.requestRender();
  }
  commitItemProp() {
    const sel = this.selected;
    if (sel && this._itemBefore) {
      this._pushSnap([this._itemBefore]);
      this._changed(sel.nail);
    }
    this._itemBefore = null;
  }
  toggleItemClip() {
    const sel = this.selected;
    if (!sel) return;
    this._push([sel.nail]);
    sel.item.clip = !sel.item.clip;
    this._changed(sel.nail);
    this.emit('itemselect');
  }
  /** Default stamp radius (local units) from the size slider: a tap gives a useful size. */
  _stampRadius() {
    return 8 + this.size * 2.2;
  }
  recolourItem(colour) {
    const sel = this.selected;
    if (!sel || sel.item.type !== 'art') return;
    this._push([sel.nail]);
    sel.item.colour = colour; // null = clear (3D gel)
    this._changed(sel.nail);
    if (colour) this.emit('used', colour);
    this.emit('itemselect');
  }
  duplicateItem() {
    const sel = this.selected;
    if (!sel) return;
    this._push([sel.nail]);
    const copy = { ...sel.item, key: uid(), x: sel.item.x + 14, y: sel.item.y + 14 };
    sel.nail.items.push(copy);
    this.selected = { nail: sel.nail, item: copy };
    this._changed(sel.nail);
    this.emit('itemselect');
  }
  flipItem() {
    const sel = this.selected;
    if (!sel) return;
    this._push([sel.nail]);
    sel.item.flip = !sel.item.flip;
    this._changed(sel.nail);
  }
  deleteItem() {
    const sel = this.selected;
    if (!sel) return;
    this._push([sel.nail]);
    sel.nail.items = sel.nail.items.filter((i) => i !== sel.item);
    this.selected = null;
    this._changed(sel.nail);
    this.emit('itemselect');
  }
  flattenItem() {
    const sel = this.selected;
    if (!sel) return;
    const { nail, item } = sel;
    this._push([nail]);
    const g = nail.ctx;
    g.save();
    g.setTransform(RES, 0, 0, RES, 0, 0);
    if (item.clip) g.clip(nailPath(this.shapeOf(nail), this.length, widthOf(Math.max(0, this.hands[this.hand].indexOf(nail)))));
    drawItem(g, item);
    g.restore();
    nail.layer.record(item.type === 'art' ? { op: 'art', art: item.art, colour: item.colour || null } : { op: 'photo' });
    nail.items = nail.items.filter((i) => i !== item);
    this.selected = null;
    this._changed(nail);
    this.emit('itemselect');
  }

  // ---------------------------------------------------------------- layers
  addLayer() {
    const n = this.currentNail;
    this._push([n]);
    const l = new PaintLayer(`Paint ${n.layers.length + 1}`);
    n.layers.splice(n.active + 1, 0, l);
    n.active += 1;
    this._layersChanged(n);
  }
  setActiveLayer(i) {
    const n = this.currentNail;
    n.active = Math.max(0, Math.min(n.layers.length - 1, i));
    this.emit('layers');
  }
  updateLayer(i, patch, record = true) {
    const n = this.currentNail;
    if (record) this._push([n]);
    Object.assign(n.layers[i], patch);
    n.layers[i].blob = null; // re-save with new settings
    n._content = undefined;
    this._layersChanged(n);
  }
  moveLayer(i, dir) {
    const n = this.currentNail;
    const j = i + dir;
    if (j < 0 || j >= n.layers.length) return;
    this._push([n]);
    [n.layers[i], n.layers[j]] = [n.layers[j], n.layers[i]];
    if (n.active === i) n.active = j;
    else if (n.active === j) n.active = i;
    this._layersChanged(n);
  }
  deleteLayer(i) {
    const n = this.currentNail;
    this._push([n]);
    if (n.layers.length === 1) n.layers = [new PaintLayer('Base')];
    else n.layers.splice(i, 1);
    n.active = Math.min(n.active, n.layers.length - 1);
    n._content = undefined;
    this._layersChanged(n);
  }
  mergeLayerDown(i) {
    const n = this.currentNail;
    if (i <= 0) return;
    this._push([n]);
    const top = n.layers[i], below = n.layers[i - 1];
    if (top.visible) {
      below.ctx.globalAlpha = top.opacity;
      below.ctx.drawImage(top.canvas, 0, 0);
      below.ctx.globalAlpha = 1;
    }
    top.ops.forEach((o) => below.record(o));
    below.changed();
    n.layers.splice(i, 1);
    n.active = i - 1;
    this._layersChanged(n);
  }
  updateItem(it, patch) {
    const n = this.currentNail;
    this._push([n]);
    Object.assign(it, patch);
    n._content = undefined;
    this._layersChanged(n);
  }
  moveItem(it, dir) {
    const n = this.currentNail;
    const i = n.items.indexOf(it), j = i + dir;
    if (i < 0 || j < 0 || j >= n.items.length) return;
    this._push([n]);
    [n.items[i], n.items[j]] = [n.items[j], n.items[i]];
    this._layersChanged(n);
  }
  removeItem(it) {
    const n = this.currentNail;
    this._push([n]);
    n.items = n.items.filter((x) => x !== it);
    if (this.selected && this.selected.item === it) this.selected = null;
    n._content = undefined;
    this._layersChanged(n);
    this.emit('itemselect');
  }
  selectItem(it) {
    this.selected = { nail: this.currentNail, item: it };
    this.tool = it.type === 'art' ? 'shape' : 'photo';
    this.emit('state');
    this.emit('itemselect');
    this.requestRender();
  }
  _layersChanged(n) {
    this.emit('change');
    this.emit('layers');
    this.requestRender();
  }

  // ---------------------------------------------------------------- nail-level actions
  setFinish(finish, all = false) {
    const targets = all ? [...this.hands.R, ...this.hands.L] : [this.currentNail];
    this._push(targets);
    for (const n of targets) n.finish = finish;
    targets.forEach((n) => this._changed(n, false));
    this.emit('change');
    this.emit('state');
    this.requestRender();
  }

  _copyNail(src, dst, flip) {
    dst.layers = src.layers.map((l) => {
      const c = l.copy();
      if (flip) {
        const f = raster();
        const g = f.getContext('2d');
        g.translate(W, 0);
        g.scale(-1, 1);
        g.drawImage(l.canvas, 0, 0);
        c.ctx.clearRect(0, 0, W, H);
        c.ctx.drawImage(f, 0, 0);
      }
      return c;
    });
    dst.active = src.active;
    dst.items = src.items.map((it) => {
      const c = cloneItem(it);
      if (flip) { c.x = NW - c.x; c.rot = -c.rot; c.flip = !c.flip; }
      return c;
    });
    dst.finish = src.finish;
    dst.shape = src.shape;
    dst._content = undefined;
  }

  copyToAll(bothHands) {
    const src = this.currentNail;
    const other = this.hand === 'R' ? 'L' : 'R';
    const targets = this.hands[this.hand].filter((n) => n !== src);
    const mirrored = bothHands ? this.hands[other] : [];
    this._push([...targets, ...mirrored]);
    for (const t of targets) this._copyNail(src, t, false);
    for (const t of mirrored) this._copyNail(src, t, true);
    this.emit('change');
    this.requestRender();
  }

  mirrorToOtherHand() {
    const other = this.hand === 'R' ? 'L' : 'R';
    this._push(this.hands[other]);
    this.hands[this.hand].forEach((n, i) => this._copyNail(n, this.hands[other][i], true));
    this.emit('change');
    this.requestRender();
  }

  clearNail() {
    const n = this.currentNail;
    this._push([n]);
    n.clear();
    this.deselect();
    this._changed(n);
  }

  // ---------------------------------------------------------------- history
  _snapshot(nail) {
    return { nail, layers: nail.layers.map((l) => l.copy()), active: nail.active, items: nail.items.map(cloneItem), finish: nail.finish, shape: nail.shape };
  }
  _restore(s) {
    s.nail.layers = s.layers.map((l) => l.copy());
    s.nail.active = Math.min(s.active, s.nail.layers.length - 1);
    s.nail.items = s.items.map(cloneItem);
    s.nail.finish = s.finish;
    s.nail.shape = s.shape || null;
    s.nail._content = undefined;
  }
  _push(nails) {
    this._pushSnap(nails.map((n) => this._snapshot(n)));
  }
  _pushSnap(snaps) {
    this.undoStack.push(snaps);
    // keep memory in check: cap entries and total snapshots
    let total = this.undoStack.reduce((a, e) => a + e.length, 0);
    while (this.undoStack.length > HISTORY_LIMIT || (total > 60 && this.undoStack.length > 1)) {
      total -= this.undoStack.shift().length;
    }
    this.redoStack = [];
    this.emit('history');
  }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  undo() { this._swap(this.undoStack, this.redoStack); }
  redo() { this._swap(this.redoStack, this.undoStack); }
  _swap(from, to) {
    const e = from.pop();
    if (!e) return;
    to.push(e.map((s) => this._snapshot(s.nail)));
    e.forEach((s) => this._restore(s));
    this.selected = null;
    this.emit('itemselect');
    this.emit('history');
    this.emit('change');
    this.emit('state');
    this.emit('layers');
    this.requestRender();
  }
  clearHistory() {
    this.undoStack = [];
    this.redoStack = [];
    this.emit('history');
  }

  _changed(nail, emit = true) {
    nail.changed();
    if (emit) this.emit('change');
    this.requestRender();
  }

  // ---------------------------------------------------------------- rendering
  requestRender() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      this.renderNow();
    });
  }

  renderNow() {
    const { ctx, dpr, view } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    const base = new DOMMatrix([dpr * view.s, 0, 0, dpr * view.s, dpr * view.tx, dpr * view.ty]);
    const layout = this.layout;
    for (const e of layout) {
      ctx.setTransform(base.multiply(e.matrix));
      drawFinger(ctx, this.pxInLocal(e), e.finger, skinHex(this.skin));
    }
    const act = this.action;
    for (const e of layout) {
      const nail = this.nailOf(e);
      ctx.setTransform(base.multiply(e.matrix));
      let live = null;
      if (act && act.nail === nail) {
        if (act.type === 'stroke') live = { canvas: act.erase ? this.mask : this.stroke, alpha: act.alpha, erase: act.erase };
        else if (act.type === 'shape') live = { canvas: this.stroke, alpha: 1 };
      }
      drawNail(ctx, nail, this.shape, this.length, {
        finger: e.finger,
        skin: skinHex(this.skin),
        live,
        px: this.pxInLocal(e),
        selected: this.mode === 'hand' && e.finger === this.finger,
        selectedItem: (this.tool === 'photo' || this.tool === 'shape') && this.selected && this.selected.nail === nail ? this.selected.item : null,
      });
      const size = this.sizes && this.sizes[this.hand] && this.sizes[this.hand][e.finger];
      drawLabel(ctx, FINGERS[e.finger] + (size !== undefined && size !== '' && size !== null ? ' · ' + size : ''), Math.max(12.5 * this.pxInLocal(e), 34 / Math.hypot(e.matrix.a, e.matrix.b)), e.finger === this.finger, this.skin === 'presson' ? BASE_Y + 40 : BASE_Y + 150);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------------------------------------------------------- serialisation
  async serialise() {
    const out = {};
    for (const h of ['R', 'L']) {
      out[h] = [];
      for (const n of this.hands[h]) {
        const layers = [];
        for (const l of n.layers) {
          if (!l.blob) l.blob = await canvasToBlob(l.canvas, 'image/png');
          layers.push({ paint: l.blob, paintKey: l.key, name: l.name, visible: l.visible, opacity: l.opacity, ops: l.ops });
        }
        out[h].push({
          layers,
          active: n.active,
          finish: n.finish,
          shape: n.shape,
          items: n.items.map(({ img, ...rest }) => rest),
        });
      }
    }
    return { shape: this.shape, length: this.length, skin: this.skin, hands: out };
  }

  async load(data) {
    const hands = newHands();
    if (data && data.hands) {
      for (const h of ['R', 'L']) {
        const list = data.hands[h] || [];
        for (let i = 0; i < 5; i++) {
          const src = list[i];
          const n = hands[h][i];
          if (!src) continue;
          n.finish = src.finish || 'glossy';
          n.shape = src.shape || null;
          // older saves had a single paint image per nail
          const srcLayers = src.layers || (src.paint ? [{ paint: src.paint, paintKey: src.paintKey, name: 'Base' }] : []);
          if (srcLayers.length) n.layers = [];
          for (const sl of srcLayers) {
            const l = new PaintLayer(sl.name || 'Base');
            l.visible = sl.visible !== false;
            l.opacity = sl.opacity ?? 1;
            l.ops = sl.ops || [];
            if (sl.paint) {
              try {
                const bmp = await createImageBitmap(sl.paint);
                l.ctx.drawImage(bmp, 0, 0, W, H);
                l.blob = sl.paint;
                if (sl.paintKey) l.key = sl.paintKey;
              } catch (_) {}
            }
            n.layers.push(l);
          }
          if (!n.layers.length) n.layers = [new PaintLayer('Base')];
          n.active = Math.min(src.active || 0, n.layers.length - 1);
          n._content = undefined;
          for (const it of src.items || []) {
            if (it.type === 'art') {
              n.items.push({ ...it, key: it.key || uid() });
              continue;
            }
            try {
              const img = await createImageBitmap(it.blob);
              n.items.push({ ...it, img, key: it.key || uid() });
            } catch (_) {}
          }
        }
      }
    }
    this.hands = hands;
    this.shape = (data && data.shape) || 'almond';
    this.length = (data && data.length) || 'medium';
    if (data && data.skin) this.skin = data.skin;
    this.selected = null;
    this.action = null;
    this.clearHistory();
    this.fit();
    this.emit('state');
    this.emit('itemselect');
  }
}
