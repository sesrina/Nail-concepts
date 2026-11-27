// Nail geometry: outlines for each shape/length, decorative regions, and hand layout.
// Every nail lives in its own local coordinate space of NW x NH units, cuticle at the bottom.

export const NW = 240;
export const NH = 560;
export const RES = 2; // raster pixels per local unit
export const CX = 120;
export const HALF = 86; // half nail width at the free edge
export const BASE_Y = 545; // bottom of the cuticle curve

export const SHAPES = [
  { id: 'almond', label: 'Almond' },
  { id: 'coffin', label: 'Coffin' },
  { id: 'square', label: 'Square' },
  { id: 'squoval', label: 'Squoval' },
  { id: 'oval', label: 'Oval' },
  { id: 'stiletto', label: 'Stiletto' },
];

export const LENGTHS = [
  { id: 'short', label: 'Short', units: 255 },
  { id: 'medium', label: 'Medium', units: 330 },
  { id: 'long', label: 'Long', units: 420 },
  { id: 'xlong', label: 'Extra long', units: 510 },
];

export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

const pathCache = new Map();

export function lengthUnits(length) {
  return (LENGTHS.find((l) => l.id === length) || LENGTHS[1]).units;
}

/** Top (free edge) y of the nail in local units. */
export function nailTop(length) {
  return BASE_Y - lengthUnits(length);
}

/** Where the nail leaves the fingertip (the "stress point"), in local units. */
export const STRESS_Y = BASE_Y - 190;
/** Half-width of the nail bed at the cuticle. */
export const BED_HALF = 70;

/**
 * Outline of a nail as a Path2D in local units, drawn like a practice-sheet template:
 * a rounded cuticle, sides that widen gently up to the stress point, then the free-edge shape.
 */
export function nailPath(shape, length) {
  const key = shape + '|' + length;
  if (pathCache.has(key)) return pathCache.get(key);
  const L = lengthUnits(length);
  const y0 = BASE_Y;
  const top = y0 - L;
  const w = HALF;
  const wb = BED_HALF;
  const cx = CX;
  const sideBottom = y0 - 60;
  const ys = STRESS_Y;

  // where the free-edge shaping starts on each side
  let s;
  switch (shape) {
    case 'square': s = 10; break;
    case 'squoval': s = 42; break;
    case 'oval': s = Math.min(w * 1.05, L * 0.55); break;
    case 'almond': s = Math.min(L * 0.62, 250); break;
    case 'stiletto': s = Math.min(L * 0.76, 350); break;
    default: s = Math.min(L * 0.6, 260) + 30; // coffin
  }
  const tipStart = Math.min(top + s, ys + 30);

  const p = new Path2D();
  p.moveTo(cx - wb, sideBottom);
  // left side: widen from the cuticle to full width
  if (tipStart < ys) {
    p.quadraticCurveTo(cx - w, sideBottom - 30, cx - w, ys);
    p.lineTo(cx - w, tipStart);
  } else {
    p.quadraticCurveTo(cx - w, (sideBottom + tipStart) / 2 + 10, cx - w, tipStart);
  }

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
      const h = tipStart - top;
      p.bezierCurveTo(cx - w, top + h * 0.42, cx - w * 0.55, top, cx, top);
      p.bezierCurveTo(cx + w * 0.55, top, cx + w, top + h * 0.42, cx + w, tipStart);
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
  if (tipStart < ys) {
    p.lineTo(cx + w, ys);
    p.quadraticCurveTo(cx + w, sideBottom - 30, cx + wb, sideBottom);
  } else {
    p.quadraticCurveTo(cx + w, (sideBottom + tipStart) / 2 + 10, cx + wb, sideBottom);
  }
  p.bezierCurveTo(cx + wb, y0 + 20, cx - wb, y0 + 20, cx - wb, sideBottom);
  p.closePath();
  pathCache.set(key, p);
  return p;
}

/** Finger sidewall lines: leave the nail near the stress point, flare out and run down (open at the bottom). */
let fingerPathCache = null;
export function fingerPath() {
  if (fingerPathCache) return fingerPathCache;
  const p = new Path2D();
  const fx = HALF + 18;
  const y1 = STRESS_Y + 20;
  const end = BASE_Y + 120;
  p.moveTo(CX - HALF, y1);
  p.bezierCurveTo(CX - HALF - 2, y1 + 70, CX - fx, y1 + 110, CX - fx, y1 + 190);
  p.lineTo(CX - fx, end);
  p.moveTo(CX + HALF, y1);
  p.bezierCurveTo(CX + HALF + 2, y1 + 70, CX + fx, y1 + 110, CX + fx, y1 + 190);
  p.lineTo(CX + fx, end);
  fingerPathCache = p;
  return p;
}

/** French tip region: everything above a smile line whose centre sits at y. */
export function frenchPath(y) {
  const p = new Path2D();
  const d = 70;
  p.moveTo(-60, y + d);
  p.quadraticCurveTo(CX, y - d, NW + 60, y + d);
  p.lineTo(NW + 60, -20);
  p.lineTo(-60, -20);
  p.closePath();
  return p;
}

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
const SCALE = [1.06, 0.95, 1.0, 0.95, 0.84];
const X = [0, 232, 458, 684, 896];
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
export function layoutBounds(layout, length) {
  const top = nailTop(length);
  const pts = [
    [CX - HALF - 24, top - 16],
    [CX + HALF + 24, top - 16],
    [CX - HALF - 24, BASE_Y + 125],
    [CX + HALF + 24, BASE_Y + 125],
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
