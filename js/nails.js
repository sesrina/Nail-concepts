// Nail geometry: outlines for each shape/length, decorative regions, and hand layout.
// Every nail lives in its own local coordinate space of NW x NH units, cuticle at the bottom.

export const NW = 240;
export const NH = 560;
export const RES = 2; // raster pixels per local unit
export const CX = 120;
export const HALF = 72; // half nail width at the free edge (slim, press-on proportions)
export const BASE_Y = 545; // bottom of the cuticle curve

// Shape notes paraphrase common technician training: straight sidewalls make a stronger nail,
// and feature shapes are usually kept to an accent nail rather than everyday sets.
export const SHAPES = [
  { id: 'almond', label: 'Almond', note: 'Slim, elegant taper that lengthens the fingers. Softer than stiletto and easier to wear.' },
  { id: 'coffin', label: 'Coffin', note: 'Also called ballerina. Tapered sides with a flat tip: modern, and gives a big canvas for art. Best on medium and longer lengths.' },
  { id: 'square', label: 'Square', note: 'Straight sides and a flat tip make it the strongest shape. Suits longer nails; on short nails it can make hands look blunt.' },
  { id: 'squoval', label: 'Squoval', note: 'A square with softened corners. Strong, popular and flattering on both short and long nails.' },
  { id: 'round', label: 'Round', note: 'Sides stay straight briefly before a rounded tip. Very strong and ideal for short nails, as it elongates the fingers.' },
  { id: 'oval', label: 'Oval', note: 'Egg-shaped and delicate, which refines thick or wide nails. Less straight sidewall means a weaker nail.' },
  { id: 'stiletto', label: 'Stiletto', note: 'A dramatic point. Keep the point centred and the sides even. Sides can be straight or slightly rounded for a softer look.' },
  { id: 'flare', label: 'Flare', feature: true, note: 'Widens from the stress point to the tip, also called duck. A feature shape, best kept to an accent nail.' },
  { id: 'edge', label: 'Edge', feature: true, note: 'Straight sides with an angled, peaked tip. A feature shape for statement nails.' },
  { id: 'lipstick', label: 'Lipstick', feature: true, note: 'A slanted tip, like a new lipstick. A feature shape: striking, but not practical for everyday wear.' },
  { id: 'mountain', label: 'Mountain peak', feature: true, note: 'Rounded shoulders rising to a sharp peak. A feature shape for an accent nail.' },
];

export const LENGTHS = [
  { id: 'short', label: 'Short', units: 255 },
  { id: 'medium', label: 'Medium', units: 330 },
  { id: 'long', label: 'Long', units: 420 },
  { id: 'xlong', label: 'Extra long', units: 510 },
];

export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

/** Skin tones for the preview hand. 'none' shows the line-art practice template. */
export const SKIN_TONES = [
  { id: 'presson', label: 'Press-on', hex: null },
  { id: 'none', label: 'Template', hex: null },
  { id: 'porcelain', label: 'Porcelain', hex: '#f6dccd' },
  { id: 'light', label: 'Light', hex: '#eec3a8' },
  { id: 'medium', label: 'Medium', hex: '#d49a76' },
  { id: 'tan', label: 'Tan', hex: '#b87b55' },
  { id: 'brown', label: 'Brown', hex: '#8d5a3b' },
  { id: 'deep', label: 'Deep', hex: '#5e3a27' },
];
export const skinHex = (id) => (id === 'presson' ? 'presson' : (SKIN_TONES.find((t) => t.id === id) || {}).hex || null);

// Natural nail proportions per finger (thumb to pinky), from caliper studies of adult nails:
// the thumb is wider than it is long, the index is about square, the little finger is narrower.
/** Width multiplier for each finger's nail relative to its length. */
export const WIDTH = [1.1, 1.02, 1, 0.98, 0.95];
/** Visible lunula height as a share of the nail bed: largest on the thumb, often hidden on the pinky. */
export const LUNULA = [0.27, 0.18, 0.14, 0.1, 0.05];
export const widthOf = (finger) => (finger == null ? 1 : WIDTH[finger] || 1);

const pathCache = new Map();

export function lengthUnits(length) {
  return (LENGTHS.find((l) => l.id === length) || LENGTHS[1]).units;
}

