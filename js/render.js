// Drawing a nail (bare base, paint layer, photos, finish, outline) in nail-local units.
import { NW, NH, RES, CX, HALF, BASE_Y, STRESS_Y, BED_HALF, LUNULA, widthOf, nailPath, nailTop, fingerPath, foldPath, smileCurve } from './nails.js';
import { drawFinish } from './effects.js';
import { drawArtContent, setArtNail, isPattern } from './art.js';
import { mix, lighten, darken, hexToRgb } from './colour.js';

/** Pseudo skin value meaning "show press-on tips with no hand". */
export const PRESSON = 'presson';

let scratch = null;
function scratchCanvas() {
  if (!scratch) {
    scratch = document.createElement('canvas');
    scratch.width = NW * RES;
    scratch.height = NH * RES;
  }
  return scratch;
}

export function drawLabel(ctx, text, size, active, y = BASE_Y + 150) {
  ctx.save();
  ctx.font = `${active ? 600 : 500} ${size}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = active ? '#8f4357' : '#8a807c';
  ctx.fillText(text.toUpperCase(), CX, y);
  ctx.restore();
}

/** Colours for the natural nail and skin, derived from the preview skin tone (null = line-art template). */
const paletteCache = new Map();
function tones(skin) {
  const key = skin || 'none';
  if (paletteCache.has(key)) return paletteCache.get(key);
  let t;
  if (!skin) {
    t = { free: '#fdfbfa', bed0: '#f7e1dc', bed1: '#f2d3cd', band: 'rgba(226, 160, 150, 0.42)', fold: 'rgba(244, 222, 214, 0.55)', epi: 'rgba(190, 130, 125, 0.28)', line: 'rgba(98, 88, 85, 0.9)', foldLine: 'rgba(98, 88, 85, 0.32)' };
  } else {
    const bed = lighten(mix(skin, '#ee9e98', 0.5), 0.38);
    const rgb = hexToRgb(darken(skin, 0.45));
    t = {
      free: mix('#fffdf8', skin, 0.07),
      bed0: lighten(bed, 0.12),
      bed1: darken(bed, 0.04),
      band: hexA(mix(bed, '#c97a72', 0.55), 0.5),
      fold: mix(darken(skin, 0.06), '#e7a39c', 0.12),
      epi: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.32)`,
      line: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.55)`,
      foldLine: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.35)`,
      skin,
    };
  }
  paletteCache.set(key, t);
  return t;
}
function hexA(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// A softly shaded fingertip in the chosen skin tone, cached as a sprite per finger width and tone.
const SPR_K = 2, SPR_Y0 = STRESS_Y - 60, SPR_Y1 = BASE_Y + 140;
const spriteCache = new Map();
function fingerSprite(wf, skin) {
  const key = wf + skin;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = document.createElement('canvas');
  c.width = NW * SPR_K;
  c.height = (SPR_Y1 - SPR_Y0) * SPR_K;
  const g = c.getContext('2d');
  g.setTransform(SPR_K, 0, 0, SPR_K, 0, -SPR_Y0 * SPR_K);
  // like a line-art hand: the finger edge leaves the nail at its widest point, just outside
  // the plate, and runs almost straight down, only slightly wider than the nail
  const wi = HALF * wf - 3, w0 = HALF * wf + 5, fx = HALF * wf * 1.16 + 4;
  const p = new Path2D();
  p.moveTo(CX - fx, SPR_Y1);
  p.lineTo(CX - fx, BASE_Y);
  p.bezierCurveTo(CX - fx, BASE_Y - 70, CX - w0, STRESS_Y + 110, CX - w0, STRESS_Y + 46);
  p.quadraticCurveTo(CX - w0, STRESS_Y + 16, CX - wi, STRESS_Y + 8);
  p.lineTo(CX + wi, STRESS_Y + 8);
  p.quadraticCurveTo(CX + w0, STRESS_Y + 16, CX + w0, STRESS_Y + 46);
  p.bezierCurveTo(CX + w0, STRESS_Y + 110, CX + fx, BASE_Y - 70, CX + fx, BASE_Y);
  p.lineTo(CX + fx, SPR_Y1);
  p.closePath();
  g.fillStyle = skin;
  g.fill(p);
  g.save();
  g.clip(p);
  // roundness: darker towards the sides, a soft highlight down the middle
  const sh = g.createLinearGradient(CX - fx, 0, CX + fx, 0);
  sh.addColorStop(0, 'rgba(60, 30, 20, 0.22)');
  sh.addColorStop(0.22, 'rgba(60, 30, 20, 0.02)');
  sh.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  sh.addColorStop(0.78, 'rgba(60, 30, 20, 0.02)');
  sh.addColorStop(1, 'rgba(60, 30, 20, 0.22)');
  g.fillStyle = sh;
  g.fillRect(0, SPR_Y0, NW, SPR_Y1 - SPR_Y0);
  // warmer, pinker fingertip
  const tip = g.createRadialGradient(CX, STRESS_Y - 10, 10, CX, STRESS_Y - 10, fx * 1.1);
  tip.addColorStop(0, 'rgba(230, 120, 110, 0.12)');
  tip.addColorStop(1, 'rgba(230, 120, 110, 0)');
  g.fillStyle = tip;
  g.fillRect(0, SPR_Y0, NW, SPR_Y1 - SPR_Y0);
  // knuckle crease (distal joint)
  g.strokeStyle = hexA(darken(skin, 0.28), 0.45);
  g.lineCap = 'round';
  for (const [dy, k] of [[BASE_Y + 98, 0.5], [BASE_Y + 107, 0.38]]) {
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(CX - fx * k, dy);
    g.quadraticCurveTo(CX, dy + 6, CX + fx * k, dy);
    g.stroke();
  }
  g.restore();
  // fade out towards the hand
  g.globalCompositeOperation = 'destination-out';
  const fade = g.createLinearGradient(0, BASE_Y + 75, 0, SPR_Y1);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade;
  g.fillRect(0, BASE_Y + 75, NW, SPR_Y1 - BASE_Y - 75);
  spriteCache.set(key, c);
  return c;
}

/**
 * The finger around a nail: a shaded fingertip in the skin tone (or line-art sidewalls for the
 * template), plus the skin folds framing the plate. px = one screen pixel in local units.
 */
export function drawFinger(ctx, px = 1, finger = 2, skin = null) {
  if (skin === PRESSON) return; // press-on tips float free, no hand
  const wf = widthOf(finger);
  const t = tones(skin);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (skin) ctx.drawImage(fingerSprite(wf, skin), 0, SPR_Y0, NW, SPR_Y1 - SPR_Y0);
  // skin between the folds and the plate: eponychium and sidewalls
  ctx.fillStyle = t.fold;
  ctx.fill(foldPath(wf));
  ctx.strokeStyle = t.foldLine;
  ctx.lineWidth = Math.max(0.9 * px, 0.6);
  ctx.stroke(foldPath(wf));
  if (!skin) {
    const g = ctx.createLinearGradient(0, STRESS_Y, 0, BASE_Y + 120);
    g.addColorStop(0, 'rgba(98, 88, 85, 0.9)');
    g.addColorStop(0.7, 'rgba(98, 88, 85, 0.75)');
    g.addColorStop(1, 'rgba(98, 88, 85, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(1.1 * px, 0.8);
    ctx.stroke(fingerPath(wf));
  }
  ctx.restore();
}

/** Pieces that can be stretched and curved: designs, gems and 3D gel (not text, photos or whole-nail pieces). */
export const canFlex = (it) => it.type === 'art' && it.art !== 'text' && !/^b_(french|halfmoon|outline)$/.test(it.art) && !isPattern(it.art);
export function itemCorner(it) {
  // top-right corner of an item, in nail-local units
  const hw = (it.w * it.scale) / 2;
  const hh = (it.h * it.scale * (it.stretch || 1)) / 2;
  const c = Math.cos(it.rot), s = Math.sin(it.rot);
  return { x: it.x + hw * c + hh * s, y: it.y + hw * s - hh * c };
}

export function drawItem(ctx, it) {
  const art = it.type === 'art';
  if (!art && !it.img) return;
  ctx.save();
  ctx.globalAlpha = it.opacity;
  ctx.translate(it.x, it.y);
  ctx.rotate(it.rot);
  ctx.scale(it.scale * (it.flip ? -1 : 1), it.scale);
  if (art && ((it.stretch && it.stretch !== 1) || it.bend || it.taper)) drawFlexed(ctx, it);
  else if (art) drawArtContent(ctx, it);
  else ctx.drawImage(it.img, -it.w / 2, -it.h / 2, it.w, it.h);
  ctx.restore();
}

/** Where the stretch/curve handle sits: the middle of the piece's bottom edge, in nail units. */
export function itemBendHandle(it) {
  const hh = (it.h * it.scale * (it.stretch || 1)) / 2;
  const bx = (it.bend || 0) * it.w * it.scale * 0.5; // the bottom end leans with the curve
  const c = Math.cos(it.rot), s = Math.sin(it.rot);
  return { x: it.x + bx * c - hh * s, y: it.y + bx * s + hh * c };
}

// A stretched or curved piece is drawn once onto its own canvas, then laid down in thin strips, each
// shifted sideways along the curve: a droplet becomes a long, bent drop; a line of gel becomes an arc.
const flexCache = new Map();
function drawFlexed(ctx, it) {
  const st = it.stretch || 1, bend = it.bend || 0, taper = it.taper || 0;
  const K = 3; // pixels per item unit
  const mw = it.w * 1.4, mh = it.h * 1.4; // room for shadows and highlights
  const key = [it.art, it.colour, it.rot.toFixed(2), it.w, it.h, it.text || ''].join('|');
  let src = flexCache.get(key);
  if (!src) {
    src = document.createElement('canvas');
    src.width = Math.ceil(mw * K); src.height = Math.ceil(mh * K);
    const g = src.getContext('2d');
    g.setTransform(K, 0, 0, K, (mw * K) / 2, (mh * K) / 2);
    drawArtContent(g, it);
    if (flexCache.size > 40) flexCache.delete(flexCache.keys().next().value);
    flexCache.set(key, src);
  }
  // warp into a second canvas one pixel row at a time (no seams), then lay it down in one go
  const okey = key + '|' + st.toFixed(3) + '|' + bend.toFixed(3) + '|' + taper.toFixed(3);
  let out = flexCache.get(okey);
  const pad = Math.abs(bend) * it.w * 0.5 * K;
  if (!out) {
    out = document.createElement('canvas');
    out.width = Math.ceil(src.width + pad * 2);
    out.height = Math.max(1, Math.round(src.height * st));
    const o = out.getContext('2d');
    for (let y = 0; y < out.height; y++) {
      const yn = ((y + 0.5) / out.height) * 2 - 1; // -1 top … 1 bottom
      const dx = pad + bend * it.w * 0.5 * K * yn * yn; // the middle stays put; the ends lean along the curve
      // taper: positive keeps the bulk at the top and thins the bottom; negative the other way round
      const ws = Math.max(0.12, 1 - taper * yn * 0.88);
      o.drawImage(src, 0, Math.min(src.height - 1, Math.floor(y / st)), src.width, 1, Math.round(dx + (src.width * (1 - ws)) / 2), y, Math.max(1, Math.round(src.width * ws)), 1);
    }
    if (flexCache.size > 40) flexCache.delete(flexCache.keys().next().value);
    flexCache.set(okey, out);
  }
  ctx.drawImage(out, -mw / 2 - pad / K, -(mh * st) / 2, out.width / K, out.height / K);
}

/**
 * Draws one nail. ctx must already be transformed into nail-local units.
 * opts: { live: {canvas, alpha, erase}, selected, selectedItem, px (one screen px in local units), outline }
 */
export function drawNail(ctx, nail, shape, length, opts = {}) {
  shape = nail.shape || shape; // a feature nail can override the set's shape
  length = nail.length || length;
  const presson = opts.skin === PRESSON;
  const t = tones(presson ? null : opts.skin || null);
  const finger = opts.finger == null ? 2 : opts.finger;
  const wf = widthOf(finger);
  const path = nailPath(shape, length, wf);
  const top = nailTop(length);
  setArtNail({ wf, shape, length });
  const px = opts.px || 1;

  if (presson) {
    // a blank press-on tip: milky-clear, resting on the table with a soft shadow
    ctx.save();
    ctx.shadowColor = 'rgba(60, 40, 40, 0.22)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    const tip = ctx.createLinearGradient(0, top, 0, BASE_Y);
    tip.addColorStop(0, '#fdfcfb');
    tip.addColorStop(1, '#f6f1ef');
    ctx.fillStyle = tip;
    ctx.fill(path);
    ctx.restore();
    ctx.save();
    ctx.clip(path);
  } else {
    // ---- natural nail, drawn from cuticle to free edge (shows wherever there's no paint)
    // free edge: off-white, slightly translucent-looking
    ctx.fillStyle = t.free;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    const bedTop = STRESS_Y - 44;
    // nail bed: pink, a touch deeper towards the cuticle
    const bed = ctx.createLinearGradient(0, bedTop, 0, BASE_Y);
    bed.addColorStop(0, t.bed0);
    bed.addColorStop(1, t.bed1);
    ctx.fillStyle = bed;
    ctx.beginPath();
    smileCurve(ctx, wf);
    ctx.lineTo(NW + 20, NH + 20);
    ctx.lineTo(-20, NH + 20);
    ctx.closePath();
    ctx.fill();
    // onychodermal band: a thin, slightly deeper band just inside the smile line
    ctx.beginPath();
    smileCurve(ctx, wf);
    ctx.lineWidth = 7;
    ctx.strokeStyle = t.band;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.translate(0, -4.5);
    ctx.stroke();
    ctx.translate(0, 4.5);
    // lunula: the visible part of the matrix, a pale half moon at the cuticle
    const lun = LUNULA[finger] * (BASE_Y - STRESS_Y);
    if (lun > 3) {
      const g = ctx.createLinearGradient(0, BASE_Y - lun - 14, 0, BASE_Y - lun + 6);
      g.addColorStop(0, 'rgba(255, 252, 250, 0)');
      g.addColorStop(1, 'rgba(255, 252, 250, 0.62)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(CX, BASE_Y + 4, BED_HALF * wf * 0.95, lun + 10, 0, Math.PI, 0);
      ctx.fill();
    }
    // eponychium shadow where the cuticle meets the plate
    const ep = ctx.createLinearGradient(0, BASE_Y - 22, 0, BASE_Y + 4);
    ep.addColorStop(0, 'rgba(0, 0, 0, 0)');
    ep.addColorStop(1, t.epi);
    ctx.fillStyle = ep;
    ctx.fillRect(0, BASE_Y - 22, NW, 30);
  }
  const live = opts.live;
  // paint layers and pieces in one stack, so a piece can sit under paint (see NailState.stack)
  const zOf = (it) => Math.min(it.z ?? Infinity, nail.layers.length);
  const piecesAt = (i) => { for (const it of nail.items) if (it.clip && !it.hidden && zOf(it) === i) drawItem(ctx, it); };
  for (let li = 0; li < nail.layers.length; li++) {
    piecesAt(li);
    const layer = nail.layers[li];
    if (!layer.visible) continue;
    const isActive = layer === nail.layer;
    ctx.globalAlpha = layer.opacity;
    if (isActive && live && live.erase) {
      const sc = scratchCanvas();
      const g = sc.getContext('2d');
      g.globalCompositeOperation = 'copy';
      g.drawImage(layer.canvas, 0, 0);
      g.globalCompositeOperation = 'destination-out';
      g.drawImage(live.canvas, 0, 0);
      g.globalCompositeOperation = 'source-over';
      ctx.drawImage(sc, 0, 0, NW, NH);
    } else {
      ctx.drawImage(layer.canvas, 0, 0, NW, NH);
      if (isActive && live) {
        ctx.globalAlpha = layer.opacity * (live.alpha ?? 1);
        ctx.drawImage(live.canvas, 0, 0, NW, NH);
      }
    }
    ctx.globalAlpha = 1;
  }
  piecesAt(nail.layers.length);
  // C-curve: the plate curves down into the sidewalls, so its edges read slightly darker
  const cw = HALF * wf;
  const cc = ctx.createLinearGradient(CX - cw, 0, CX + cw, 0);
  cc.addColorStop(0, 'rgba(90, 50, 50, 0.13)');
  cc.addColorStop(0.16, 'rgba(90, 50, 50, 0)');
  cc.addColorStop(0.84, 'rgba(90, 50, 50, 0)');
  cc.addColorStop(1, 'rgba(90, 50, 50, 0.13)');
  ctx.fillStyle = cc;
  ctx.fillRect(0, 0, NW, NH);
  if (nail.hasContent()) drawFinish(ctx, nail.finish, top);
  else if (opts.skin) {
    // bare natural nails and blank press-on tips still catch the light
    // a bare natural nail still has a soft sheen
    ctx.globalAlpha = 0.45;
    drawFinish(ctx, 'glossy', top);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  for (const it of nail.items) if (!it.clip && !it.hidden) drawItem(ctx, it);

  if (opts.outline !== false) {
    if (presson) {
      ctx.save();
      ctx.clip(path);
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.stroke(path);
      ctx.restore();
    }
    ctx.lineWidth = Math.max(1.2 * px, 0.8);
    ctx.strokeStyle = presson ? 'rgba(120, 104, 100, 0.55)' : t.line;
    ctx.stroke(path);
  }

  if (opts.snapLine) {
    // the centre line a piece has just snapped to
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = '#e8467a';
    ctx.lineWidth = 2 * px;
    ctx.beginPath();
    ctx.moveTo(CX, top - 20);
    ctx.lineTo(CX, BASE_Y + 20);
    ctx.stroke();
    ctx.restore();
  }
  if (opts.guides) {
    // placement guides: centre line and thirds of the nail
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = 'rgba(143, 67, 87, 0.55)';
    ctx.lineWidth = 1.2 * px;
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.beginPath();
    ctx.moveTo(CX, top);
    ctx.lineTo(CX, BASE_Y);
    for (const f of [1 / 3, 2 / 3]) {
      const y = top + (BASE_Y - top) * f;
      ctx.moveTo(0, y);
      ctx.lineTo(NW, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (opts.selected) {
    ctx.save();
    ctx.strokeStyle = '#8f4357';
    ctx.translate(CX, (top + BASE_Y) / 2);
    ctx.scale(1.07, 1.035);
    ctx.translate(-CX, -(top + BASE_Y) / 2);
    ctx.lineWidth = 2 * px / 1.05;
    ctx.stroke(path);
    ctx.restore();
  }

  const sel = opts.selectedItem;
  if (sel) {
    ctx.save();
    ctx.translate(sel.x, sel.y);
    ctx.rotate(sel.rot);
    const hw = (sel.w * sel.scale) / 2, hh = (sel.h * sel.scale * (sel.stretch || 1)) / 2;
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.strokeStyle = '#8f4357';
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.restore();
    // handles only on pieces big enough to grab them without missing the piece (small ones: use two fingers)
    const c0 = itemCorner(sel);
    const handles = Math.hypot(c0.x - sel.x, c0.y - sel.y) / px > 56;
    if (handles && canFlex(sel)) {
      // the stretch/curve handle: drag down to stretch, sideways to curve
      const hb = itemBendHandle(sel);
      ctx.beginPath();
      ctx.arc(hb.x, hb.y, 11 * px, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5 * px;
      ctx.strokeStyle = '#8f4357';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hb.x - 5 * px, hb.y); ctx.lineTo(hb.x + 5 * px, hb.y);
      ctx.moveTo(hb.x, hb.y - 5 * px); ctx.lineTo(hb.x, hb.y + 5 * px);
      ctx.stroke();
    }
    const c = c0;
    if (handles) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 13 * px, 0, Math.PI * 2);
    ctx.fillStyle = '#8f4357';
    ctx.fill();
    ctx.lineWidth = 2.5 * px;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    // little rotate arrow glyph
    ctx.beginPath();
    ctx.arc(c.x, c.y, 6 * px, -Math.PI * 0.9, Math.PI * 0.4);
    ctx.lineWidth = 2 * px;
    ctx.stroke();
    }
  }
}
