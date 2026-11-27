// Nail geometry: outlines for each shape/length, decorative regions, and hand layout.
// Every nail lives in its own local coordinate space of NW x NH units, cuticle at the bottom.

export const NW = 240;
export const NH = 560;
export const RES = 2; // raster pixels per local unit
export const CX = 120;
export const HALF = 100; // half nail-bed width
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
  { id: 'short', label: 'Short', units: 210 },
  { id: 'medium', label: 'Medium', units: 290 },
  { id: 'long', label: 'Long', units: 380 },
  { id: 'xlong', label: 'Extra long', units: 480 },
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

/** Outline of a nail as a Path2D in local units. */
export function nailPath(shape, length) {
  const key = shape + '|' + length;
  if (pathCache.has(key)) return pathCache.get(key);
  const L = lengthUnits(length);
  const y0 = BASE_Y;
  const top = y0 - L;
  const w = HALF;
  const cx = CX;
  const sideBottom = y0 - 46;
  const p = new Path2D();
  p.moveTo(cx - w, sideBottom);

  switch (shape) {
    case 'square': {
      const r = 10;
      p.lineTo(cx - w, top + r);
      p.quadraticCurveTo(cx - w, top, cx - w + r, top);
      p.lineTo(cx + w - r, top);
      p.quadraticCurveTo(cx + w, top, cx + w, top + r);
      break;
    }
    case 'squoval': {
      const r = 42;
      p.lineTo(cx - w, top + r);
      p.bezierCurveTo(cx - w, top + r * 0.35, cx - w + r * 0.35, top, cx - w + r, top);
      p.lineTo(cx + w - r, top);
      p.bezierCurveTo(cx + w - r * 0.35, top, cx + w, top + r * 0.35, cx + w, top + r);
      break;
    }
    case 'oval': {
      const s = Math.min(w * 1.05, L * 0.55);
      p.lineTo(cx - w, top + s);
      p.bezierCurveTo(cx - w, top + s * 0.42, cx - w * 0.55, top, cx, top);
      p.bezierCurveTo(cx + w * 0.55, top, cx + w, top + s * 0.42, cx + w, top + s);
      break;
    }
    case 'almond': {
      const s = Math.min(L * 0.62, 250);
      p.lineTo(cx - w, top + s);
      p.bezierCurveTo(cx - w, top + s * 0.45, cx - w * 0.3, top + 3, cx, top);
      p.bezierCurveTo(cx + w * 0.3, top + 3, cx + w, top + s * 0.45, cx + w, top + s);
      break;
    }
    case 'stiletto': {
      const s = Math.min(L * 0.76, 350);
      p.lineTo(cx - w, top + s);
      p.bezierCurveTo(cx - w, top + s * 0.5, cx - w * 0.12, top + s * 0.16, cx, top);
      p.bezierCurveTo(cx + w * 0.12, top + s * 0.16, cx + w, top + s * 0.5, cx + w, top + s);
      break;
    }
    case 'coffin':
    default: {
      const s = Math.min(L * 0.6, 260);
      const tw = w * 0.52;
      p.lineTo(cx - w, top + s + 30);
      p.quadraticCurveTo(cx - w, top + s - 10, cx - w + 8, top + s - 40);
      p.lineTo(cx - tw, top + 8);
      p.quadraticCurveTo(cx - tw + 2, top, cx - tw + 10, top);
      p.lineTo(cx + tw - 10, top);
      p.quadraticCurveTo(cx + tw - 2, top, cx + tw, top + 8);
      p.lineTo(cx + w - 8, top + s - 40);
      p.quadraticCurveTo(cx + w, top + s - 10, cx + w, top + s + 30);
      break;
    }
  }
  p.lineTo(cx + w, sideBottom);
  p.bezierCurveTo(cx + w, y0 + 6, cx - w, y0 + 6, cx - w, sideBottom);
  p.closePath();
  pathCache.set(key, p);
  return p;
}

/** Fingertip silhouette drawn behind a nail (local units). */
let fingerPathCache = null;
export function fingerPath() {
  if (fingerPathCache) return fingerPathCache;
  const p = new Path2D();
  const w = HALF + 44;
  const tipY = BASE_Y - 250;
  p.moveTo(CX - w, BASE_Y + 900);
  p.lineTo(CX - w, tipY + 120);
  p.bezierCurveTo(CX - w, tipY + 10, CX - w * 0.55, tipY - 20, CX, tipY - 20);
  p.bezierCurveTo(CX + w * 0.55, tipY - 20, CX + w, tipY + 10, CX + w, tipY + 120);
  p.lineTo(CX + w, BASE_Y + 900);
  p.closePath();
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
const SCALE = [1.12, 0.93, 1.0, 0.93, 0.76];
const X = [0, 285, 555, 825, 1070];
const DY = [70, 14, 0, 14, 46];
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
    [CX - HALF - 16, top - 16],
    [CX + HALF + 16, top - 16],
    [CX - HALF - 16, BASE_Y + 80],
    [CX + HALF + 16, BASE_Y + 80],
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
