// The drawing surface: view transform, touch/stylus gestures, tools, history, and set data.
import {
  NW, NH, RES, CX, BASE_Y, HALF, widthOf, skinHex,
  nailPath, nailTop, handLayout, singleLayout, layoutBounds,
  frenchPath, frenchLinePath, FRENCH_DEPTH, frenchDefaultY, halfMoonPath, heartPath, starPath,
} from './nails.js';
import { effectTexture, chromeLines, renderGlow } from './effects.js';
import { makeArt, isStamp, isPattern, makeBasic, isFull, setArtNail } from './art.js';
import { drawNail, drawLabel, drawFinger, itemCorner, drawItem, itemBendHandle, canFlex } from './render.js';
import { FINGERS, LENGTHS } from './nails.js';
import { hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, darken } from './colour.js';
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
    this.length = null; // overrides the set's length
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
  /**
   * Everything on the nail, bottom to top: paint layers and pieces (French tips, designs, photos) in one stack.
   * A piece's `z` is how many paint layers lie under it; no `z` means it sits on top of all of them.
   */
  zOf(it) { return Math.min(it.z ?? Infinity, this.layers.length); }
  stack() {
    const out = [];
    const L = this.layers.length;
    for (let i = 0; i <= L; i++) {
      for (const it of this.items) if (this.zOf(it) === i) out.push({ item: it });
      if (i < L) out.push({ layer: this.layers[i] });
    }
    return out;
  }
  setStack(stack) {
    const activeLayer = this.layer;
    this.layers = stack.filter((e) => e.layer).map((e) => e.layer);
    const L = this.layers.length;
    let below = 0;
    const items = [];
    for (const e of stack) {
      if (e.layer) { below++; continue; }
      if (below >= L) delete e.item.z; else e.item.z = below;
      items.push(e.item);
    }
    this.items = items;
    this.active = Math.max(0, this.layers.indexOf(activeLayer));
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
    this.brushType = 'round'; // round | liner | airbrush | flat | sponge | bloom | chrome | blend
    this.bloomThick = 0.5; // gel thickness: how far drops spread
    this.bloomDrop = 12; // drop radius, nail units
    this.bloomPigment = 0.6; // 0 sheer/jelly … 1 pigmented with a darker centre
    this.wet = null;
    this.mirrorDraw = false; // paint both halves of the nail at once
    this.frenchStyle = 'deepround'; // see FRENCH_STYLES
    this.frenchDouble = false; // add a thin bare line inside the tip
    this.fillMode = 'solid'; // solid | gradient | aura | edge | outline
    this.colour2 = '#ffffff'; // second gradient colour
    this.guides = false;
    this.lassoMode = false;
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
    const b = layoutBounds(this.layout, this._viewLength(), this.skin === 'presson' ? BASE_Y + 95 : BASE_Y + 190);
    const pad = this.mode === 'hand' ? 18 : 28;
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const padTop = 62, padBot = 22; // keep the chips and canvas buttons clear of the nails
    const s = Math.min((this.cw - pad * 2) / bw, (this.ch - padTop - padBot) / bh);
    this.fitScale = s;
    this.userZoomed = false;
    this.view = {
      s,
      tx: (this.cw - bw * s) / 2 - b.minX * s,
      ty: padTop + (this.ch - padTop - padBot - bh * s) / 2 - b.minY * s,
    };
    this.requestRender();
    this.emit('view');
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.cure();
    this.mode = mode;
    this.fit();
    this.emit('state');
  }
  setHand(hand) {
    if (hand === this.hand) return;
    this.cure();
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
  lengthOf(nail) {
    return nail.length || this.length;
  }
  /** Longest length on the nails being shown (so the view fits feature lengths). */
  _viewLength() {
    const order = LENGTHS.map((l) => l.id);
    let best = this.length;
    for (const e of this.layout) {
      const l = this.lengthOf(this.nailOf(e));
      if (order.indexOf(l) > order.indexOf(best)) best = l;
    }
    return best;
  }
  setNailLength(length) {
    const n = this.currentNail;
    this._push([n]);
    n.length = length && length !== this.length ? length : null;
    n.changed();
    this.fit();
    this.emit('change');
    this.emit('state');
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
    if (tool !== this.tool) this.cure();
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
        const path = nailPath(this.shapeOf(this.nailOf(e)), this.lengthOf(this.nailOf(e)), widthOf(e.finger));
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
    const gi = this._gItem;
    if (gi) {
      // restart from where the piece is now, so lifting or adding a finger never makes it jump
      const it = gi.item;
      this.gesture.item = gi;
      this.gesture.base = { x: it.x, y: it.y, scale: it.scale, rot: it.rot, v: it.v };
      this.gesture.local = this.gesture.start.map((p) => this.toLocal(gi.entry, p.x, p.y));
    }
  }
  /** Fingers on a piece: one finger moves it, two pinch to resize and twist to rotate. */
  _itemGesture(g, cur) {
    const it = g.item.item, b = g.base;
    const loc = cur.map((p) => this.toLocal(g.item.entry, p.x, p.y));
    const mid = (l) => (l.length > 1 ? { x: (l[0].x + l[1].x) / 2, y: (l[0].y + l[1].y) / 2 } : l[0]);
    const m0 = mid(g.local), m = mid(loc);
    if (it.v !== undefined && (it.art === 'b_french' || it.art === 'b_halfmoon')) {
      // a French tip or half moon follows the nail's shape: moving it changes how deep it goes
      const L = BASE_Y - nailTop(this.lengthOf(g.item.nail));
      const dv = (m.y - m0.y) / L;
      it.v = Math.max(0.02, Math.min(0.92, b.v + (it.art === 'b_halfmoon' ? -dv : dv)));
    } else if (it.art !== 'b_outline') {
      it.x = b.x + m.x - m0.x;
      it.y = b.y + m.y - m0.y;
      if (loc.length > 1) {
        const [a0, b0] = g.local, [a1, b1] = loc;
        const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1;
        it.scale = Math.max(0.01, b.scale * (d1 / d0));
        it.rot = b.rot + Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x);
      }
    }
    g.item.moved = true;
    this.emit('itemselect');
    this.requestRender();
  }
  _endItemGesture() {
    const gi = this._gItem;
    this._gItem = null;
    if (!gi) return;
    if (gi.moved) {
      this._pushSnap([gi.before]);
      this._changed(gi.nail);
    }
    this.selected = { nail: gi.nail, item: gi.item };
    this.emit('itemselect');
    this.requestRender();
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
        const act = this.action;
        // two fingers around the selected piece (even if the first one just missed it): that piece, not the view
        const sel = this.selected, first = [...this.pointers.values()].find((q) => q.type === 'touch');
        let near = null;
        if (touchCount === 2 && !this.gestureLock && sel && first && (this.tool === 'photo' || this.tool === 'shape') && (!act || !/^item-(move|depth|xform|bend)$/.test(act.type) || act.item !== sel.item)) {
          const entry = this.layout.find((en) => this.nailOf(en) === sel.nail);
          if (entry) {
            const m = this.toLocal(entry, (first.x + p.x) / 2, (first.y + p.y) / 2);
            const it = sel.item, px = this.pxInLocal(entry);
            const r = Math.max((Math.max(it.w, it.h * (it.stretch || 1)) * it.scale) / 2, 0) + 45 * px;
            if (isFull(it.art) ? !!this.hitNail((first.x + p.x) / 2, (first.y + p.y) / 2) : Math.hypot(m.x - it.x, m.y - it.y) < r) near = { nail: sel.nail, entry, item: it };
          }
        }
        if (near) {
          if (act) { const id = act.pointerId; this._cancelAction(); const q = this.pointers.get(id); if (q) q.gesture = true; }
          this.selected = { nail: near.nail, item: near.item };
          this._gItem = { ...near, before: this._snapshot(near.nail) };
        } else if (act && act.pointerType === 'touch') {
          const id = act.pointerId;
          if (/^item-/.test(act.type) && !this.gestureLock) {
            // like CapCut: two fingers on a piece pinch, twist and move that piece, not the whole view
            this.action = null;
            this._gItem = { nail: act.nail, entry: act.entry, item: act.item, before: act.before || this._snapshot(act.nail) };
          } else this._cancelAction();
          const q = this.pointers.get(id);
          if (q) q.gesture = true;
        }
        this.pointers.set(e.pointerId, { ...p, sx: p.x, sy: p.y, type, gesture: true });
        if (touchCount >= 2) this.gestureLock = true;
        if (!this.tapG) this.tapG = { t0: performance.now(), max: 0, moved: false, view: { ...this.view } };
        if (this._gItem) this.tapG.onItem = true;
        this.tapG.max = Math.max(this.tapG.max, touchCount);
        for (const q of this.pointers.values()) if (q.type === 'touch' && q.sx === undefined) { q.sx = q.x; q.sy = q.y; }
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
      if (this.tapG && q.sx !== undefined && Math.hypot(q.x - q.sx, q.y - q.sy) > 12) this.tapG.moved = true;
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
      else { this.gesture = null; this._endItemGesture(); }
    } else if (this.action && this.action.pointerId === e.pointerId) {
      if (cancelled) this._cancelAction();
      else this._endAction(this._pt(e));
    }
    if (![...this.pointers.values()].some((p) => p.type === 'touch')) {
      this.gestureLock = false;
      const t = this.tapG;
      this.tapG = null;
      if (t && !t.moved && !t.onItem && performance.now() - t.t0 < 400 && t.max >= 2) {
        this.view = t.view;
        if (t.max === 2) this.undo();
        else this.redo();
        this.emit('gesture', t.max === 2 ? 'undo' : 'redo');
        this.requestRender();
      }
    }
  }

  _updateGesture() {
    const g = this.gesture;
    if (!g) return;
    const cur = g.ids.map((id) => this.pointers.get(id)).filter(Boolean);
    if (cur.length !== g.ids.length || !cur.length) return;
    if (g.item) return this._itemGesture(g, cur);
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
        const sit = this.selected.item;
        // Handles only on pieces big enough on screen, and only when the finger is nearer the handle
        // than the middle; otherwise one finger moves the piece (two fingers resize and rotate).
        const bigEnough = Math.hypot(c.x - sit.x, c.y - sit.y) / px > 56;
        const dMid = Math.hypot(l.x - sit.x, l.y - sit.y);
        if (bigEnough && canFlex(sit)) {
          const hb = itemBendHandle(sit);
          const dh = Math.hypot(l.x - hb.x, l.y - hb.y);
          if (dh < 18 * px && dh < dMid) {
            this.action = { ...base, type: 'item-bend', entry, item: sit, nail: this.selected.nail, l0: l, st0: sit.stretch || 1, bend0: sit.bend || 0, before: null };
            return;
          }
        }
        const dc = Math.hypot(l.x - c.x, l.y - c.y);
        if (bigEnough && dc < 18 * px && dc < dMid) {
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
    // the selected piece can be picked up anywhere it shows, even where it hangs off the nail
    if ((this.tool === 'photo' || this.tool === 'shape') && this.selected) {
      const entry = this.layout.find((en) => this.nailOf(en) === this.selected.nail);
      const it = this.selected.item;
      if (entry && !isFull(it.art)) {
        const l = this.toLocal(entry, p.x, p.y);
        const grab = Math.hypot(l.x - it.x, l.y - it.y) < 30 * this.pxInLocal(entry); // small pieces: a finger-sized target
        if (grab || this._hitItem(this.selected.nail, l, (x) => x === it)) {
          this.action = { ...base, type: 'item-move', entry, nail: this.selected.nail, item: it, l0: l, x0: it.x, y0: it.y, before: null };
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
        if (this.lassoMode) {
          this.action = { ...base, type: 'lasso', entry, nail, pts: [local] };
          this.requestRender();
          return;
        }
        const it = this._hitItem(nail, local, (x) => !isFull(x.art)) || this._hitItem(nail, local);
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
        if (this.fillMode === 'outline') {
          const before = this._snapshot(nail);
          const it = makeBasic('b_outline', this.colour, { thick: Math.max(1, this.size * 0.7) });
          it.key = uid();
          nail.items.push(it);
          this._pushSnap([before]);
          this.selected = { nail, item: it };
          this.emit('itemselect');
          this._changed(nail);
          return;
        }
        this.deselect();
        if (['aura', 'edge', 'outline'].includes(this.fillMode)) {
          this.action = { ...base, type: 'glow', mode: this.fillMode, entry, nail, local, l0: local, l: local };
          this._drawGlowPreview();
          return;
        }
        this.action = { ...base, type: this.fillMode === 'gradient' ? 'gradient' : 'fill', entry, nail, local, l0: local, l: local };
        if (this.fillMode === 'gradient') this._drawGradientPreview();
        return;
      case 'shape': {
        const kind = this.shapeKind;
        if (kind === 'text') {
          // the Text tab adds words from its panel; taps here pick up and move placed pieces
          const hitT = this._hitItem(nail, local, (it) => it.type === 'art');
          if (hitT) {
            this.selected = { nail, item: hitT };
            this.emit('itemselect');
            this.action = { ...base, type: 'item-move', entry, nail, item: hitT, l0: local, x0: hitT.x, y0: hitT.y, before: null };
          } else {
            this.deselect();
            this.action = { ...base, type: 'pan', view: { ...this.view } };
          }
          this.requestRender();
          return;
        }
        if (kind === 'french' || kind === 'halfmoon') {
          // French tips and half moons are pieces: tap to place (or pick up the one already there), drag up or down for depth
          const id = 'b_' + kind, len = this.lengthOf(nail), top = nailTop(len), L = BASE_Y - top;
          let it = this._hitItem(nail, local, (x) => x.art === id);
          let before = null;
          if (!it) {
            before = this._snapshot(nail);
            it = kind === 'french'
              ? makeBasic(id, this.colour, { style: this.frenchStyle, v: (frenchDefaultY(this.frenchStyle, top, L) - top) / L, dbl: this.frenchDouble, thick: 4, gap: 12 })
              : makeBasic(id, this.colour, { v: 0.2 });
            it.key = uid();
            nail.items.push(it);
          }
          // a freshly placed tip keeps the style buttons showing, ready for the next nail; tap it again to edit it
          this.selected = { nail, item: it, fresh: !!before };
          this.emit('itemselect');
          this.action = { ...base, type: 'item-depth', entry, nail, item: it, l0: local, v0: it.v, L, before };
          this.requestRender();
          return;
        }
        if (kind === 'dot') {
          const before = this._snapshot(nail);
          const it = makeBasic('b_dot', this.colour, { x: local.x, y: local.y, scale: Math.max(3, this.size) / 100 });
          it.key = uid();
          nail.items.push(it);
          this.selected = { nail, item: it };
          this.emit('itemselect');
          this.action = { ...base, type: 'item-create', entry, nail, item: it, l0: local, before, minR: Math.max(1.5, this.size / 2) };
          this.requestRender();
          return;
        }
        const art = isStamp(kind) || isPattern(kind);
        // editable art: tap a placed piece to move it; otherwise place a new one
        const hit = art ? this._hitItem(nail, local, (it) => it.type === 'art' && (isPattern(kind) ? isPattern(it.art) : !isFull(it.art))) : null;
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
        if (this.tool === 'brush' && this.brushType === 'bloom') {
          this._wetFor(nail, entry.finger);
          const b = this.addBloom(local.x, local.y, this.colour);
          this.action = { ...base, type: 'bloom', entry, nail, added: [b], last: local };
          return;
        }
        if (this.tool === 'brush' && this.brushType === 'blend') {
          this.action = { ...base, type: 'blend', entry, nail, last: local, before: this._snapshot(nail) };
          return;
        }
        const erase = this.tool === 'eraser';
        const texture = this.tool === 'effect' ? effectTexture(this.effect, this.colour, { style: this.effectStyle, top: nailTop(this.lengthOf(nail)) }) : null;
        this.strokeCtx.clearRect(0, 0, W, H);
        this.maskCtx.clearRect(0, 0, W, H);
        const chrome = this.tool === 'brush' && this.brushType === 'chrome';
        this.action = {
          ...base, type: 'stroke', entry, nail, erase, texture, chrome,
          alpha: texture ? this.strength : 1,
          last: local, lastW: this._width(e), dist: 0, t: performance.now(),
        };
        this._dab(local, local, this._width(e), this._width(e));
        this._afterMove();
        if (this.tool === 'brush' && this.brushType === 'airbrush') this._spray(this.action);
      }
    }
  }

  _width(e) {
    const base = this.tool === 'eraser' ? this.size * 1.6 : this.size;
    if (e.pointerType === 'pen' && e.pressure > 0) return base * (0.25 + 1.05 * e.pressure);
    return base;
  }

  /** Airbrush: keeps spraying while you hold still, so a soft dot builds up where you press. */
  _spray(act) {
    const tick = () => {
      if (this.action !== act) return;
      if (performance.now() - (act.lastMove || 0) > 60) {
        // a little scatter, like real spray, softens the dot's outline
        const j = act.lastW * 0.35, q = { x: act.last.x + (Math.random() - 0.5) * j, y: act.last.y + (Math.random() - 0.5) * j };
        this._dab(q, q, act.lastW, act.lastW);
        this.requestRender();
      }
      setTimeout(tick, 45);
    };
    setTimeout(tick, 45);
  }

  _dab(a, b, wa, wb) {
    this._dabOne(a, b, wa, wb);
    if (this.mirrorDraw) {
      const m = (q) => ({ x: 2 * CX - q.x, y: q.y });
      this._dabOne(m(a), m(b), wa, wb);
    }
  }

  _dabOne(a, b, wa, wb) {
    const act = this.action;
    const g = act.erase || act.texture || act.chrome ? this.maskCtx : this.strokeCtx;
    let type = act.erase || act.chrome ? 'round' : this.brushType;
    if (type === 'airbrush' || type === 'sponge' || type === 'flat') {
      g.setTransform(RES, 0, 0, RES, 0, 0);
      const col = act.erase || act.texture ? '#ffffff' : this.colour;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const step = Math.max(0.6, wb * (type === 'flat' ? 0.12 : 0.2));
      const n = Math.max(1, Math.ceil(dist / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, w = wa + (wb - wa) * t;
        if (type === 'airbrush') {
          // a wide, Gaussian-like spray so the edges stay feathered even as the centre builds up
          const r = w * 1.9;
          const grad = g.createRadialGradient(x, y, 0, x, y, r);
          for (let k = 0; k <= 8; k++) {
            const t = k / 8;
            const al = Math.round(30 * Math.exp(-4 * t * t) * (1 - t) * (1 - t));
            grad.addColorStop(t, col + al.toString(16).padStart(2, '0'));
          }
          g.fillStyle = grad;
          g.fillRect(x - r, y - r, r * 2, r * 2);
        } else if (type === 'sponge') {
          g.fillStyle = col;
          for (let k = 0; k < 6; k++) {
            const ang = Math.random() * Math.PI * 2, rr = Math.random() * w * 0.6;
            g.globalAlpha = 0.25 + Math.random() * 0.45;
            g.beginPath();
            g.arc(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr, Math.max(0.6, w * (0.05 + Math.random() * 0.1)), 0, Math.PI * 2);
            g.fill();
          }
          g.globalAlpha = 1;
        } else {
          // flat brush held at an angle: a chisel-shaped mark
          g.save();
          g.translate(x, y);
          g.rotate(-0.6);
          g.fillStyle = col;
          g.fillRect(-w / 2, -w * 0.14, w, w * 0.28);
          g.restore();
        }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.fillStyle = g.strokeStyle = act.erase || act.texture || act.chrome ? '#fff' : this.colour;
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
      case 'gradient':
        act.l = this.toLocal(act.entry, p.x, p.y);
        this._drawGradientPreview();
        break;
      case 'glow':
        act.l = this.toLocal(act.entry, p.x, p.y);
        this._drawGlowPreview();
        break;
      case 'lasso':
        act.pts.push(this.toLocal(act.entry, p.x, p.y));
        break;
      case 'blend': {
        const l = this.toLocal(act.entry, p.x, p.y);
        this._smudge(act.nail, act.last, l);
        act.last = l;
        act.nail.changed();
        break;
      }
      case 'bloom': {
        // dragging lays a trail of drops, spaced so they merge as they spread
        const l = this.toLocal(act.entry, p.x, p.y);
        if (this.wet && Math.hypot(l.x - act.last.x, l.y - act.last.y) >= this.bloomDrop * 0.9) {
          act.added.push(this.addBloom(l.x, l.y, this.colour));
          act.last = l;
        }
        break;
      }
      case 'stroke': {
        const l = this.toLocal(act.entry, p.x, p.y);
        let w = this._width(e);
        if (this.brushType === 'liner' && !act.erase && !act.texture) {
          // a liner thins out when moved quickly and tapers in at the start
          const now = performance.now(), dl = Math.hypot(l.x - act.last.x, l.y - act.last.y);
          const speed = dl / Math.max(1, now - act.t);
          act.t = now;
          act.dist += dl;
          w *= Math.max(0.3, Math.min(1, 1.15 - speed * 0.35)) * Math.min(1, 0.3 + act.dist / (this.size * 4));
        }
        // light smoothing for wobbly fingers
        const sm = { x: act.last.x + (l.x - act.last.x) * 0.75, y: act.last.y + (l.y - act.last.y) * 0.75 };
        act.lastMove = performance.now();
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
          act.item.scale = (Math.max(act.minR ?? this._stampRadius() * 0.5, d) * 2) / act.item.w;
          act.item.rot = Math.atan2(l.y - act.l0.y, l.x - act.l0.x) + Math.PI / 2;
        }
        this.emit('itemselect');
        break;
      }
      case 'item-depth': {
        const l = this.toLocal(act.entry, p.x, p.y);
        if (!act.before && Math.abs(l.y - act.l0.y) > 2) act.before = this._snapshot(act.nail);
        const dv = (l.y - act.l0.y) / act.L;
        act.item.v = Math.max(0.02, Math.min(0.92, act.v0 + (act.item.art === 'b_halfmoon' ? -dv : dv)));
        this.emit('itemselect');
        break;
      }
      case 'item-move': {
        if (!act.before) act.before = this._snapshot(act.nail);
        const l = this.toLocal(act.entry, p.x, p.y);
        act.item.x = act.x0 + l.x - act.l0.x;
        act.item.y = act.y0 + l.y - act.l0.y;
        // like Canva: pieces click onto the nail's centre line, with a pink guide while they're there
        this._snapLine = Math.abs(act.item.x - CX) < 5 && !act.item.art?.startsWith('b_french');
        if (this._snapLine) act.item.x = CX;
        this.emit('itemselect');
        break;
      }
      case 'item-bend': {
        // drag the bottom handle: along the piece to stretch it, across to curve it
        if (!act.before) act.before = this._snapshot(act.nail);
        const l = this.toLocal(act.entry, p.x, p.y);
        const it = act.item;
        const dx = l.x - act.l0.x, dy = l.y - act.l0.y;
        const c = Math.cos(-it.rot), s = Math.sin(-it.rot);
        const du = dx * c - dy * s, dv = dx * s + dy * c;
        const half = (it.h * it.scale) / 2;
        it.stretch = Math.max(0.3, Math.min(4, act.st0 + dv / Math.max(4, half)));
        it.bend = Math.max(-1.5, Math.min(1.5, act.bend0 + (du / Math.max(4, it.w * it.scale * 0.5)) * (it.flip ? -1 : 1)));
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


  // ---------------------------------------------------------------- blooming gel
  // Drops of colour sit in a wet (uncured) layer and keep spreading, with soft feathered edges,
  // until you cure them: then they are painted into the nail's active layer, frozen at that size.
  get wetActive() { return !!this.wet; }
  _wetSize() {
    if (!this.wetCanvas) {
      this.wetCanvas = document.createElement('canvas');
      this.wetCanvas.width = W / 2; // half resolution keeps the live spreading smooth on a phone
      this.wetCanvas.height = H / 2;
    }
    return this.wetCanvas;
  }
  _wetFor(nail, finger) {
    if (this.wet && this.wet.nail !== nail) this.cure();
    if (!this.wet) { this.wet = { nail, finger, blooms: [], extras: [] }; this.emit('wet'); }
    return this.wet;
  }
  /** Adds one drop. opts: drop (radius in nail units), delay (ms), pigment, thick, outline (colour of a leopard rim). */
  addBloom(x, y, colour, opts = {}) {
    const w = this.wet;
    if (!w) return null;
    const b = {
      x, y, c: colour, drop: opts.drop ?? this.bloomDrop, t0: performance.now() + (opts.delay || 0),
      p: opts.pigment ?? this.bloomPigment, th: opts.thick ?? this.bloomThick, outline: opts.outline || null,
      s: [0, 1, 2, 3].map(() => Math.random() * Math.PI * 2),
    };
    w.blooms.push(b);
    this._wetTick();
    return b;
  }
  _bloomR(b, now) {
    const t = (now - b.t0) / 1000;
    if (t <= 0) return 0;
    const r0 = b.drop * 0.35, max = b.drop * (1 + b.th * 2.2), tau = 0.9 + b.th * 1.8;
    return r0 + (max - r0) * (1 - Math.exp(-t / tau));
  }
  _bloomDone(b, now) { return (now - b.t0) / 1000 > 4 * (0.9 + b.th * 1.8); }
  /** Draws the wet layer into g (already scaled to nail units). */
  _drawWet(g, w, now) {
    // Where blooms meet they press against each other instead of mixing: each bloom is cut off along
    // the line where it meets a neighbour (weighted by size, so a bigger bloom pushes further), with a
    // thin gap of gel between them. A drop that lands inside another pushes it out into a ring.
    const live = w.blooms.map((b) => ({ b, r: this._bloomR(b, now) })).filter((x) => x.r > 0);
    const GAP = 1.6;
    for (const { b, r } of live) {
      g.save();
      const R0 = r * (1.3 + b.th * 0.4) + 4; // how far this bloom's soft edge reaches
      let press = Infinity; // distance to the nearest place it is pressed against a neighbour
      for (const { b: o, r: ro } of live) {
        if (o === b) continue;
        const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy);
        const Ro = ro * (1.3 + o.th * 0.4) + 4;
        if (d >= R0 + Ro) continue; // not touching
        if (d < 0.5 || d + ro < r * 0.92) {
          // the other drop sits inside this one: it pushes this colour out around it
          if (o.t0 > b.t0) {
            g.beginPath();
            g.rect(b.x - R0 - 10, b.y - R0 - 10, (R0 + 10) * 2, (R0 + 10) * 2);
            g.moveTo(o.x + ro + GAP, o.y);
            g.arc(o.x, o.y, ro + GAP, 0, Math.PI * 2, true);
            g.clip('evenodd');
          }
          continue;
        }
        if (d + r < ro * 0.92) continue; // this one sits inside the other: it is drawn whole, the other makes room
        // the meeting line: a weighted bisector, kept between the two centres
        let t = (d * d + r * r - ro * ro) / (2 * d * d);
        t = Math.max(0.12, Math.min(0.88, t));
        press = Math.min(press, d * t - GAP / 2);
        const ux = dx / d, uy = dy / d;
        const mx = b.x + dx * t - ux * GAP / 2, my = b.y + dy * t - uy * GAP / 2;
        const big = (R0 + 20) * 2;
        g.beginPath();
        g.moveTo(mx - uy * big, my + ux * big);
        g.lineTo(mx + uy * big, my - ux * big);
        g.lineTo(mx + uy * big - ux * big, my - ux * big - uy * big);
        g.lineTo(mx - uy * big - ux * big, my + ux * big - uy * big);
        g.closePath();
        g.clip();
      }
      // once it's pressed, a bloom stops pushing into the corners: they stay rounded, with gel showing where three meet
      this._drawBloom(g, b, Math.min(r, press * 1.12), press < Infinity);
      g.restore();
    }
    for (const { b, r } of live) if (b.outline) this._drawBloomOutline(g, b, r);
    this._drawVeins(g, w);
  }
  _drawBloom(g, b, r, pressed = false) {
    {
      const p = b.p, feather = pressed ? 0.14 : 0.25 + b.th * 0.4, R = r * (1 + feather);
      const inner = darken(b.c, 0.28 * p);
      // sheer gel collects a little more colour at the edge; pigmented colour is densest in the middle
      const body = [[0, 0.36 + 0.58 * p, inner], [0.5, 0.38 + 0.44 * p, b.c], [0.82, 0.5 + 0.02 * p, b.c]];
      for (let k = 0; k < 3; k++) {
        const a = b.s[k], rr = r * (0.9 + 0.12 * Math.sin(b.s[3] + k * 2.1));
        const x = b.x + Math.cos(a) * r * 0.1, y = b.y + Math.sin(a) * r * 0.1, RR = rr * (1 + feather);
        const gr = g.createRadialGradient(x, y, 0, x, y, RR);
        for (const [t, al, c] of body) {
          const each = 1 - Math.pow(1 - al, 1 / 2.2);
          gr.addColorStop((t * rr) / RR, c + Math.round(each * 255).toString(16).padStart(2, '0'));
        }
        gr.addColorStop(1, b.c + '00');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, RR, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  _drawBloomOutline(g, b, r) {
        // leopard: broken dark marks around the bloom, added after it has spread
        g.strokeStyle = b.outline;
        g.lineCap = 'round';
        g.lineWidth = Math.max(3, r * 0.3);
        const n = 2 + (b.s[3] > Math.PI ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const a0 = b.s[0] + (k / n) * Math.PI * 2, span = (Math.PI * 2 / n) * (0.62 + 0.18 * Math.sin(b.s[1] + k));
          g.beginPath();
          g.ellipse(b.x, b.y, r * 1.08, r * 0.98, b.s[2], a0, a0 + span);
          g.stroke();
        }
  }
  _drawVeins(g, w) {
    for (const v of w.extras) {
      // marble veins: a soft bleed with a fine line through it
      for (const [lw, al] of [[v.w * 3, 0.22], [v.w, 0.8]]) {
        g.strokeStyle = v.c + Math.round(al * 255).toString(16).padStart(2, '0');
        g.lineWidth = lw;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        v.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    }
  }
  _renderWet(now = performance.now()) {
    const w = this.wet;
    const c = this._wetSize();
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    if (!w) return;
    g.setTransform(RES / 2, 0, 0, RES / 2, 0, 0);
    this._drawWet(g, w, now);
  }
  _wetTick() {
    if (this._wetRaf) return;
    let last = 0;
    const step = (now) => {
      this._wetRaf = 0;
      const w = this.wet;
      if (!w) return;
      if (now - last > 30) { // about 30 frames a second is plenty for a slow spread
        last = now;
        this._renderWet(now);
        this.requestRender();
      }
      const spreading = w.blooms.some((b) => !this._bloomDone(b, now));
      if (spreading !== w.spreading) { w.spreading = spreading; this.emit('wet'); }
      if (spreading) this._wetRaf = requestAnimationFrame(step);
      else { this._renderWet(now); this.requestRender(); }
    };
    this._wetRaf = requestAnimationFrame(step);
  }
  /** Cure: freezes the blooms at their current size and paints them into the nail. Returns false if nothing was wet. */
  cure() {
    const w = this.wet;
    if (!w) return false;
    const now = performance.now();
    this.wet = null;
    cancelAnimationFrame(this._wetRaf);
    this._wetRaf = 0;
    const shown = w.blooms.filter((b) => this._bloomR(b, now) > 0);
    if (shown.length || w.extras.length) {
      this._push([w.nail]);
      const g = w.nail.ctx;
      g.save();
      g.setTransform(RES, 0, 0, RES, 0, 0);
      this._drawWet(g, w, now);
      g.restore();
      for (const c of new Set([...shown.map((b) => b.c), ...w.extras.map((v) => v.c)])) {
        w.nail.layer.record({ op: 'brush', colour: c, brush: 'bloom' });
        this.emit('used', c);
      }
      this._changed(w.nail);
    }
    this._renderWet();
    this.emit('wet');
    this.requestRender();
    return true;
  }
  /** Wipes uncured gel away (like wiping it off before curing). */
  discardWet() {
    if (!this.wet) return false;
    this.wet = null;
    cancelAnimationFrame(this._wetRaf);
    this._wetRaf = 0;
    this._renderWet();
    this.emit('wet');
    this.requestRender();
    return true;
  }
  /** Ready-made blooming designs on the selected nail, using the current colour. */
  bloomPreset(kind) {
    const nail = this.currentNail, finger = this.finger;
    const len = this.lengthOf(nail), top = nailTop(len), L = BASE_Y - top, hw = HALF * widthOf(finger);
    const w = this._wetFor(nail, finger);
    const c = this.colour;
    const hue = (hex, dh) => { const h = rgbToHsv(hexToRgb(hex)); return rgbToHex(hsvToRgb({ h: (h.h + dh + 360) % 360, s: Math.max(0.35, h.s), v: Math.max(0.55, h.v) })); };
    const add = (x, y, col, o) => this.addBloom(x, y, col, o);
    const cy = top + L * 0.5;
    if (kind === 'flower') {
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
        add(CX + Math.cos(a) * hw * 0.5, cy + Math.sin(a) * hw * 0.55, c, { drop: hw * 0.17, delay: k * 220, thick: Math.min(this.bloomThick, 0.35) });
      }
      add(CX, cy, darken(c, 0.4), { drop: hw * 0.09, delay: 1400, pigment: 1, thick: 0.2 });
    } else if (kind === 'leopard') {
      const spots = [[-0.45, 0.22], [0.4, 0.3], [-0.1, 0.45], [0.45, 0.6], [-0.45, 0.68], [0.05, 0.84]];
      spots.forEach(([u, v], k) => add(CX + u * hw, top + v * L, c, { drop: hw * (0.17 + Math.random() * 0.06), delay: k * 150, outline: '#2a1a10', thick: Math.min(this.bloomThick, 0.3) }));
    } else if (kind === 'marble') {
      for (let k = 0; k < 4; k++) add(CX + (k % 2 ? 0.3 : -0.25) * hw, top + L * (0.2 + k * 0.2), c, { drop: hw * 0.24, delay: k * 200, pigment: 0.3 });
      const vein = (x0, dir) => {
        const pts = [];
        let x = x0, y = top - 10;
        while (y < BASE_Y + 10) { pts.push([x, y]); x += dir * (6 + Math.random() * 10) + (Math.random() - 0.5) * 14; y += 26 + Math.random() * 20; }
        return pts;
      };
      w.extras.push({ pts: vein(CX - hw * 0.6, 1), c: darken(c, 0.35), w: 1.6 }, { pts: vein(CX + hw * 0.5, -0.6), c: darken(c, 0.2), w: 1.1 });
    } else if (kind === 'tiedye') {
      const cols = [c, hue(c, 70), hue(c, -70)];
      for (const [vy, d0] of [[0.33, 0], [0.72, 400]]) {
        [0.55, 0.4, 0.26, 0.13].forEach((s, k) => add(CX, top + L * vy, cols[k % 3], { drop: hw * s * 0.8, delay: d0 + k * 650, pigment: 0.85, thick: 0.3 }));
      }
    }
    this.emit('wet');
  }

  _afterMove() {
    const act = this.action;
    if (act && act.type === 'stroke' && act.chrome) {
      // live preview: flat metal; the full 3D shading appears when you lift
      const g = this.strokeCtx;
      g.globalCompositeOperation = 'copy';
      g.drawImage(this.mask, 0, 0);
      g.globalCompositeOperation = 'source-in';
      const grad = g.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#f4f4f8'); grad.addColorStop(0.5, this.colour); grad.addColorStop(1, '#8a8a96');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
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

  /** Blend brush: drags the paint already on the layer along with your stroke. */
  _smudge(nail, a, b) {
    const r = Math.max(3, this.size * 0.8);
    const pairs = [[a, b]];
    if (this.mirrorDraw) pairs.push([{ x: 2 * CX - a.x, y: a.y }, { x: 2 * CX - b.x, y: b.y }]);
    if (!this._smudgeCv) { this._smudgeCv = document.createElement('canvas'); }
    const sc = this._smudgeCv, size = Math.ceil(r * 2 * RES);
    sc.width = sc.height = size;
    const sg = sc.getContext('2d');
    for (const [p0, p1] of pairs) {
      const n = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y) / (r * 0.3)));
      let prev = p0;
      for (let i = 1; i <= n; i++) {
        const t = i / n, q = { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t };
        sg.globalCompositeOperation = 'copy';
        sg.drawImage(nail.canvas, (prev.x - r) * RES, (prev.y - r) * RES, size, size, 0, 0, size, size);
        sg.globalCompositeOperation = 'destination-in';
        const grad = sg.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        grad.addColorStop(0, 'rgba(0,0,0,0.6)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        sg.fillStyle = grad;
        sg.fillRect(0, 0, size, size);
        sg.globalCompositeOperation = 'source-over';
        nail.ctx.drawImage(sc, (q.x - r) * RES, (q.y - r) * RES);
        prev = q;
      }
    }
  }

  /**
   * Aura, edge glow and outline fills, all following the nail's own shape.
   * aura: a soft smoky centre at the tap point (drag outwards to size it)
   * edge: colour hugging the edges and fading towards the middle (drag to set how far it reaches)
   * outline: a crisp rim around the whole nail (thickness from the size slider)
   */
  _drawGlowPreview() {
    const act = this.action;
    const g = this.strokeCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const len = this.lengthOf(act.nail);
    const wf = widthOf(act.entry.finger);
    renderGlow(g, nailPath(this.shapeOf(act.nail), len, wf), act.mode, this.colour, {
      x: act.l0.x, y: act.l0.y, d: Math.hypot(act.l.x - act.l0.x, act.l.y - act.l0.y),
      hw: HALF * wf, L: BASE_Y - nailTop(len), size: this.size,
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.requestRender();
  }

  _drawGradientPreview() {
    const act = this.action;
    const g = this.strokeCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const top = nailTop(this.lengthOf(act.nail));
    let { l0, l } = act;
    if (Math.hypot(l.x - l0.x, l.y - l0.y) < 8) { l0 = { x: CX, y: top }; l = { x: CX, y: BASE_Y }; } // a tap: tip to cuticle
    const grad = g.createLinearGradient(l0.x, l0.y, l.x, l.y);
    grad.addColorStop(0, this.colour);
    grad.addColorStop(1, this.colour2);
    g.fillStyle = grad;
    g.fill(nailPath(this.shapeOf(act.nail), this.lengthOf(act.nail), widthOf(act.entry.finger)));
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.requestRender();
  }

  /** Lasso: cut the outlined paint out of the layer into a piece you can move, size and rotate. */
  _cutLasso(act) {
    if (act.pts.length < 6) { this.requestRender(); return; }
    const xs = act.pts.map((q) => q.x), ys = act.pts.map((q) => q.y);
    const x0 = Math.max(0, Math.min(...xs)), y0 = Math.max(0, Math.min(...ys));
    const x1 = Math.min(NW, Math.max(...xs)), y1 = Math.min(NH, Math.max(...ys));
    if (x1 - x0 < 3 || y1 - y0 < 3) return;
    this._push([act.nail]);
    const path = new Path2D();
    act.pts.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y)));
    path.closePath();
    const cut = document.createElement('canvas');
    cut.width = Math.ceil((x1 - x0) * RES);
    cut.height = Math.ceil((y1 - y0) * RES);
    const cg = cut.getContext('2d');
    cg.setTransform(RES, 0, 0, RES, -x0 * RES, -y0 * RES);
    cg.clip(path);
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.drawImage(act.nail.canvas, -x0 * RES, -y0 * RES);
    const lg = act.nail.ctx;
    lg.save();
    lg.setTransform(RES, 0, 0, RES, 0, 0);
    lg.clip(path);
    lg.clearRect(0, 0, NW, NH);
    lg.restore();
    const it = { key: uid(), type: 'cut', img: cut, w: cut.width, h: cut.height, x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: 1 / RES, rot: 0, opacity: 1, clip: true, flip: false };
    canvasToBlob(cut, 'image/png').then((b) => { it.blob = b; });
    act.nail.items.push(it);
    this.lassoMode = false;
    this.selected = { nail: act.nail, item: it };
    this._changed(act.nail);
    this.emit('itemselect');
    this.emit('state');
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
      case 'french': {
        // micro French: a tap anywhere keeps the tip thin, just inside the free edge
        const y = this.frenchStyle === 'micro' ? Math.min(l.y, nailTop(this.lengthOf(act.nail)) + 55) : l.y;
        const wf = widthOf(act.entry.finger);
        if (this.frenchStyle === 'gradient') {
          // tip colour that fades away to nothing where you tap
          const top = nailTop(this.lengthOf(act.nail));
          const gr = g.createLinearGradient(0, top, 0, Math.max(top + 40, y));
          gr.addColorStop(0, this.colour); gr.addColorStop(0.3, this.colour); gr.addColorStop(1, this.colour + '00');
          g.fillStyle = gr;
          g.fillRect(0, 0, NW, NH);
          break;
        }
        g.fill(frenchPath(y, this.frenchStyle, wf));
        if (this.frenchStyle === 'double') {
          // a thin bare gap inside the tip
          g.globalCompositeOperation = 'destination-out';
          g.lineWidth = 6;
          g.stroke(frenchLinePath(y, wf));
          g.globalCompositeOperation = 'source-over';
        }
        break;
      }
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
      case 'bloom':
        this.emit('wet');
        break;
      case 'pan':
        if (!act.moved && this.mode === 'hand') {
          // a tap off the nails does nothing else
        }
        break;
      case 'dropper':
        this._sample(p, true);
        break;
      case 'glow':
        this._push([act.nail]);
        act.nail.ctx.drawImage(this.stroke, 0, 0);
        this.strokeCtx.clearRect(0, 0, W, H);
        act.nail.layer.record({ op: act.mode, colour: this.colour });
        this.emit('used', this.colour);
        this._changed(act.nail);
        break;
      case 'gradient':
        this._push([act.nail]);
        act.nail.ctx.drawImage(this.stroke, 0, 0);
        this.strokeCtx.clearRect(0, 0, W, H);
        act.nail.layer.record({ op: 'gradient', colour: this.colour, colour2: this.colour2 });
        this.emit('used', this.colour);
        this.emit('used', this.colour2);
        this._changed(act.nail);
        break;
      case 'blend':
        this._pushSnap([act.before]);
        act.nail.layer.record({ op: 'blend' });
        this._changed(act.nail);
        break;
      case 'lasso':
        this._cutLasso(act);
        break;
      case 'fill':
        this._push([act.nail]);
        this._floodFill(act.nail, act.local, act.entry.finger);
        act.nail.layer.record({ op: 'fill', colour: this.colour });
        this.emit('used', this.colour);
        this._changed(act.nail);
        break;
      case 'stroke':
        if (act.chrome) {
          this._push([act.nail]);
          const { metal, shadow } = chromeLines(this.mask, this.colour, this.size * RES * 0.45);
          const g = act.nail.ctx;
          g.drawImage(shadow, RES * 1.5, RES * 2.5);
          g.drawImage(metal, 0, 0);
          act.nail.layer.record({ op: 'brush', colour: this.colour, brush: 'chrome' });
          this.emit('used', this.colour);
          this.strokeCtx.clearRect(0, 0, W, H);
          this.maskCtx.clearRect(0, 0, W, H);
          this._changed(act.nail);
          break;
        }
        if (act.texture && !act.moved && performance.now() - act.t0 < 350) {
          // a tap with an effect covers the whole nail
          this._push([act.nail]);
          act.nail.ctx.globalAlpha = this.strength;
          act.nail.ctx.drawImage(act.texture, 0, 0);
          act.nail.ctx.globalAlpha = 1;
          act.nail.layer.record({ op: 'effect', effect: this.effect, style: this.effect === 'cateye' ? this.effectStyle : null, colour: this.colour, whole: true });
          this.emit('used', this.colour);
        } else {
          if (!act.erase) act.nail.layer.record(act.texture ? { op: 'effect', effect: this.effect, style: this.effect === 'cateye' ? this.effectStyle : null, colour: this.colour } : { op: 'brush', colour: this.colour, brush: this.brushType });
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
        if (this.shapeKind === 'line') {
          this.strokeCtx.clearRect(0, 0, W, H);
          this._push([act.nail]);
          let { l0, l } = act;
          if (Math.hypot(l.x - l0.x, l.y - l0.y) < 6) { l0 = { x: l.x - 20, y: l.y }; l = { x: l.x + 20, y: l.y }; }
          const len = Math.hypot(l.x - l0.x, l.y - l0.y), sc = len / 100;
          const it = makeBasic('b_line', this.colour, { x: (l0.x + l.x) / 2, y: (l0.y + l.y) / 2, rot: Math.atan2(l.y - l0.y, l.x - l0.x), scale: sc, h: 30 / sc, thick: Math.max(1, this.size * 0.5) });
          it.key = uid();
          act.nail.items.push(it);
          this.selected = { nail: act.nail, item: it };
          this.emit('itemselect');
          this._changed(act.nail);
          break;
        }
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
        const it = makeArt(this.shapeKind, this.colour, 0, 0, 0, 0, nailTop(this.lengthOf(act.nail)));
        it.key = uid();
        act.nail.items.push(it);
        this.selected = { nail: act.nail, item: it, fresh: true };
        this._changed(act.nail);
        this.emit('itemselect');
        this.emit('used', this.colour);
        break;
      }
      case 'item-depth':
      case 'item-bend':
      case 'item-move':
      case 'item-xform':
        this._snapLine = false;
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
    clearTimeout(this._lpTimer);
    if (!act) return;
    if (act.type === 'blend' && act.before) this._restore(act.before);
    if (act.type === 'bloom' && this.wet) {
      // a second finger landed (pinch or undo tap): take back the drops this touch made
      this.wet.blooms = this.wet.blooms.filter((b) => !act.added.includes(b));
      if (!this.wet.blooms.length && !this.wet.extras.length) this.discardWet(); else this._renderWet();
    }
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
  _outlineMask(finger, shape, length = this.length) {
    const key = shape + length + finger;
    if (this._maskKey === key) return this._maskData;
    const c = raster();
    const g = c.getContext('2d');
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const path = nailPath(shape, length, widthOf(finger));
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
    const mask = this._outlineMask(finger, this.shapeOf(nail), this.lengthOf(nail));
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
    const order = nail.stack().filter((e) => e.item).map((e) => e.item);
    for (let i = order.length - 1; i >= 0; i--) {
      const it = order[i];
      if (filter && !filter(it)) continue;
      const dx = l.x - it.x, dy = l.y - it.y;
      const c = Math.cos(-it.rot), s = Math.sin(-it.rot);
      const u = (dx * c - dy * s) / it.scale, v = (dx * s + dy * c) / it.scale;
      if (Math.abs(u) <= it.w / 2 + Math.abs(it.bend || 0) * it.w * 0.5 && Math.abs(v) <= (it.h * (it.stretch || 1)) / 2) return it;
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
  addText(it) {
    const n = this.currentNail;
    this._push([n]);
    const top = nailTop(this.lengthOf(n));
    it.key = uid();
    it.y = top + (BASE_Y - top) * 0.55;
    n.items.push(it);
    this.selected = { nail: n, item: it };
    this.tool = 'shape';
    this._changed(n);
    this.emit('state');
    this.emit('itemselect');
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
    const fwf = widthOf(Math.max(0, this.hands[this.hand].indexOf(nail)));
    if (item.clip) g.clip(nailPath(this.shapeOf(nail), this.lengthOf(nail), fwf));
    setArtNail({ wf: fwf, shape: this.shapeOf(nail), length: this.lengthOf(nail) });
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
    // straight above the layer you're painting on; pieces keep their place
    const st = n.stack();
    st.splice(st.findIndex((e) => e.layer === n.layer) + 1, 0, { layer: l });
    n.setStack(st);
    n.active = n.layers.indexOf(l);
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
    this.moveInStack({ layer: this.currentNail.layers[i] }, dir);
  }
  /** Bring forward (+1) or send backward (-1) one step, past a paint layer or another piece. */
  moveInStack(what, dir, nail = this.currentNail) {
    const st = nail.stack();
    const i = st.findIndex((e) => (what.item ? e.item === what.item : e.layer === what.layer)), j = i + dir;
    if (i < 0 || j < 0 || j >= st.length) return false;
    this._push([nail]);
    [st[i], st[j]] = [st[j], st[i]];
    nail.setStack(st);
    this._layersChanged(nail);
    this.emit('itemselect');
    return true;
  }
  /** Where something sits: 0 = bottom, and how many things there are. */
  stackPos(what, nail = this.currentNail) {
    const st = nail.stack();
    return { i: st.findIndex((e) => (what.item ? e.item === what.item : e.layer === what.layer)), n: st.length };
  }
  /** A new paint layer straight on top of this piece, ready to paint on (e.g. lines over a French tip). */
  paintAbove(it, nail = this.currentNail) {
    const st = nail.stack();
    const i = st.findIndex((e) => e.item === it);
    if (i < 0) return;
    this._push([nail]);
    const l = new PaintLayer(`Paint ${nail.layers.length + 1}`);
    st.splice(i + 1, 0, { layer: l });
    nail.setStack(st);
    nail.active = nail.layers.indexOf(l);
    this.selected = null;
    this.tool = 'brush';
    this._layersChanged(nail);
    this.emit('state');
    this.emit('itemselect');
  }
  deleteLayer(i) {
    const n = this.currentNail;
    this._push([n]);
    const gone = n.layers[i];
    if (n.layers.length === 1) { n.layers = [new PaintLayer('Base')]; n.active = 0; }
    else {
      if (n.layer === gone) n.active = Math.max(0, i - 1);
      const keep = n.layers[n.active];
      n.setStack(n.stack().filter((e) => e.layer !== gone));
      n.active = Math.max(0, n.layers.indexOf(keep));
    }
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
    n.setStack(n.stack().filter((e) => e.layer !== top));
    n.active = Math.max(0, n.layers.indexOf(below));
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
    this.moveInStack({ item: it }, dir);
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
    dst.length = src.length;
    dst._content = undefined;
  }

  /** Copy the selected nail to the nails picked ({hand, finger}); the other hand gets a mirror image. */
  copyTo(targets) {
    const src = this.currentNail;
    const list = targets.map((t) => ({ nail: this.hands[t.hand][t.finger], flip: t.hand !== this.hand })).filter((t) => t.nail !== src);
    if (!list.length) return;
    this._push(list.map((t) => t.nail));
    for (const t of list) this._copyNail(src, t.nail, t.flip);
    this.emit('change');
    this.emit('layers');
    this.requestRender();
  }

  /** A saveable copy of the selected nail, for "Saved designs". */
  async exportNail() {
    const n = this.currentNail;
    const layers = [];
    for (const l of n.layers) layers.push({ paint: await canvasToBlob(l.canvas, 'image/png'), name: l.name, visible: l.visible, opacity: l.opacity, ops: l.ops });
    const items = [];
    for (const it of n.items) {
      const { img, ...rest } = it;
      if (it.type !== 'art' && !rest.blob && img) rest.blob = await canvasToBlob(img, 'image/png');
      items.push(rest);
    }
    return { layers, items, finish: n.finish, shape: n.shape };
  }
  async importNail(data) {
    const n = this.currentNail;
    this._push([n]);
    const tmp = new NailState();
    tmp.layers = [];
    for (const sl of data.layers) {
      const l = new PaintLayer(sl.name);
      Object.assign(l, { visible: sl.visible !== false, opacity: sl.opacity ?? 1, ops: (sl.ops || []).map((o) => ({ ...o })) });
      try { l.ctx.drawImage(await createImageBitmap(sl.paint), 0, 0, W, H); } catch (_) {}
      tmp.layers.push(l);
    }
    for (const it of data.items || []) {
      if (it.type === 'art') tmp.items.push({ ...it, key: uid() });
      else try { tmp.items.push({ ...it, key: uid(), img: await createImageBitmap(it.blob) }); } catch (_) {}
    }
    tmp.finish = data.finish || 'glossy';
    tmp.shape = data.shape || null;
    this._copyNail(tmp, n, false);
    n.layers.forEach((l) => l.changed());
    this.emit('change');
    this.emit('layers');
    this.requestRender();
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
    return { nail, layers: nail.layers.map((l) => l.copy()), active: nail.active, items: nail.items.map(cloneItem), finish: nail.finish, shape: nail.shape, length: nail.length };
  }
  _restore(s) {
    s.nail.layers = s.layers.map((l) => l.copy());
    s.nail.active = Math.min(s.active, s.nail.layers.length - 1);
    s.nail.items = s.items.map(cloneItem);
    s.nail.finish = s.finish;
    s.nail.shape = s.shape || null;
    s.nail.length = s.length || null;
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
  undo() { if (this.discardWet()) return; this._swap(this.undoStack, this.redoStack); }
  redo() { this.cure(); this._swap(this.redoStack, this.undoStack); }
  _swap(from, to) {
    const e = from.pop();
    if (!e) return;
    const now = e.map((s) => this._snapshot(s.nail));
    to.push(now);
    const what = this._describe(now, e);
    e.forEach((s) => this._restore(s));
    this.emit('undone', { redo: from === this.redoStack, ...what });
    this.selected = null;
    this.emit('itemselect');
    this.emit('history');
    this.emit('change');
    this.emit('state');
    this.emit('layers');
    this.requestRender();
  }
  /** What a history step changes, for the "Undone: French tip on ring" message. */
  _describe(now, then) {
    const sig = (it) => JSON.stringify(it, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && v.constructor !== Object ? undefined : v));
    const arts = (list) => list.map((it) => (it.type === 'art' ? it.art : 'photo'));
    let kind = 'paint', art = null;
    for (let i = 0; i < now.length; i++) {
      const a = now[i], b = then[i];
      const A = arts(a.items), B = arts(b.items);
      const extra = A.filter((x) => { const j = B.indexOf(x); if (j < 0) return true; B.splice(j, 1); return false; });
      const lost = arts(b.items).filter((x) => { const j = A.indexOf(x); if (j < 0) return true; A.splice(j, 1); return false; });
      if (extra.length) { kind = 'add'; art = extra[extra.length - 1]; break; }
      if (lost.length) { kind = 'remove'; art = lost[lost.length - 1]; break; }
      if (a.items.length && a.items.some((it, k) => sig(it) !== sig(b.items[k]))) { kind = 'edit'; art = arts(a.items)[a.items.findIndex((it, k) => sig(it) !== sig(b.items[k]))]; break; }
      if (a.finish !== b.finish) { kind = 'finish'; art = a.finish; }
      else if (a.shape !== b.shape || a.length !== b.length) kind = 'shape';
      else if (a.layers.length !== b.layers.length) kind = 'layer';
    }
    const where = now.map((s) => { for (const h of ['R', 'L']) { const f = this.hands[h].indexOf(s.nail); if (f >= 0) return { hand: h, finger: f }; } return null; }).filter(Boolean);
    return { kind, art, where };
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
        else if (act.type === 'shape' || act.type === 'glow' || act.type === 'gradient') live = { canvas: this.stroke, alpha: 1 };
      }
      if (!live && this.wet && this.wet.nail === nail) live = { canvas: this._wetSize(), alpha: 1 };
      drawNail(ctx, nail, this.shape, this.length, {
        finger: e.finger,
        skin: skinHex(this.skin),
        guides: this.guides && e.finger === this.finger,
        snapLine: !!this._snapLine && act && act.nail === nail,
        live,
        px: this.pxInLocal(e),
        selected: this.mode === 'hand' && e.finger === this.finger,
        selectedItem: (this.tool === 'photo' || this.tool === 'shape') && this.selected && this.selected.nail === nail ? this.selected.item : null,
      });
      const size = this.sizes && this.sizes[this.hand] && this.sizes[this.hand][e.finger];
      const narrow = 150 * view.s * Math.hypot(e.matrix.a, e.matrix.b) < 64; // small on screen: smaller writing, still the full finger name
      drawLabel(ctx, FINGERS[e.finger] + (size !== undefined && size !== '' && size !== null ? ' · ' + size : ''), narrow ? 11 * this.pxInLocal(e) : Math.max(12.5 * this.pxInLocal(e), 34 / Math.hypot(e.matrix.a, e.matrix.b)), e.finger === this.finger, this.skin === 'presson' ? BASE_Y + 40 : BASE_Y + 150);
    }
    if (act && act.type === 'lasso' && act.pts.length > 1) {
      ctx.setTransform(base.multiply(act.entry.matrix));
      const px = this.pxInLocal(act.entry);
      ctx.beginPath();
      act.pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.lineWidth = 2 * px;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.setLineDash([6 * px, 5 * px]);
      ctx.strokeStyle = '#8f4357';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------------------------------------------------------- serialisation
  async serialise() {
    // wet (uncured) gel isn't saved until it's cured; leaving the app cures it (see main.js)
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
          length: n.length,
          finish: n.finish,
          shape: n.shape,
          items: await Promise.all(n.items.map(async ({ img, ...rest }) => {
            if (rest.type === 'cut' && !rest.blob && img) rest.blob = await canvasToBlob(img, 'image/png');
            return rest;
          })),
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
          n.length = src.length || null;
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