/** Top (free edge) y of the nail in local units. */
export function nailTop(length) {
  return BASE_Y - lengthUnits(length);
}

/** Where the nail leaves the fingertip (the "stress point"), in local units. */
export const STRESS_Y = BASE_Y - 180;
/** Half-width of the nail bed at the cuticle. */
export const BED_HALF = 66;

/**
 * Outline of a nail as a Path2D in local units, drawn like a practice-sheet template:
 * a rounded cuticle, sides that widen gently up to the stress point, then the free-edge shape.
 */
export function nailPath(shape, length, wf = 1) {
  const key = shape + '|' + length + '|' + wf;
  if (pathCache.has(key)) return pathCache.get(key);
  const L = lengthUnits(length);
  const y0 = BASE_Y;
  const top = y0 - L;
  const w = HALF * wf;
  const wb = BED_HALF * wf;
  const cx = CX;
  const sideBottom = y0 - 60;
  const ys = STRESS_Y;

  // where the free-edge shaping starts on each side
  let s;
  switch (shape) {
    case 'square': s = 10; break;
    case 'squoval': s = 42; break;
    case 'oval': s = Math.min(w * 1.6, L * 0.6); break;
    case 'round': s = Math.min(w * 0.95, L * 0.5); break;
    case 'flare': s = L; break; // flares from the stress point
    case 'edge': s = Math.min(w * 0.75, L * 0.45); break;
    case 'lipstick': s = Math.min(w * 0.9, L * 0.45); break;
    case 'mountain': s = Math.min(L * 0.62, 250); break;
    case 'almond': s = Math.min(L * 0.62, 250); break;
    case 'stiletto': s = Math.min(L * 0.76, 350); break;
    default: s = Math.min(L * 0.6, 260) + 30; // coffin
  }
  const tipStart = Math.min(top + s, ys + 30);

  const p = new Path2D();
  p.moveTo(cx - wb, sideBottom);
  // left side: nearly parallel, widening gently from the cuticle to the stress point
  const sideEnd = Math.max(tipStart, ys);
  sideUp(p, cx, wb, w, sideBottom, sideEnd, -1);
  if (tipStart < ys) p.lineTo(cx - w, tipStart);

  // free edge
  switch (shape) {
    case 'square': {
      const r = 10;
      p.quadraticCurveTo(cx - w, top, cx - w + r, top);
      p.lineTo(cx + w - r, top);
      p.quadraticCurveTo(cx + w, top, cx + w, tipStart);
      break;
    }
    case 'squoval': {
      const r = 42;
      p.bezierCurveTo(cx - w, top + r * 0.35, cx - w + r * 0.35, top, cx - w + r, top);
      p.lineTo(cx + w - r, top);
      p.bezierCurveTo(cx + w - r * 0.35, top, cx + w, top + r * 0.35, cx + w, tipStart);
      break;
    }
    case 'oval': {
      // egg-shaped: narrows gradually towards a soft tip
      const h = tipStart - top;
      p.bezierCurveTo(cx - w, top + h * 0.4, cx - w * 0.45, top, cx, top);
      p.bezierCurveTo(cx + w * 0.45, top, cx + w, top + h * 0.4, cx + w, tipStart);
      break;
    }
    case 'round': {
      // a near-semicircular tip after straight sides
      const h = tipStart - top;
      p.bezierCurveTo(cx - w, top + h * 0.45, cx - w * 0.56, top, cx, top);
      p.bezierCurveTo(cx + w * 0.56, top, cx + w, top + h * 0.45, cx + w, tipStart);
      break;
    }
    case 'flare': {
      const fw = Math.min(w * 1.3, CX - 4);
      const r = 10;
      p.bezierCurveTo(cx - w, tipStart - (tipStart - top) * 0.4, cx - fw, top + (tipStart - top) * 0.3, cx - fw, top + r);
      p.quadraticCurveTo(cx - fw, top, cx - fw + r, top);
      p.lineTo(cx + fw - r, top);
      p.quadraticCurveTo(cx + fw, top, cx + fw, top + r);
      p.bezierCurveTo(cx + fw, top + (tipStart - top) * 0.3, cx + w, tipStart - (tipStart - top) * 0.4, cx + w, tipStart);
      break;
    }
    case 'edge': {
      // straight sides, then two angled facets meeting in a peak
      p.lineTo(cx - w * 0.55, top + (tipStart - top) * 0.28);
      p.lineTo(cx - 5, top + 2);
      p.quadraticCurveTo(cx, top - 1, cx + 5, top + 2);
      p.lineTo(cx + w * 0.55, top + (tipStart - top) * 0.28);
      p.lineTo(cx + w, tipStart);
      break;
    }
    case 'lipstick': {
      // a slanted cut: high on one side, low on the other
      const drop = Math.min(80, (tipStart - top) * 0.85);
      p.lineTo(cx - w, top + drop);
      p.lineTo(cx + w - 12, top + 2);
      p.quadraticCurveTo(cx + w, top, cx + w, top + 14);
      p.lineTo(cx + w, tipStart);
      break;
    }
    case 'mountain': {
      // rounded shoulders, then straight lines up to a sharp peak
      const h = tipStart - top;
      const sh = top + h * 0.45;
      p.bezierCurveTo(cx - w, sh + h * 0.2, cx - w * 0.85, sh, cx - w * 0.55, sh - h * 0.06);
      p.lineTo(cx, top);
      p.lineTo(cx + w * 0.55, sh - h * 0.06);
      p.bezierCurveTo(cx + w * 0.85, sh, cx + w, sh + h * 0.2, cx + w, tipStart);
      break;
    }
    case 'almond': {
      const h = tipStart - top;
      p.bezierCurveTo(cx - w, top + h * 0.45, cx - w * 0.3, top + 3, cx, top);
      p.bezierCurveTo(cx + w * 0.3, top + 3, cx + w, top + h * 0.45, cx + w, tipStart);
      break;
    }
    case 'stiletto': {
      const h = tipStart - top;
      p.bezierCurveTo(cx - w, top + h * 0.5, cx - w * 0.12, top + h * 0.16, cx, top);
      p.bezierCurveTo(cx + w * 0.12, top + h * 0.16, cx + w, top + h * 0.5, cx + w, tipStart);
      break;
    }
    case 'coffin':
    default: {
      // shorter coffins taper less, so the flat tip stays in proportion
      const h = tipStart - top;
      const tw = w * (0.55 + 0.25 * Math.max(0, Math.min(1, (260 - h) / 170)));
      const midY = tipStart - h * 0.45;
      p.quadraticCurveTo(cx - w, midY, cx - tw, top + 8);
      p.quadraticCurveTo(cx - tw + 2, top, cx - tw + 10, top);
      p.lineTo(cx + tw - 10, top);
      p.quadraticCurveTo(cx + tw - 2, top, cx + tw, top + 8);
      p.quadraticCurveTo(cx + w, midY, cx + w, tipStart);
      break;
    }
  }

  // right side back down, then the rounded cuticle
  if (tipStart < ys) p.lineTo(cx + w, ys);
  sideDown(p, cx, wb, w, sideBottom, sideEnd, 1);
  p.bezierCurveTo(cx + wb, y0 + 22, cx - wb, y0 + 22, cx - wb, sideBottom);
  p.closePath();
  pathCache.set(key, p);
  return p;
}

