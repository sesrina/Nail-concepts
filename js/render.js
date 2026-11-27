// Drawing a nail (bare base, paint layer, photos, finish, outline) in nail-local units.
import { NW, NH, RES, CX, HALF, BASE_Y, STRESS_Y, BED_HALF, LUNULA, widthOf, nailPath, nailTop, fingerPath, foldPath, smileCurve } from './nails.js';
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
  ctx.fillText(text.toUpperCase(), CX, BASE_Y + 44);
  ctx.restore();
}

/** Finger sidewall lines, practice-sheet style. px = one screen pixel in local units. */
export function drawFinger(ctx, px = 1, finger = 2) {
  const wf = widthOf(finger);
  const g = ctx.createLinearGradient(0, STRESS_Y, 0, BASE_Y + 120);
  g.addColorStop(0, 'rgba(98, 88, 85, 0.9)');
  g.addColorStop(0.7, 'rgba(98, 88, 85, 0.75)');
  g.addColorStop(1, 'rgba(98, 88, 85, 0)');
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // skin between the folds and the plate: eponychium and sidewalls
  ctx.fillStyle = 'rgba(244, 222, 214, 0.55)';
  ctx.fill(foldPath(wf));
  ctx.strokeStyle = 'rgba(98, 88, 85, 0.32)';
  ctx.lineWidth = Math.max(0.9 * px, 0.6);
  ctx.stroke(foldPath(wf));
  ctx.strokeStyle = g;
  ctx.lineWidth = Math.max(1.1 * px, 0.8);
  ctx.stroke(fingerPath(wf));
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
  const finger = opts.finger == null ? 2 : opts.finger;
  const wf = widthOf(finger);
  const path = nailPath(shape, length, wf);
  const top = nailTop(length);
  const px = opts.px || 1;

  // ---- natural nail, drawn from cuticle to free edge (shows wherever there's no paint)
  // free edge: off-white, slightly translucent-looking
  ctx.fillStyle = '#fdfbfa';
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  const bedTop = STRESS_Y - 44;
  // nail bed: pink, a touch deeper towards the cuticle
  const bed = ctx.createLinearGradient(0, bedTop, 0, BASE_Y);
  bed.addColorStop(0, '#f7e1dc');
  bed.addColorStop(1, '#f2d3cd');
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
  ctx.strokeStyle = 'rgba(226, 160, 150, 0.42)';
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
  ep.addColorStop(0, 'rgba(190, 130, 125, 0)');
  ep.addColorStop(1, 'rgba(190, 130, 125, 0.28)');
  ctx.fillStyle = ep;
  ctx.fillRect(0, BASE_Y - 22, NW, 30);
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
  ctx.restore();

  for (const it of nail.items) if (!it.clip) drawItem(ctx, it);

  if (opts.outline !== false) {
    ctx.lineWidth = Math.max(1.2 * px, 0.8);
    ctx.strokeStyle = 'rgba(98, 88, 85, 0.9)';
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
