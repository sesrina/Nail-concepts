// Drawing a nail (bare base, paint layer, photos, finish, outline) in nail-local units.
import { NW, NH, RES, CX, HALF, BASE_Y, nailPath, nailTop, fingerPath } from './nails.js';
import { drawFinish } from './effects.js';

let scratch = null;
function scratchCanvas() {
  if (!scratch) {
    scratch = document.createElement('canvas');
    scratch.width = NW * RES;
    scratch.height = NH * RES;
  }
  return scratch;
}

export function drawLabel(ctx, text, size, active) {
  ctx.save();
  ctx.font = `${active ? 600 : 500} ${size}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = active ? '#8f4357' : '#8a807c';
  ctx.fillText(text.toUpperCase(), CX, BASE_Y + 26);
  ctx.restore();
}

export function drawFinger(ctx) {
  const p = fingerPath();
  const g = ctx.createLinearGradient(CX - HALF - 44, 0, CX + HALF + 44, 0);
  g.addColorStop(0, '#efc9b9');
  g.addColorStop(0.5, '#f8dfd3');
  g.addColorStop(1, '#ecc3b2');
  ctx.save();
  ctx.shadowColor = 'rgba(160, 100, 100, 0.18)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = g;
  ctx.fill(p);
  ctx.restore();
}

export function itemCorner(it) {
  // top-right corner of an item, in nail-local units
  const hw = (it.w * it.scale) / 2;
  const hh = (it.h * it.scale) / 2;
  const c = Math.cos(it.rot), s = Math.sin(it.rot);
  return { x: it.x + hw * c + hh * s, y: it.y + hw * s - hh * c };
}

export function drawItem(ctx, it) {
  if (!it.img) return;
  ctx.save();
  ctx.globalAlpha = it.opacity;
  ctx.translate(it.x, it.y);
  ctx.rotate(it.rot);
  ctx.scale(it.scale * (it.flip ? -1 : 1), it.scale);
  ctx.drawImage(it.img, -it.w / 2, -it.h / 2, it.w, it.h);
  ctx.restore();
}

/**
 * Draws one nail. ctx must already be transformed into nail-local units.
 * opts: { live: {canvas, alpha, erase}, selected, selectedItem, px (one screen px in local units), outline }
 */
export function drawNail(ctx, nail, shape, length, opts = {}) {
  const path = nailPath(shape, length);
  const top = nailTop(length);
  const px = opts.px || 1;

  // bare nail
  const bare = ctx.createLinearGradient(0, top, 0, BASE_Y);
  bare.addColorStop(0, '#f8f3f1');
  bare.addColorStop(1, '#efe5e2');
  ctx.save();
  ctx.shadowColor = 'rgba(40, 25, 25, 0.12)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = bare;
  ctx.fill(path);
  ctx.restore();

  ctx.save();
  ctx.clip(path);
  const live = opts.live;
  if (live && live.erase) {
    const s = scratchCanvas();
    const g = s.getContext('2d');
    g.globalCompositeOperation = 'copy';
    g.drawImage(nail.canvas, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(live.canvas, 0, 0);
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(s, 0, 0, NW, NH);
  } else {
    ctx.drawImage(nail.canvas, 0, 0, NW, NH);
    if (live) {
      ctx.globalAlpha = live.alpha ?? 1;
      ctx.drawImage(live.canvas, 0, 0, NW, NH);
      ctx.globalAlpha = 1;
    }
  }
  for (const it of nail.items) if (it.clip) drawItem(ctx, it);
  drawFinish(ctx, nail.finish, top);
  ctx.restore();

  for (const it of nail.items) if (!it.clip) drawItem(ctx, it);

  if (opts.outline !== false) {
    ctx.lineWidth = Math.max(1.2 * px, 0.8);
    ctx.strokeStyle = 'rgba(120, 104, 100, 0.55)';
    ctx.stroke(path);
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
    const hw = (sel.w * sel.scale) / 2, hh = (sel.h * sel.scale) / 2;
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.strokeStyle = '#8f4357';
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.restore();
    const c = itemCorner(sel);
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
