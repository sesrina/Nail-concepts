// The Board: a Canva-style brain-dump page with the set's nails, reference photos, notes, words and
// colour swatches. Drag anything (it snaps to line up), pinch or drag the corner to resize, tap to get
// a toolbar (copy, forward/back, lock, crop, font, delete), undo/redo, layouts, backgrounds, and
// "Make a post" turns the whole board into a picture. Saved with the set as meta.mood.
const BOARD_W = 1000; // board units; the board is scaled to fit the screen width
const SNAP = 9; // how close (board units) before things snap into line

const NOTE_COLOURS = ['#fdf1b8', '#fbd7e1', '#d9ecf9', '#dff3e1', '#efe3fa'];
export const BOARD_BGS = [
  { id: 'linen', label: 'Linen', css: '#f4efec' },
  { id: 'white', label: 'White', css: '#ffffff' },
  { id: 'blush', label: 'Blush', css: '#f8e4e6' },
  { id: 'sage', label: 'Sage', css: '#e4ece3' },
  { id: 'sky', label: 'Sky', css: '#e3edf6' },
  { id: 'stone', label: 'Stone', css: '#9c9897' },
  { id: 'night', label: 'Night', css: '#24212a' },
];
export const BOARD_FONTS = [
  { id: 'script', label: 'Script', css: '"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive' },
  { id: 'serif', label: 'Classic', css: '"Cormorant Garamond", "Playfair Display", Georgia, serif' },
  { id: 'sans', label: 'Bold', css: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif' },
  { id: 'hand', label: 'Handwritten', css: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' },
];
export const LAYOUTS = [
  { id: 'centre', label: 'Nails in the middle' },
  { id: 'grid', label: 'Neat grid' },
  { id: 'collage', label: 'Scrapbook' },
];
const CROPS = [null, '1 / 1', '4 / 5', '3 / 2']; // original, square, tall, wide
const CROP_LABEL = { null: 'Original', '1 / 1': 'Square', '4 / 5': 'Tall', '3 / 2': 'Wide' };

export class MoodBoard {
  /** opts: { el, getMeta, save, photos: () => Promise<[{id, url}]>, renderNails, onOpenNails, colour, onChange } */
  constructor(opts) {
    Object.assign(this, opts);
    this.surface = this.el.querySelector('.mood-surface');
    this.scroller = this.el.querySelector('.mood-scroll');
    this.scale = 1;
    this.selected = null;
    this.undoStack = [];
    this.redoStack = [];
    this.guides = [];
    new ResizeObserver(() => this.layout()).observe(this.scroller);
    // tap empty board: deselect
    this.scroller.addEventListener('pointerdown', (e) => { if (!e.target.closest('.mood-card')) this.select(null); });
  }

  get mood() {
    const meta = this.getMeta();
    if (!meta.mood) meta.mood = { items: {}, notes: [], swatches: [], texts: [], copies: [], bg: 'linen', layout: 'centre' };
    const m = meta.mood;
    m.texts = m.texts || []; m.copies = m.copies || []; m.strokes = m.strokes || []; m.bg = m.bg || 'linen'; m.layout = m.layout || 'centre';
    return m;
  }

  // ---------------------------------------------------------------- history
  _checkpoint() {
    this.undoStack.push(JSON.stringify(this.mood));
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
    this.onChange && this.onChange();
  }
  _restore(json) {
    this.getMeta().mood = JSON.parse(json);
    this.save();
    this.render();
  }
  undo() { if (!this.undoStack.length) return; this.redoStack.push(JSON.stringify(this.mood)); this._restore(this.undoStack.pop()); }
  redo() { if (!this.redoStack.length) return; this.undoStack.push(JSON.stringify(this.mood)); this._restore(this.redoStack.pop()); }

  // ---------------------------------------------------------------- layout
  layout() {
    const w = this.scroller.clientWidth || 360;
    this.scale = w / BOARD_W;
    this.surface.style.transform = `scale(${this.scale})`;
    this._fitHeight();
  }
  _fitHeight() {
    let maxY = 900;
    for (const el of this.surface.querySelectorAll('.mood-card')) maxY = Math.max(maxY, el.offsetTop + el.offsetHeight + 80);
    for (const st of this.mood.strokes || []) for (const p of st.pts) maxY = Math.max(maxY, p[1] + 80);
    this.surface.style.height = maxY + 'px';
    const ink = this.surface.querySelector('.mood-ink');
    if (ink) ink.setAttribute('height', maxY);
    this.el.querySelector('.mood-spacer').style.height = maxY * this.scale + 'px';
  }

  /** Where things go when they have no saved place, for the chosen layout. */
  _autoPlace(kind, i) {
    const L = this.mood.layout;
    const tilt = (k) => (L === 'collage' ? ((k * 37) % 7 - 3) * 1.1 : 0);
    if (L === 'grid') {
      if (kind === 'nails') return { x: 40, y: 30, w: 920, z: 1 };
      if (kind === 'photo') return { x: 40 + (i % 3) * 312, y: 420 + Math.floor(i / 3) * 330, w: 296, z: 2 + i };
      if (kind === 'note') return { x: 40 + (i % 3) * 312, y: 1400 + Math.floor(i / 3) * 220, w: 296, z: 50 + i };
      if (kind === 'text') return { x: 300, y: 330 + i * 70, w: 400, z: 70 + i };
      return { x: 40 + i * 112, y: 330, w: 100, z: 80 + i };
    }
    if (L === 'collage') {
      if (kind === 'nails') return { x: 160, y: 300, w: 680, z: 40, rot: -1.5 };
      const spots = [[20, 20, 300], [360, 10, 280], [680, 30, 300], [10, 620, 330], [400, 660, 260], [690, 600, 290], [180, 960, 300], [520, 980, 300]];
      if (kind === 'photo') { const [x, y, w] = spots[i % spots.length]; return { x: x + Math.floor(i / spots.length) * 40, y: y + Math.floor(i / spots.length) * 600, w, z: 2 + i, rot: tilt(i) }; }
      if (kind === 'note') return { x: 30 + (i % 3) * 330, y: 1300 + Math.floor(i / 3) * 220, w: 220, z: 50 + i, rot: tilt(i + 3) };
      if (kind === 'text') return { x: 250, y: 220 + i * 70, w: 500, z: 70 + i, rot: tilt(i + 5) * 0.5 };
      return { x: 860, y: 320 + i * 120, w: 100, z: 80 + i };
    }
    // nails in the middle
    if (kind === 'nails') return { x: 200, y: 24, w: 600, z: 1 };
    if (kind === 'photo') return { x: 20 + (i % 3) * 330, y: 400 + Math.floor(i / 3) * 330, w: 300, z: 2 + i, rot: ((i * 37) % 7 - 3) * 0.6 };
    if (kind === 'note') return { x: 8, y: 24 + i * 175, w: 180, z: 50 + i, rot: ((i * 53) % 5 - 2) * 0.8 };
    if (kind === 'text') return { x: 250, y: 330 + i * 70, w: 500, z: 70 + i };
    return { x: 812, y: 24 + i * 128, w: 104, z: 80 + i };
  }

  async render() {
    const mood = this.mood;
    const meta = this.getMeta();
    const photos = await this.photos();
    const bg = BOARD_BGS.find((b) => b.id === mood.bg) || BOARD_BGS[0];
    this.el.style.setProperty('--mood-bg', bg.css);
    this.surface.innerHTML = '';
    const counts = {};
    const add = (id, kind, build) => {
      const i = (counts[kind] = (counts[kind] ?? -1) + 1);
      const pos = mood.items[id] || (mood.items[id] = this._autoPlace(kind, i));
      if (pos.hidden) return;
      const card = document.createElement('div');
      card.className = `mood-card mood-${kind}`;
      card.dataset.id = id;
      card.dataset.kind = kind;
      build(card, pos);
      const handle = document.createElement('span');
      handle.className = 'mood-resize';
      handle.setAttribute('aria-label', 'Resize');
      card.append(handle);
      this._place(card, pos);
      this._bind(card, id, kind);
      this.surface.append(card);
    };
    add('nails', 'nails', (card) => {
      card.append(this.renderNails());
      const cap = document.createElement('div');
      cap.className = 'mood-cap';
      cap.textContent = meta.name || 'This set';
      card.append(cap);
    });
    const byId = new Map(photos.map((p) => [p.id, p]));
    const photoCard = (ph) => (card, pos) => {
      if (ph.sticker) card.classList.add('mood-sticker');
      const box = document.createElement('div');
      box.className = 'mood-img';
      if (pos.crop) box.style.aspectRatio = pos.crop;
      const img = new Image();
      img.src = ph.url;
      img.alt = '';
      img.draggable = false;
      img.addEventListener('load', () => this._fitHeight());
      box.append(img);
      card.append(box);
      const cr = this.credit && this.credit(ph.id);
      if (cr && (cr.who || cr.via)) {
        const cap = document.createElement('div');
        cap.className = 'mood-credit' + (cr.ok ? '' : ' unsure');
        cap.textContent = cr.who ? `📷 ${cr.who}${cr.ok ? ' ✓' : ' ?'}` : `found via ${cr.via}`;
        card.append(cap);
      }
    };
    photos.forEach((ph) => add(ph.id, 'photo', photoCard(ph)));
    mood.copies.forEach((c) => { const ph = byId.get(c.of); if (ph) add(c.id, 'photo', photoCard(ph)); });
    mood.notes.forEach((n) => add(n.id, 'note', (card) => {
      card.style.background = n.bg;
      card.append(this._editable(n, 'Ideas, client wishes, colours…', 'mood-note-text'));
    }));
    mood.texts.forEach((t) => add(t.id, 'text', (card, pos) => {
      const f = BOARD_FONTS.find((x) => x.id === t.font) || BOARD_FONTS[0];
      const el = this._editable(t, 'Type here', 'mood-text-text');
      el.style.fontFamily = f.css;
      el.style.color = t.colour;
      el.style.fontSize = Math.max(14, pos.w * 0.16) + 'px';
      card.append(el);
    }));
    mood.swatches.forEach((s) => add(s.id, 'swatch', (card) => {
      const chip = document.createElement('div');
      chip.className = 'mood-chip';
      chip.style.background = s.hex;
      const lbl = document.createElement('div');
      lbl.className = 'mood-chip-lbl';
      lbl.textContent = s.hex.toUpperCase();
      card.append(chip, lbl);
    }));
    this.layout();
    this._renderStrokes();
    if (this.selected && !mood.items[this.selected]) this.selected = null;
    this._markSelected();
    this.onChange && this.onChange();
  }
  _editable(obj, placeholder, cls) {
    const t = document.createElement('div');
    t.className = cls;
    t.contentEditable = 'true';
    t.textContent = obj.text;
    t.dataset.placeholder = placeholder;
    t.addEventListener('focus', () => { this._typing = JSON.stringify(this.mood); });
    t.addEventListener('blur', () => {
      if (this._typing && this._typing !== JSON.stringify(this.mood)) { this.undoStack.push(this._typing); this.redoStack = []; setTimeout(() => this.onChange && this.onChange(), 350); }
      this._typing = null;
    });
    t.addEventListener('input', () => { obj.text = t.textContent.slice(0, 600); this.save(); this._fitHeight(); });
    return t;
  }

  _place(card, pos) {
    card.style.left = pos.x + 'px';
    card.style.top = pos.y + 'px';
    card.style.width = pos.w + 'px';
    card.style.zIndex = pos.z || 1;
    card.style.transform = pos.rot ? `rotate(${pos.rot}deg)` : '';
    card.classList.toggle('locked', !!pos.locked);
    if (card.dataset.kind === 'text') {
      const el = card.querySelector('.mood-text-text');
      if (el) el.style.fontSize = Math.max(14, pos.w * 0.16) + 'px';
    }
  }

  // ---------------------------------------------------------------- selection + toolbar actions
  select(id) {
    this.selected = id;
    this._markSelected();
    this.onChange && this.onChange();
  }
  _markSelected() {
    for (const c of this.surface.querySelectorAll('.mood-card')) c.classList.toggle('sel', c.dataset.id === this.selected);
  }
  get selectedKind() {
    const c = this.selected && this.surface.querySelector(`[data-id="${CSS.escape(this.selected)}"]`);
    return c ? c.dataset.kind : null;
  }
  get selectedPos() { return this.selected ? this.mood.items[this.selected] : null; }
  selectedText() { return this.mood.texts.find((t) => t.id === this.selected) || null; }

  _zRange() { const zs = Object.values(this.mood.items).map((p) => p.z || 0); return [Math.min(0, ...zs), Math.max(0, ...zs)]; }
  forward() { const p = this.selectedPos; if (!p) return; this._checkpoint(); p.z = this._zRange()[1] + 1; this.save(); this.render(); }
  backward() { const p = this.selectedPos; if (!p) return; this._checkpoint(); p.z = this._zRange()[0] - 1; this.save(); this.render(); }
  toggleLock() { const p = this.selectedPos; if (!p) return; this._checkpoint(); p.locked = !p.locked; this.save(); this.render(); }
  cycleCrop() {
    const p = this.selectedPos;
    if (!p || this.selectedKind !== 'photo') return;
    this._checkpoint();
    p.crop = CROPS[(CROPS.indexOf(p.crop || null) + 1) % CROPS.length];
    this.save();
    this.render();
    return CROP_LABEL[p.crop || null];
  }
  cropLabel() { const p = this.selectedPos; return CROP_LABEL[(p && p.crop) || null]; }
  cycleFont() {
    const t = this.selectedText();
    if (!t) return;
    this._checkpoint();
    t.font = BOARD_FONTS[(BOARD_FONTS.findIndex((f) => f.id === t.font) + 1) % BOARD_FONTS.length].id;
    this.save();
    this.render();
    return BOARD_FONTS.find((f) => f.id === t.font).label;
  }
  fontLabel() { const t = this.selectedText(); return t ? (BOARD_FONTS.find((f) => f.id === t.font) || BOARD_FONTS[0]).label : ''; }
  recolourText(hex) { const t = this.selectedText(); if (!t) return; this._checkpoint(); t.colour = hex; this.save(); this.render(); }
  duplicate() {
    const id = this.selected, kind = this.selectedKind, pos = this.selectedPos;
    if (!id || kind === 'nails') return false;
    this._checkpoint();
    const mood = this.mood, nid = kind + '-' + Date.now().toString(36);
    if (kind === 'note') { const n = mood.notes.find((x) => x.id === id); mood.notes.push({ ...n, id: nid }); }
    if (kind === 'text') { const t = mood.texts.find((x) => x.id === id); mood.texts.push({ ...t, id: nid }); }
    if (kind === 'swatch') { const s = mood.swatches.find((x) => x.id === id); mood.swatches.push({ ...s, id: nid }); }
    if (kind === 'photo') { const of = (mood.copies.find((c) => c.id === id) || {}).of || id; mood.copies.push({ id: nid, of }); }
    mood.items[nid] = { ...pos, x: pos.x + 30, y: pos.y + 30, z: this._zRange()[1] + 1, locked: false };
    this.selected = nid;
    this.save();
    this.render();
    return true;
  }
  removeSelected() {
    const id = this.selected, kind = this.selectedKind;
    if (!id) return;
    this._checkpoint();
    const mood = this.mood;
    if (kind === 'note') mood.notes = mood.notes.filter((n) => n.id !== id);
    if (kind === 'text') mood.texts = mood.texts.filter((n) => n.id !== id);
    if (kind === 'swatch') mood.swatches = mood.swatches.filter((s) => s.id !== id);
    if (kind === 'photo' && mood.copies.some((c) => c.id === id)) mood.copies = mood.copies.filter((c) => c.id !== id);
    else if (kind === 'photo' || kind === 'nails') { mood.items[id].hidden = true; this.selected = null; this.save(); this.render(); return; } // the photo stays in the set
    delete mood.items[id];
    this.selected = null;
    this.save();
    this.render();
  }

  // ---------------------------------------------------------------- dragging, snapping, resizing
  _rects(exceptId) {
    const out = [];
    for (const c of this.surface.querySelectorAll('.mood-card')) {
      if (c.dataset.id === exceptId) continue;
      out.push({ l: c.offsetLeft, t: c.offsetTop, r: c.offsetLeft + c.offsetWidth, b: c.offsetTop + c.offsetHeight });
    }
    return out;
  }
  /** Snap a moving card to the board's centre and to other cards' edges and centres; returns guide lines. */
  _snap(pos, card, others) {
    const w = card.offsetWidth, h = card.offsetHeight;
    const xs = [[pos.x, 0], [pos.x + w / 2, w / 2], [pos.x + w, w]];
    const ys = [[pos.y, 0], [pos.y + h / 2, h / 2], [pos.y + h, h]];
    const tx = [BOARD_W / 2, 20, BOARD_W - 20], ty = [];
    for (const o of others) { tx.push(o.l, (o.l + o.r) / 2, o.r); ty.push(o.t, (o.t + o.b) / 2, o.b); }
    const guides = [];
    let bx = null, by = null;
    for (const [v, off] of xs) for (const t of tx) if (Math.abs(v - t) < SNAP && (!bx || Math.abs(v - t) < bx.d)) bx = { d: Math.abs(v - t), x: t - off, line: t };
    for (const [v, off] of ys) for (const t of ty) if (Math.abs(v - t) < SNAP && (!by || Math.abs(v - t) < by.d)) by = { d: Math.abs(v - t), y: t - off, line: t };
    if (bx) { pos.x = bx.x; guides.push({ x: bx.line }); }
    if (by) { pos.y = by.y; guides.push({ y: by.line }); }
    return guides;
  }
  _showGuides(guides) {
    for (const g of this.surface.querySelectorAll('.mood-guide')) g.remove();
    for (const g of guides) {
      const el = document.createElement('div');
      el.className = 'mood-guide ' + (g.x != null ? 'v' : 'h');
      if (g.x != null) el.style.left = g.x + 'px'; else el.style.top = g.y + 'px';
      this.surface.append(el);
    }
  }

  _bind(card, id, kind) {
    const touches = new Map();
    let start = null;
    card.addEventListener('pointerdown', (e) => {
      const editing = e.target.isContentEditable && document.activeElement === e.target;
      if (!editing) e.preventDefault(); // while typing, a tap still places the cursor
      e.stopPropagation();
      card.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pos = this.mood.items[id];
      start = { editing, pos: { ...pos }, before: JSON.stringify(this.mood), pts: new Map([...touches].map(([k, v]) => [k, { ...v }])), resize: !!e.target.closest('.mood-resize'), moved: false, t: performance.now(), others: this._rects(id) };
      if (this.selected !== id) this.select(id);
    });
    card.addEventListener('pointermove', (e) => {
      if (!start || !touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pos = this.mood.items[id];
      if (pos.locked) return; // locked: stays put
      const s = this.scale;
      if (touches.size >= 2) {
        const [a, b] = [...touches.values()];
        const [a0, b0] = [...start.pts.values()];
        if (!b0) { start.pts = new Map([...touches].map(([k, v]) => [k, { ...v }])); start.pos = { ...pos }; return; }
        const k = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(10, Math.hypot(a0.x - b0.x, a0.y - b0.y));
        pos.w = Math.max(60, Math.min(980, start.pos.w * k));
        start.moved = true;
      } else {
        const p0 = [...start.pts.values()][0];
        const dx = (e.clientX - p0.x) / s, dy = (e.clientY - p0.y) / s;
        if (start.editing && Math.hypot(dx, dy) < 10) return; // a small wobble while typing isn't a drag
        if (start.editing) { document.activeElement.blur(); start.editing = false; }
        if (Math.hypot(dx, dy) > 4) start.moved = true;
        if (start.resize) pos.w = Math.max(60, Math.min(980, start.pos.w + dx));
        else {
          pos.x = Math.max(-pos.w * 0.6, Math.min(BOARD_W - 40, start.pos.x + dx));
          pos.y = Math.max(0, start.pos.y + dy);
          this._showGuides(this._snap(pos, card, start.others));
        }
      }
      this._place(card, pos);
    });
    const end = (e) => {
      if (!touches.has(e.pointerId)) return;
      touches.delete(e.pointerId);
      if (touches.size) return;
      this._showGuides([]);
      const tapped = start && !start.moved && performance.now() - start.t < 400;
      if (start && start.moved) { this.undoStack.push(start.before); this.redoStack = []; }
      start = null;
      this._fitHeight();
      this.save();
      this.onChange && this.onChange();
      if (tapped && (kind === 'note' || kind === 'text') && document.activeElement !== card.querySelector('[contenteditable]')) card.querySelector('[contenteditable]').focus();
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
  }

  // ---------------------------------------------------------------- adding
  _addItem(kind, list, obj) {
    this._checkpoint();
    const mood = this.mood;
    list.push(obj);
    mood.items[obj.id] = this._autoPlace(kind, list.length - 1);
    mood.items[obj.id].z = this._zRange()[1] + 1;
    this.selected = obj.id;
    this.save();
    return this.render().then(() => { const el = this.surface.querySelector(`[data-id="${obj.id}"] [contenteditable]`); if (el) el.focus(); });
  }
  addNote() { const m = this.mood; return this._addItem('note', m.notes, { id: 'note-' + Date.now().toString(36), text: '', bg: NOTE_COLOURS[m.notes.length % NOTE_COLOURS.length] }); }
  addText(colour) { const m = this.mood; return this._addItem('text', m.texts, { id: 'text-' + Date.now().toString(36), text: '', font: 'script', colour: colour || '#2b2626' }); }
  /** A cropped piece or sticker cut from a board photo: placed just beside the photo it came from. */
  placeNear(newId, fromId) {
    const mood = this.mood, from = mood.items[fromId] || { x: 100, y: 100, w: 300 };
    this._checkpoint();
    // beside the photo it came from: to the right if there's room, otherwise to the left, otherwise just below
    const w = Math.max(140, Math.min(260, from.w * 0.6));
    const right = from.x + from.w + 24, left = from.x - w - 24;
    const x = right + w <= BOARD_W ? right : left >= 0 ? left : Math.min(BOARD_W - w, from.x + 30);
    const y = right + w <= BOARD_W || left >= 0 ? from.y + 20 : from.y + (this.surface.querySelector(`[data-id="${CSS.escape(fromId)}"]`)?.offsetHeight || 300) + 24;
    let yy = y;
    while (Object.values(mood.items).some((q) => Math.abs(q.x - x) < 30 && Math.abs(q.y - yy) < 30)) yy += 60; // don't stack pieces exactly on top of each other
    mood.items[newId] = { x, y: yy, w, z: this._zRange()[1] + 1 };
    this.selected = newId;
    this.save();
    return this.render();
  }
  addSwatch(hex) { const m = this.mood; return this._addItem('swatch', m.swatches, { id: 'sw-' + Date.now().toString(36), hex }); }
  setBackground(id) { this._checkpoint(); this.mood.bg = id; this.save(); this.render(); }
  /** Re-lays everything out in a layout (and brings back anything taken off the board). */
  applyLayout(id) {
    this._checkpoint();
    const mood = this.mood;
    mood.layout = id;
    mood.items = {};
    this.selected = null;
    this.save();
    this.render();
  }


  // ---------------------------------------------------------------- drawing on the board (pen, arrows, eraser)
  /** mode: null (off), 'pen', 'arrow' or 'erase'. */
  setDraw(mode) {
    this.drawMode = mode;
    if (mode) this.select(null);
    this.el.classList.toggle('drawing', !!mode);
    this._drawLayer();
    this.onChange && this.onChange();
  }
  _smooth(pts) {
    if (pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i], [nx, ny] = pts[i + 1];
      d += ` Q${x.toFixed(1)},${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)},${((y + ny) / 2).toFixed(1)}`;
    }
    const [lx, ly] = pts[pts.length - 1];
    return d + ` L${lx.toFixed(1)},${ly.toFixed(1)}`;
  }
  _arrowHead(pts, w) {
    if (pts.length < 2) return null; // nothing to point along yet
    const n = pts.length, [ex, ey] = pts[n - 1];
    let k = n - 2;
    while (k > 0 && Math.hypot(ex - pts[k][0], ey - pts[k][1]) < 18) k--;
    const a = Math.atan2(ey - pts[k][1], ex - pts[k][0]), L = 14 + w * 2.2;
    const p = (da) => [ex - Math.cos(a + da) * L, ey - Math.sin(a + da) * L];
    const [ax, ay] = p(0.45), [bx, by] = p(-0.45);
    return `M${ax.toFixed(1)},${ay.toFixed(1)} L${ex.toFixed(1)},${ey.toFixed(1)} L${bx.toFixed(1)},${by.toFixed(1)}`;
  }
  _strokeSVG(st) {
    const NS = 'http://www.w3.org/2000/svg';
    const gEl = document.createElementNS(NS, 'g');
    gEl.dataset.id = st.id;
    for (const d of [this._smooth(st.pts), st.arrow ? this._arrowHead(st.pts, st.w) : null].filter(Boolean)) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', st.c);
      path.setAttribute('stroke-width', st.w);
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      gEl.append(path);
    }
    return gEl;
  }
  _renderStrokes() {
    let svg = this.surface.querySelector('.mood-ink');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'mood-ink');
      this.surface.append(svg);
    }
    svg.setAttribute('width', BOARD_W);
    svg.setAttribute('height', this.surface.offsetHeight || 2000);
    svg.innerHTML = '';
    for (const st of this.mood.strokes) svg.append(this._strokeSVG(st));
    this._drawLayer();
  }
  _boardPoint(e) {
    const r = this.surface.getBoundingClientRect();
    return [(e.clientX - r.left) / this.scale, (e.clientY - r.top) / this.scale];
  }
  _drawLayer() {
    let layer = this.surface.querySelector('.mood-drawlayer');
    if (!this.drawMode) { if (layer) layer.remove(); return; }
    if (layer) { this.surface.append(layer); return; }
    layer = document.createElement('div');
    layer.className = 'mood-drawlayer';
    this.surface.append(layer);
    const ptrs = new Map();
    let cur = null, live = null, scrollY = null, erased = false;
    const svg = () => this.surface.querySelector('.mood-ink');
    const eraseAt = ([x, y]) => {
      const m = this.mood;
      const hit = m.strokes.find((st) => st.pts.some(([px, py]) => Math.hypot(px - x, py - y) < 14 + st.w));
      if (!hit) return;
      if (!erased) { this._checkpoint(); erased = true; }
      m.strokes = m.strokes.filter((st) => st !== hit);
      this.save();
      this._renderStrokes();
    };
    layer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      layer.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, e.clientY);
      if (ptrs.size >= 2) {
        // two fingers: scroll the board instead of drawing
        if (live) { live.remove(); live = null; }
        cur = null;
        scrollY = [...ptrs.values()].reduce((a, b) => a + b, 0) / ptrs.size;
        return;
      }
      const pt = this._boardPoint(e);
      erased = false;
      if (this.drawMode === 'erase') { eraseAt(pt); return; }
      cur = { id: 'ink-' + Date.now().toString(36), pts: [pt], c: this.penColour(), w: this.penWidth || 4, arrow: this.drawMode === 'arrow' };
      live = this._strokeSVG(cur);
      svg().append(live);
    });
    layer.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, e.clientY);
      if (ptrs.size >= 2 && scrollY !== null) {
        const avg = [...ptrs.values()].reduce((a, b) => a + b, 0) / ptrs.size;
        this.scroller.scrollTop -= avg - scrollY;
        scrollY = avg;
        return;
      }
      const pt = this._boardPoint(e);
      if (this.drawMode === 'erase') { eraseAt(pt); return; }
      if (!cur) return;
      const last = cur.pts[cur.pts.length - 1];
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 2.5) return;
      cur.pts.push(pt);
      const fresh = this._strokeSVG(cur);
      if (live && live.parentNode) live.replaceWith(fresh); else svg().append(fresh);
      live = fresh;
    });
    const end = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size) return;
      scrollY = null;
      if (cur && cur.pts.length > 1) {
        this._checkpoint();
        cur.pts = cur.pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
        this.mood.strokes.push(cur);
        this.save();
      }
      if (live) live.remove();
      cur = null; live = null;
      this._renderStrokes();
    };
    layer.addEventListener('pointerup', end);
    layer.addEventListener('pointercancel', end);
  }

  // ---------------------------------------------------------------- the board as a post
  /** Draws the board onto a canvas: 'post' is 1080 × 1350 (4:5), 'story' is 1080 × 1920. */
  async renderPost(format = 'post') {
    const W = 1080, H = format === 'story' ? 1920 : 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const mood = this.mood;
    const bg = (BOARD_BGS.find((b) => b.id === mood.bg) || BOARD_BGS[0]).css;
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const cards = [...this.surface.querySelectorAll('.mood-card')];
    if (!cards.length) return c;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const el of cards) { l = Math.min(l, el.offsetLeft); t = Math.min(t, el.offsetTop); r = Math.max(r, el.offsetLeft + el.offsetWidth); b = Math.max(b, el.offsetTop + el.offsetHeight); }
    for (const st of mood.strokes) for (const [x, y] of st.pts) { l = Math.min(l, x - 20); t = Math.min(t, y - 20); r = Math.max(r, x + 20); b = Math.max(b, y + 20); }
    const pad = 50, k = Math.min((W - pad * 2) / (r - l), (H - pad * 2) / (b - t));
    const ox = (W - (r - l) * k) / 2 - l * k, oy = (H - (b - t) * k) / 2 - t * k;
    cards.sort((a, z) => (+a.style.zIndex || 0) - (+z.style.zIndex || 0));
    const wrap = (text, maxW) => {
      const out = [];
      for (const para of String(text).split('\n')) {
        let line = '';
        for (const w of para.split(/\s+/)) { const tryL = line ? line + ' ' + w : w; if (g.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL; }
        out.push(line);
      }
      return out;
    };
    for (const el of cards) {
      const pos = mood.items[el.dataset.id] || {};
      const x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight;
      g.save();
      g.translate(ox + (x + w / 2) * k, oy + (y + h / 2) * k);
      g.rotate(((pos.rot || 0) * Math.PI) / 180);
      g.scale(k, k);
      g.translate(-w / 2, -h / 2);
      const kind = el.dataset.kind;
      const cs = getComputedStyle(el);
      if (kind !== 'text' && !el.classList.contains('mood-sticker')) {
        g.save();
        g.shadowColor = 'rgba(60, 40, 40, 0.22)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
        g.fillStyle = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : '#fff';
        g.fillRect(0, 0, w, h);
        g.restore();
      }
      const padIn = parseFloat(cs.paddingLeft) || 0, padTop = parseFloat(cs.paddingTop) || 0;
      if (kind === 'nails' || kind === 'photo') {
        const media = el.querySelector('canvas, img');
        const box = el.querySelector('.mood-img') || media;
        const bw = box.offsetWidth, bh = box.offsetHeight;
        const mw = media.naturalWidth || media.width, mh = media.naturalHeight || media.height;
        const cover = Math.max(bw / mw, bh / mh);
        const sw = bw / cover, sh = bh / cover;
        g.drawImage(media, (mw - sw) / 2, (mh - sh) / 2, sw, sh, padIn, padTop, bw, bh);
        const credit = el.querySelector('.mood-credit');
        if (credit) {
          g.fillStyle = '#7d7370'; g.textAlign = 'center'; g.font = '600 15px system-ui, sans-serif';
          g.fillText(credit.textContent.replace(/ [✓?]$/, ''), w / 2, padTop + bh + 20);
        }
        if (kind === 'nails') {
          const cap = el.querySelector('.mood-cap');
          g.fillStyle = '#2b2626'; g.textAlign = 'center'; g.font = `500 26px "Cormorant Garamond", Georgia, serif`;
          g.fillText(cap.textContent, w / 2, padTop + bh + 30);
        }
      } else if (kind === 'swatch') {
        const chip = el.querySelector('.mood-chip');
        g.fillStyle = chip.style.background; g.fillRect(padIn, padTop, chip.offsetWidth, chip.offsetHeight);
        g.fillStyle = '#2b2626'; g.textAlign = 'center'; g.font = '600 15px system-ui, sans-serif';
        g.fillText(el.querySelector('.mood-chip-lbl').textContent, w / 2, padTop + chip.offsetHeight + 18);
      } else {
        const te = el.querySelector('[contenteditable]');
        const ts = getComputedStyle(te);
        const fs = parseFloat(ts.fontSize);
        g.font = `${ts.fontWeight} ${fs}px ${ts.fontFamily}`;
        g.fillStyle = ts.color;
        g.textAlign = kind === 'text' ? 'center' : 'left';
        g.textBaseline = 'top';
        const lines = wrap(te.textContent, w - padIn * 2);
        lines.forEach((ln, i) => g.fillText(ln, kind === 'text' ? w / 2 : padIn, padTop + i * fs * 1.3));
      }
      g.restore();
    }
    // the drawings go on top, like pen on a printed board
    g.save();
    g.setTransform(k, 0, 0, k, ox, oy);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const st of mood.strokes) {
      g.strokeStyle = st.c; g.lineWidth = st.w;
      for (const d of [this._smooth(st.pts), st.arrow ? this._arrowHead(st.pts, st.w) : null].filter(Boolean)) g.stroke(new Path2D(d));
    }
    g.restore();
    return c;
  }
}
