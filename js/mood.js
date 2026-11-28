// The brain-dump board: the set's nails, reference photos, notes and colour swatches on one
// free-form page. Drag anything around, pinch or use the corner handle to resize, and it is all
// saved with the set (meta.mood).
const BOARD_W = 1000; // board units; the board is scaled to fit the screen width

const NOTE_COLOURS = ['#fdf1b8', '#fbd7e1', '#d9ecf9', '#dff3e1', '#efe3fa'];

export class MoodBoard {
  /**
   * opts: { el, getMeta, save, photos: () => Promise<[{id, url}]>, renderNails: () => canvas, onOpenNails, colour: () => hex }
   */
  constructor(opts) {
    Object.assign(this, opts);
    this.surface = this.el.querySelector('.mood-surface');
    this.scroller = this.el.querySelector('.mood-scroll');
    this.scale = 1;
    this.pointers = new Map();
    new ResizeObserver(() => this.layout()).observe(this.scroller);
  }

  get mood() {
    const meta = this.getMeta();
    if (!meta.mood) meta.mood = { items: {}, notes: [], swatches: [] };
    return meta.mood;
  }

  layout() {
    const w = this.scroller.clientWidth || 360;
    this.scale = w / BOARD_W;
    this.surface.style.transform = `scale(${this.scale})`;
    this._fitHeight();
  }
  _fitHeight() {
    let maxY = 900;
    for (const el of this.surface.children) maxY = Math.max(maxY, el.offsetTop + el.offsetHeight + 80);
    this.surface.style.height = maxY + 'px';
    this.el.querySelector('.mood-spacer').style.height = maxY * this.scale + 'px';
  }

  /** Where new things go when they have no saved place: around the nails, filling free spots. */
  _autoPlace(id, kind, i) {
    if (kind === 'nails') return { x: 200, y: 24, w: 600, z: 1 };
    const col = i % 3, row = Math.floor(i / 3);
    if (kind === 'photo') return { x: 20 + col * 330, y: 400 + row * 330, w: 300, z: 2 + i, rot: ((i * 37) % 7 - 3) * 0.6 };
    if (kind === 'note') return { x: 8, y: 24 + i * 175, w: 180, z: 50 + i, rot: ((i * 53) % 5 - 2) * 0.8 };
    return { x: 812, y: 24 + i * 128, w: 104, z: 80 + i };
  }

  async render() {
    const mood = this.mood;
    const meta = this.getMeta();
    const photos = await this.photos();
    this.surface.innerHTML = '';
    const add = (id, kind, i, build) => {
      const pos = mood.items[id] || (mood.items[id] = this._autoPlace(id, kind, i));
      if (pos.hidden) return;
      const card = document.createElement('div');
      card.className = `mood-card mood-${kind}`;
      card.dataset.id = id;
      build(card);
      const handle = document.createElement('span');
      handle.className = 'mood-resize';
      handle.setAttribute('aria-label', 'Resize');
      card.append(handle);
      if (kind !== 'nails') {
        const x = document.createElement('button');
        x.className = 'mood-x';
        x.textContent = '×';
        x.setAttribute('aria-label', 'Remove from board');
        x.addEventListener('pointerdown', (e) => e.stopPropagation());
        x.addEventListener('click', () => this.remove(id, kind));
        card.append(x);
      }
      this._place(card, pos);
      this._bind(card, id, kind);
      this.surface.append(card);
    };
    add('nails', 'nails', 0, (card) => {
      const cv = this.renderNails();
      card.append(cv);
      const cap = document.createElement('div');
      cap.className = 'mood-cap';
      cap.textContent = meta.name || 'This set';
      card.append(cap);
    });
    photos.forEach((ph, i) => add(ph.id, 'photo', i, (card) => {
      const img = new Image();
      img.src = ph.url;
      img.alt = '';
      img.draggable = false;
      img.addEventListener('load', () => this._fitHeight());
      card.append(img);
    }));
    mood.notes.forEach((n, i) => add(n.id, 'note', i, (card) => {
      card.style.background = n.bg;
      const t = document.createElement('div');
      t.className = 'mood-note-text';
      t.contentEditable = 'true';
      t.textContent = n.text;
      t.dataset.placeholder = 'Ideas, client wishes, colours…';
      t.addEventListener('pointerdown', (e) => { if (document.activeElement === t) e.stopPropagation(); });
      t.addEventListener('input', () => { n.text = t.textContent.slice(0, 600); this.save(); });
      card.append(t);
    }));
    mood.swatches.forEach((s, i) => add(s.id, 'swatch', i, (card) => {
      const chip = document.createElement('div');
      chip.className = 'mood-chip';
      chip.style.background = s.hex;
      const lbl = document.createElement('div');
      lbl.className = 'mood-chip-lbl';
      lbl.textContent = s.hex.toUpperCase();
      card.append(chip, lbl);
    }));
    this.layout();
  }