// Side of the plate between the cuticle (y = sb, half-width wb) and y = yEnd (half-width w).
function sideUp(p, cx, wb, w, sb, yEnd, sign) {
  const h = sb - yEnd;
  p.bezierCurveTo(cx + sign * (wb + (w - wb) * 0.75), sb - h * 0.3, cx + sign * w, sb - h * 0.65, cx + sign * w, yEnd);
}
function sideDown(p, cx, wb, w, sb, yEnd, sign) {
  const h = sb - yEnd;
  p.bezierCurveTo(cx + sign * w, sb - h * 0.65, cx + sign * (wb + (w - wb) * 0.75), sb - h * 0.3, cx + sign * wb, sb);
}

/** Finger sidewall lines: leave the nail near the stress point, flare out and run down (open at the bottom). */
const fingerCache = new Map();
export function fingerPath(wf = 1) {
  if (fingerCache.has(wf)) return fingerCache.get(wf);
  const p = new Path2D();
  const wi = HALF * wf - 3, w0 = HALF * wf + 5, fx = HALF * wf * 1.16 + 4;
  const end = BASE_Y + 120;
  for (const s of [-1, 1]) {
    p.moveTo(CX + s * wi, STRESS_Y + 8);
    p.quadraticCurveTo(CX + s * w0, STRESS_Y + 16, CX + s * w0, STRESS_Y + 46);
    p.bezierCurveTo(CX + s * w0, STRESS_Y + 110, CX + s * fx, BASE_Y - 70, CX + s * fx, BASE_Y);
    p.lineTo(CX + s * fx, end);
  }
  fingerCache.set(wf, p);
  return p;
}

