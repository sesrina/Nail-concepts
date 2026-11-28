// Rendering hands to images: the client design sheet export and gallery thumbnails.
import { handLayout, layoutBounds, FINGERS, SHAPES, LENGTHS, BASE_Y, skinHex } from './nails.js';
import { drawNail, drawLabel, drawFinger } from './render.js';
import { isLight } from './colour.js';

const FONT = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SERIF = '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", serif';
const INK = '#2b2626';
const SOFT = '#7d7370';
const LINE = '#e6dfdb';
const ACCENT = '#8f4357';

function drawHand(ctx, editor, hand, rect, labels = true, sizes = null, focus = null) {
  const layout = handLayout(hand);
  const presson = editor.skin === 'presson';
  const order = LENGTHS.map((l) => l.id);
  let len = editor.length;
  for (const n of editor.hands[hand]) if (n.length && order.indexOf(n.length) > order.indexOf(len)) len = n.length;
  const b = layoutBounds(layout, len, presson ? BASE_Y + 95 : BASE_Y + 190);
  const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
  const s = Math.min(rect.w / bw, rect.h / bh);
  const ox = rect.x + (rect.w - bw * s) / 2 - b.minX * s;
  const oy = rect.y + (rect.h - bh * s) / 2 - b.minY * s;
  const base = new DOMMatrix([s, 0, 0, s, ox, oy]);
  ctx.save();
  for (const e of layout) {
    const px = 1 / (s * Math.hypot(e.matrix.a, e.matrix.b));
    ctx.setTransform(base.multiply(e.matrix));
    const dim = focus && !focus.has((hand === 'R' ? 'R ' : 'L ') + FINGERS[e.finger].toLowerCase());
    drawFinger(ctx, px, e.finger, skinHex(editor.skin));
    drawNail(ctx, editor.hands[hand][e.finger], editor.shape, editor.length, { px, finger: e.finger, skin: skinHex(editor.skin) });
    if (dim) {
      ctx.save();
      ctx.fillStyle = 'rgba(251, 248, 246, 0.72)';
      ctx.fillRect(-20, 0, 280, 900);
      ctx.restore();
    }
    const sz = sizes && sizes[e.finger];
    if (labels) drawLabel(ctx, FINGERS[e.finger] + (sz ? ' · ' + sz : ''), 30 / Math.hypot(e.matrix.a, e.matrix.b), false, presson ? BASE_Y + 40 : BASE_Y + 150);
  }
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function handHasContent(editor, hand) {
  return editor.hands[hand].some((n) => n.hasContent());
}

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = word; }
      else line = t;
    }
    lines.push(line);
  }
  return lines;
}

function fmtDate(d) {
  if (!d) return '—';
  try { return new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }); }
  catch (_) { return d; }
}

/**
 * Client design sheet. meta: set details; colours: [{hex, name}] used in the design.
 * Returns a canvas.
 */