  _place(card, pos) {
    card.style.left = pos.x + 'px';
    card.style.top = pos.y + 'px';
    card.style.width = pos.w + 'px';
    card.style.zIndex = pos.z || 1;
    card.style.transform = pos.rot ? `rotate(${pos.rot}deg)` : '';
  }

  _front(id) {
    const items = this.mood.items;
    const top = Math.max(0, ...Object.values(items).map((p) => p.z || 0));
    items[id].z = top + 1;
  }

  /** Drag to move; corner handle or two fingers to resize; a tap on the nails opens the hand view. */
  _bind(card, id, kind) {
    const touches = new Map();
    let start = null;
    card.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.mood-x')) return;
      if (e.target.isContentEditable && document.activeElement === e.target) return;
      e.preventDefault();
      card.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pos = this.mood.items[id];
      this._front(id);
      card.style.zIndex = pos.z;
      start = { pos: { ...pos }, pts: new Map([...touches].map(([k, v]) => [k, { ...v }])), resize: !!e.target.closest('.mood-resize'), moved: false, t: performance.now() };
    });
    card.addEventListener('pointermove', (e) => {
      if (!start || !touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pos = this.mood.items[id];
      const s = this.scale;
      if (touches.size >= 2) {
        // pinch with two fingers on a card to resize it
        const [a, b] = [...touches.values()];
        const [a0, b0] = [...start.pts.values()];
        if (!b0) { start.pts = new Map([...touches].map(([k, v]) => [k, { ...v }])); start.pos = { ...pos }; return; }
        const k = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(10, Math.hypot(a0.x - b0.x, a0.y - b0.y));
        pos.w = Math.max(70, Math.min(980, start.pos.w * k));
      } else {
        const p0 = [...start.pts.values()][0];
        const dx = (e.clientX - p0.x) / s, dy = (e.clientY - p0.y) / s;
        if (Math.hypot(dx, dy) > 4) start.moved = true;
        if (start.resize) pos.w = Math.max(70, Math.min(980, start.pos.w + dx));
        else { pos.x = Math.max(-pos.w * 0.6, Math.min(BOARD_W - 40, start.pos.x + dx)); pos.y = Math.max(0, start.pos.y + dy); }
      }
      this._place(card, pos);
    });
    const end = (e) => {
      if (!touches.has(e.pointerId)) return;
      touches.delete(e.pointerId);
      if (touches.size) return;
      const tapped = start && !start.moved && !start.resize && performance.now() - start.t < 400;
      start = null;
      this._fitHeight();
      this.save();
      if (tapped && kind === 'nails') this.onOpenNails();
      if (tapped && kind === 'note') card.querySelector('.mood-note-text').focus();
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
  }

  addNote() {
    const mood = this.mood;
    const id = 'note-' + Date.now().toString(36);
    mood.notes.push({ id, text: '', bg: NOTE_COLOURS[mood.notes.length % NOTE_COLOURS.length] });
    mood.items[id] = this._autoPlace(id, 'note', mood.notes.length - 1);
    this._front(id);
    this.save();
    this.render().then(() => { const el = this.surface.querySelector(`[data-id="${id}"] .mood-note-text`); if (el) el.focus(); });
  }
  addSwatch(hex) {
    const mood = this.mood;
    const id = 'sw-' + Date.now().toString(36);
    mood.swatches.push({ id, hex });
    mood.items[id] = this._autoPlace(id, 'swatch', mood.swatches.length - 1);
    this._front(id);
    this.save();
    this.render();
  }
  remove(id, kind) {
    const mood = this.mood;
    if (kind === 'note') mood.notes = mood.notes.filter((n) => n.id !== id);
    if (kind === 'swatch') mood.swatches = mood.swatches.filter((s) => s.id !== id);
    if (kind === 'photo') { mood.items[id].hidden = true; this.save(); this.render(); return; } // the photo stays in the set
    delete mood.items[id];
    this.save();
    this.render();
  }
  /** Puts everything back in a neat layout (and brings back photos taken off the board). */
  tidy() {
    const mood = this.mood;
    mood.items = {};
    this.save();
    this.render();
  }
}