/**
 * Skin folds framing the nail plate: the proximal nail fold (the skin ridge just behind the
 * cuticle) and the lateral nail folds (sidewalls) hugging the plate up to the stress points.
 */
const foldCache = new Map();
export function foldPath(wf = 1) {
  if (foldCache.has(wf)) return foldCache.get(wf);
  const w = HALF * wf, wb = BED_HALF * wf, off = 4;
  const sideBottom = BASE_Y - 60;
  const p = new Path2D();
  const yIn = STRESS_Y + 8, yOut = STRESS_Y + 46;
  p.moveTo(CX - w + 3, yIn);
  p.quadraticCurveTo(CX - w - off, yIn + 8, CX - w - off, yOut);
  sideDown(p, CX, wb + off, w + off, sideBottom, yOut, -1);
  p.bezierCurveTo(CX - wb - off, BASE_Y + 40, CX + wb + off, BASE_Y + 40, CX + wb + off, sideBottom);
  sideUp(p, CX, wb + off, w + off, sideBottom, yOut, 1);
  p.quadraticCurveTo(CX + w + off, yIn + 8, CX + w - 3, yIn);
  foldCache.set(wf, p);
  return p;
}

/** The smile line: the curved distal edge of the pink nail bed, meeting the sides at the stress points. */
export function smileCurve(ctx, wf = 1) {
  const w = HALF * wf;
  ctx.moveTo(CX - w - 4, STRESS_Y + 10);
  ctx.quadraticCurveTo(CX, STRESS_Y - 44, CX + w + 4, STRESS_Y + 10);
}

/** French tip region: everything above a smile line whose centre sits at y. */
export const FRENCH_STYLES = [
  { id: 'deepround', label: 'Deep round' },
  { id: 'deepalmond', label: 'Deep almond' },
  { id: 'thinalmond', label: 'Deep thin almond' },
  { id: 'natural', label: 'Natural' },
  { id: 'classic', label: 'Classic' },
  { id: 'thin', label: 'Thin classic' },
  { id: 'y2k', label: 'Y2K' },
  { id: 'modern', label: 'Modern' },
  { id: 'shallow', label: 'Shallow' },
  { id: 'oldschool', label: 'Old school' },
  { id: 'v', label: 'V' },
  { id: 'deepv', label: 'Deep V' },
  { id: 'figure8', label: 'Figure 8' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'side', label: 'Side' },
  { id: 'micro', label: 'Micro' },
];
// The bare (nude) part of a French is a window: a = its half-width as a share of the nail's width,
// k = how tall its rounded top is (times a); pointed tops make the almond styles.
const WINDOW = {
  deepround: { a: 0.8, k: 1.05 }, deepalmond: { a: 0.8, k: 1.7, pointed: true }, thinalmond: { a: 0.88, k: 2.1, pointed: true },
  classic: { a: 1.0, k: 0.72 }, thin: { a: 1.0, k: 0.72 }, y2k: { a: 0.72, k: 0.8 }, modern: { a: 0.86, k: 1.35 },
  shallow: { a: 1.3, k: 0.4 }, oldschool: { a: 1.7, k: 0.2 }, double: { a: 0.8, k: 1.05 }, figure8: { a: 0.8, k: 1.05 },
  micro: { a: 1.15, k: 0.5 },
};
/** Where each style's smile line (the top of the bare window) sits by default, as a share of the nail's length from the tip. */
export const FRENCH_DEPTH = {
  deepround: 0.27, deepalmond: 0.24, thinalmond: 0.2, classic: 0.24, thin: 0.14, y2k: 0.33, modern: 0.25, shallow: 0.22,
  oldschool: 0.24, v: 0.36, deepv: 0.44, double: 0.27, figure8: 0.36, gradient: 0.4, side: 0.3, micro: 0.07,
};
/** Where a style's smile line sits by default on a nail whose free edge is at top (length L). */
export function frenchDefaultY(style, top, L) {
  return style === 'natural' ? STRESS_Y - 17 : top + L * (FRENCH_DEPTH[style] ?? 0.27);
}
function addWindow(p, y, hw, st) {
  const A = st.a * hw, ry = A * st.k, bottom = BASE_Y + 200;
  p.moveTo(CX - A, bottom);
  p.lineTo(CX - A, y + ry);
  if (st.pointed) {
    p.bezierCurveTo(CX - A, y + ry * 0.4, CX - A * 0.3, y, CX, y);
    p.bezierCurveTo(CX + A * 0.3, y, CX + A, y + ry * 0.4, CX + A, y + ry);
  } else p.ellipse(CX, y + ry, A, ry, 0, Math.PI, Math.PI * 2);
  p.lineTo(CX + A, bottom);
  p.closePath();
}
/**
 * The coloured tip of a French in the given style. For most styles y is the top of the bare window
 * (the highest point of the smile line); 'natural' follows the nail's own smile line wherever you tap.
 * 'gradient' is drawn as a fade by the caller and returns the same region as deep round.
 */