export function renderExport(editor, meta, colours = []) {
  const hands = ['R', 'L'].filter((h) => handHasContent(editor, h));
  if (!hands.length) hands.push(editor.hand);
  const W = 1600, M = 90;
  const handH = 560;
  const m = document.createElement('canvas').getContext('2d');
  m.font = `400 28px ${FONT}`;
  const notes = meta.notes ? wrap(m, meta.notes, W - M * 2) : [];
  const colCols = 3;
  const colRows = Math.ceil(colours.length / colCols);

  let H = 420 + hands.length * (handH + 70);
  if (colours.length) H += 90 + colRows * 70;
  if (notes.length) H += 90 + notes.length * 42;
  H += 110;

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fbf9f7';
  ctx.fillRect(0, 0, W, H);

  // header
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ACCENT;
  ctx.font = `600 22px ${FONT}`;
  spaced(ctx, 'NAIL DESIGN SHEET', M, 110, 4);
  ctx.fillStyle = INK;
  ctx.font = `500 76px ${SERIF}`;
  ctx.fillText(meta.name || 'Untitled set', M, 190);

  const label = (id) => (SHAPES.find((s) => s.id === id) || {}).label || '';
  const extra = [...new Set([...editor.hands.R, ...editor.hands.L].map((n) => n.shape).filter((x) => x && x !== editor.shape))];
  const shape = label(editor.shape) + (extra.length ? ' + ' + extra.map(label).join(', ') : '');
  const len = (LENGTHS.find((l) => l.id === editor.length) || {}).label || '';
  const finishes = new Set([...editor.hands.R, ...editor.hands.L].map((n) => n.finish));
  const finish = finishes.size > 1 ? 'Mixed' : finishes.has('matte') ? 'Matte' : 'Glossy';
  const fields = [['Client', meta.client || '—'], ['Appointment', fmtDate(meta.date)], ['Shape', shape], ['Length', len], ['Finish', finish]];
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  line(ctx, M, 240, W - M, 240);
  const colW = (W - M * 2) / fields.length;
  fields.forEach(([k, v], i) => {
    const x = M + i * colW;
    ctx.fillStyle = SOFT;
    ctx.font = `600 18px ${FONT}`;
    spaced(ctx, k.toUpperCase(), x, 282, 2);
    ctx.fillStyle = INK;
    ctx.font = `500 28px ${FONT}`;
    ctx.fillText(fit(ctx, v, colW - 20), x, 324);
  });
  line(ctx, M, 360, W - M, 360);

  // hands
  let y = 410;
  for (const h of hands) {
    ctx.fillStyle = SOFT;
    ctx.font = `600 18px ${FONT}`;
    spaced(ctx, h === 'R' ? 'RIGHT HAND' : 'LEFT HAND', M, y, 2);
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, M, y + 20, W - M * 2, handH, 20);
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.stroke();
    drawHand(ctx, editor, h, { x: M + 40, y: y + 50, w: W - M * 2 - 80, h: handH - 60 }, true, meta.sizes && meta.sizes[h]);
    y += handH + 70;
  }

  // colours used
  if (colours.length) {
    ctx.fillStyle = SOFT;
    ctx.font = `600 18px ${FONT}`;
    spaced(ctx, 'COLOURS', M, y, 2);
    y += 30;
    const cw = (W - M * 2) / colCols;
    colours.forEach((col, i) => {
      const x = M + (i % colCols) * cw;
      const yy = y + Math.floor(i / colCols) * 70;
      ctx.fillStyle = col.hex;
      ctx.beginPath();
      ctx.arc(x + 24, yy + 24, 24, 0, Math.PI * 2);
      ctx.fill();
      if (isLight(col.hex)) { ctx.strokeStyle = LINE; ctx.stroke(); }
      ctx.fillStyle = INK;
      ctx.font = `500 26px ${FONT}`;
      ctx.fillText(fit(ctx, col.name || col.hex.toUpperCase(), cw - 90), x + 64, yy + 22);
      ctx.fillStyle = SOFT;
      ctx.font = `400 20px ${FONT}`;
      ctx.fillText(col.name ? col.hex.toUpperCase() : 'Custom mix', x + 64, yy + 48);
    });
    y += colRows * 70 + 60;
  }

  // notes
  if (notes.length) {
    ctx.fillStyle = SOFT;
    ctx.font = `600 18px ${FONT}`;
    spaced(ctx, 'NOTES', M, y, 2);
    ctx.fillStyle = INK;
    ctx.font = `400 28px ${FONT}`;
    notes.forEach((l, i) => ctx.fillText(l, M, y + 48 + i * 42));
  }

  ctx.strokeStyle = LINE;
  line(ctx, M, H - 80, W - M, H - 80);
  ctx.fillStyle = SOFT;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText('Nail Concepts', M, H - 40);
  ctx.textAlign = 'right';
  ctx.fillText('Prepared ' + new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), W - M, H - 40);
  ctx.textAlign = 'left';
  return c;
}

/** Square post (1080 x 1080) or story (1080 x 1920) for social media. */
export function renderSocial(editor, meta, format = 'post') {
  const W = 1080, H = format === 'story' ? 1920 : 1080;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fbf7f4');
  bg.addColorStop(1, '#f1e6e8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const hands = ['R', 'L'].filter((h) => handHasContent(editor, h));
  if (!hands.length) hands.push(editor.hand);
  const area = format === 'story' ? { y: 300, h: 1400 } : { y: 120, h: 820 };
  const each = area.h / hands.length;
  hands.forEach((h, i) => drawHand(ctx, editor, h, { x: 60, y: area.y + i * each, w: W - 120, h: each - 20 }, false));
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `500 ${format === 'story' ? 76 : 56}px ${SERIF}`;
  ctx.fillText(meta.name || '', W / 2, format === 'story' ? 200 : 86);
  ctx.fillStyle = SOFT;
  ctx.font = `500 26px ${FONT}`;
  const shape = (SHAPES.find((s) => s.id === editor.shape) || {}).label || '';
  const lenL = (LENGTHS.find((l) => l.id === editor.length) || {}).label || '';
  ctx.fillText(`${lenL} ${shape}`.trim().toUpperCase().split('').join(' '), W / 2, H - (format === 'story' ? 160 : 50));
  return c;
}

/** Both hands side by side (left hand on the left), or just the designed one, for the board. */
export function renderHands(editor, focus = null) {
  const hands = ['L', 'R'].filter((h) => handHasContent(editor, h));
  if (!hands.length) hands.push(editor.hand);
  const c = document.createElement('canvas');
  c.width = hands.length === 2 ? 1400 : 760;
  c.height = 520;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fbf8f6';
  ctx.fillRect(0, 0, c.width, c.height);
  const each = c.width / hands.length;
  hands.forEach((h, i) => drawHand(ctx, editor, h, { x: i * each + 20, y: 14, w: each - 40, h: c.height - 28 }, false, null, focus));
  return c;
}

export function renderThumb(editor) {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 330;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f7f4f2';
  ctx.fillRect(0, 0, c.width, c.height);
  drawHand(ctx, editor, editor.hand, { x: 16, y: 20, w: 448, h: 290 }, false);
  return c;
}

function spaced(ctx, text, x, y, sp) {
  for (const ch of text) {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + sp;
  }
}
function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function fit(ctx, text, maxW) {
  let t = String(text);
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Mood board post (1080×1350): the ten nails fanned out from the centre like a press-on
 * display, the set's inspo photos as tiles around them, colour cards and the set name in script.
 * photos: ImageBitmaps (or images) from the set's reference board; colours: [{hex, name}].
 */
export function renderMood(editor, meta, photos = [], colours = []) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const bg = ctx.createRadialGradient(W / 2, H * 0.45, 100, W / 2, H * 0.45, 900);
  bg.addColorStop(0, '#9c9897');
  bg.addColorStop(1, '#6f6b6b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // inspo tiles, behind the nails
  const slots = [
    { x: 60, y: 70, w: 230, h: 230 }, { x: 760, y: 110, w: 250, h: 330 }, { x: 40, y: 560, w: 190, h: 260 },
    { x: 860, y: 640, w: 190, h: 220 }, { x: 330, y: 50, w: 170, h: 170 }, { x: 420, y: 1130, w: 230, h: 180 },
  ];
  photos.slice(0, slots.length).forEach((img, i) => {
    const s = slots[i];
    const k = Math.max(s.w / img.width, s.h / img.height);
    const sw = s.w / k, sh = s.h / k;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#fff';
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.restore();
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, s.x, s.y, s.w, s.h);
  });

  // the nails, fanned in a circle with the tips pointing outwards
  const order = [];
  for (const h of ['R', 'L']) for (let f = 0; f < 5; f++) order.push([h, f]);
  const cx = W / 2, cy = 640;
  const top = BASE_Y - ({ short: 255, medium: 330, long: 420, xlong: 510 })[editor.length];
  const s = 300 / (BASE_Y + 30 - top);
  const r0 = 95;
  order.forEach(([h, f], i) => {
    const nail = editor.hands[h][f];
    const ang = (i / order.length) * Math.PI * 2 + 0.25;
    const px = 1 / s;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.translate(0, -r0);
    ctx.scale(s, s);
    ctx.translate(-120, -(BASE_Y + 25));
    drawNail(ctx, nail, editor.shape, editor.length, { px, finger: f, skin: 'presson' });
    ctx.restore();
  });

  // colour cards (paint-chip style), bottom left, lightest to darkest
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
  const chips = colours.filter((x) => /^#[0-9a-f]{6}$/i.test(x.hex)).slice(0, 4).sort((a, b) => lum(b.hex) - lum(a.hex));
  chips.forEach((col, i) => {
    const x = 50 + i * 80, y = 990 + (chips.length - 1 - i) * 20, w = 150, h = 200;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.fillStyle = col.hex;
    ctx.fillRect(x + 8, y + 8, w - 16, h - 62);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(fit(ctx, (col.name || 'COLOUR').toUpperCase(), w - 20), x + 10, y + h - 32);
    ctx.font = `500 13px ${FONT}`;
    ctx.fillStyle = SOFT;
    ctx.fillText(col.hex.toUpperCase(), x + 10, y + h - 14);
  });

  // the set name in script on a card in the palette's lightest colour, written in its darkest
  const name = meta.name || '';
  if (name) {
    const x = 690, y = 1020, w = 340, h = 250;
    const light = chips[0] ? chips[0].hex : '#e9e4e2';
    const dark = chips.length > 1 ? chips[chips.length - 1].hex : INK;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = lum(light) > 150 ? light : '#efe9e6';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.fillStyle = lum(dark) < 150 ? dark : INK;
    ctx.textAlign = 'center';
    // shrink to fit, up to two lines
    const words = name.split(/\s+/);
    const lines = words.length > 1 && name.length > 10 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [name];
    let size = 72;
    const font = (z) => `${z}px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive`;
    ctx.font = font(size);
    while (size > 26 && Math.max(...lines.map((l) => ctx.measureText(l).width)) > w - 40) { size -= 2; ctx.font = font(size); }
    const lh = size * 1.05;
    lines.forEach((l, k) => ctx.fillText(l, x + w / 2, y + h / 2 + size * 0.3 + (k - (lines.length - 1) / 2) * lh));
  }
  return c;
}