export function frenchPath(y, style = 'deepround', wf = 1) {
  const p = new Path2D();
  const hw = HALF * wf, bottom = BASE_Y + 200;
  if (style === 'natural') {
    const w = hw + 4, s = y - (STRESS_Y - 17) + STRESS_Y; // y is the top of the natural smile line
    p.moveTo(-60, s + 10); p.lineTo(CX - w, s + 10);
    p.quadraticCurveTo(CX, s - 44, CX + w, s + 10);
    p.lineTo(NW + 60, s + 10); p.lineTo(NW + 60, -20); p.lineTo(-60, -20); p.closePath();
    return p;
  }
  if (style === 'v' || style === 'deepv') {
    const rise = style === 'v' ? 0.75 : 1.5; // deep V: steeper, so the colour runs further down the sides
    p.moveTo(-60, y - (CX + 60) * rise); p.lineTo(CX, y); p.lineTo(NW + 60, y - (CX + 60) * rise);
    p.lineTo(NW + 60, -20); p.lineTo(-60, -20); p.closePath();
    return p;
  }
  if (style === 'side') {
    p.moveTo(-60, y + 70); p.lineTo(NW + 60, y - 110); p.lineTo(NW + 60, -20); p.lineTo(-60, -20); p.closePath();
    return p;
  }
  // the whole nail, minus the bare window (wound the other way, so it becomes a hole)
  p.moveTo(-60, -20); p.lineTo(-60, bottom); p.lineTo(NW + 60, bottom); p.lineTo(NW + 60, -20); p.closePath();
  const st = WINDOW[style] || WINDOW.deepround;
  addWindow(p, y, hw, st);
  if (style === 'figure8') {
    // a second, smaller bare oval in the tip, like an 8
    const r = st.a * hw * 0.55, cy = y - r * 1.35;
    p.moveTo(CX - r, cy);
    p.ellipse(CX, cy, r, r * 1.15, 0, Math.PI, Math.PI * 3);
    p.closePath();
  }
  return p;
}
/**
 * The edge of a French tip, moved off into the tip by off units: stroking it (as a gap) makes a double
 * French in any style. Open path; anything outside the nail is clipped away.
 */
export function frenchEdgePath(y, style = 'deepround', wf = 1, off = 10) {
  const p = new Path2D();
  const hw = HALF * wf, bottom = BASE_Y + 200;
  if (style === 'natural') {
    const w = hw + 4, s = y - (STRESS_Y - 17) + STRESS_Y - off;
    p.moveTo(CX - w - 30, s + 10); p.lineTo(CX - w, s + 10); p.quadraticCurveTo(CX, s - 44, CX + w, s + 10); p.lineTo(CX + w + 30, s + 10);
    return p;
  }
  if (style === 'v' || style === 'deepv') {
    const rise = style === 'v' ? 0.75 : 1.5, a = y - off * Math.sqrt(1 + rise * rise);
    p.moveTo(-60, a - (CX + 60) * rise); p.lineTo(CX, a); p.lineTo(NW + 60, a - (CX + 60) * rise);
    return p;
  }
  if (style === 'side') {
    p.moveTo(-60, y + 70 - off); p.lineTo(NW + 60, y - 110 - off);
    return p;
  }
  const st = WINDOW[style] || WINDOW.deepround;
  const A = st.a * hw + off, ry = (st.a * hw) * st.k + off, top = y - off;
  p.moveTo(CX - A, bottom);
  p.lineTo(CX - A, top + ry);
  if (st.pointed) {
    p.bezierCurveTo(CX - A, top + ry * 0.4, CX - A * 0.3, top, CX, top);
    p.bezierCurveTo(CX + A * 0.3, top, CX + A, top + ry * 0.4, CX + A, top + ry);
  } else p.ellipse(CX, top + ry, A, ry, 0, Math.PI, Math.PI * 2);
  p.lineTo(CX + A, bottom);
  return p;
}
/** The gap line of a double French (kept for Quick looks). */
export function frenchLinePath(y, wf = 1, style = 'deepround') { return frenchEdgePath(y, style, wf, 10); }

/** Half-moon (lunula) region: a dome at the cuticle whose top sits at y. */
export function halfMoonPath(y) {
  const p = new Path2D();
  const d = 60;
  p.moveTo(-20, NH + 20);
  p.lineTo(-20, y + d);
  p.quadraticCurveTo(CX, y - d, NW + 20, y + d);
  p.lineTo(NW + 20, NH + 20);
  p.closePath();
  return p;
}

export function heartPath(x, y, r) {
  const p = new Path2D();
  const t = y - r * 0.35;
  p.moveTo(x, y + r);
  p.bezierCurveTo(x - r * 1.6, y + r * 0.05, x - r * 0.95, t - r * 0.95, x, t - r * 0.15);
  p.bezierCurveTo(x + r * 0.95, t - r * 0.95, x + r * 1.6, y + r * 0.05, x, y + r);
  p.closePath();
  return p;
}

export function starPath(x, y, r) {
  const p = new Path2D();
  const inner = r * 0.45;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) p.moveTo(px, py);
    else p.lineTo(px, py);
  }
  p.closePath();
  return p;
}

// Hand layout, right hand palm-down: thumb on the left.
const SCALE = [1.12, 0.95, 1.0, 0.95, 0.84];
const X = [0, 200, 395, 590, 775];
const DY = [0, 0, 0, 0, 0];
const ROT = [0, 0, 0, 0, 0];

/**
 * Returns five placements for a hand: { finger, matrix } where matrix maps
 * nail-local units into world units. Left hand is a mirror image (pinky on the left).
 */
export function handLayout(hand) {
  const out = [];
  for (let i = 0; i < 5; i++) {
    const right = hand === 'R';
    const x = right ? X[i] : X[4] - X[i];
    const rot = right ? ROT[i] : -ROT[i];
    const m = new DOMMatrix()
      .translate(x, DY[i])
      .rotate(rot)
      .scale(SCALE[i])
      .translate(-CX, -BASE_Y);
    out.push({ finger: i, matrix: m });
  }
  return out;
}

export function singleLayout(finger) {
  const m = new DOMMatrix().translate(0, 0).scale(1.0).translate(-CX, -BASE_Y);
  return [{ finger, matrix: m }];
}

/** World-space bounding box of the nails in a layout (with some finger showing). */
export function layoutBounds(layout, length, bottom = BASE_Y + 190) {
  const top = nailTop(length);
  const pts = [
    [CX - HALF * 1.1 - 24, top - 16],
    [CX + HALF * 1.1 + 24, top - 16],
    [CX - HALF * 1.1 - 24, bottom],
    [CX + HALF * 1.1 + 24, bottom],
  ];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { matrix } of layout) {
    for (const [x, y] of pts) {
      const p = matrix.transformPoint(new DOMPoint(x, y));
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  return { minX, minY, maxX, maxY };
}
