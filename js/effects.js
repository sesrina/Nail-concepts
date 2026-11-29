// Procedural effect textures (cat eye, chrome, glazed, holo, glitter, shimmer, jelly) and finish overlays.
import { NW, NH, RES, CX, HALF, BASE_Y } from './nails.js';
import { mix, lighten, darken, hexToRgb } from './colour.js';

const W = NW * RES;
const H = NH * RES;
const cache = new Map();

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w = W, h = H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function sparkle(g, x, y, r, col) {
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x, y - r * 2.2);
  g.quadraticCurveTo(x, y, x + r * 2.2, y);
  g.quadraticCurveTo(x, y, x, y + r * 2.2);
  g.quadraticCurveTo(x, y, x - r * 2.2, y);
  g.quadraticCurveTo(x, y, x, y - r * 2.2);
  g.fill();
}

function glitter(colour, density = 1) {
  const c = makeCanvas();
  const g = c.getContext('2d');
  const rand = rng(hexToRgb(colour).r * 7 + 1234);
  const shades = [colour, lighten(colour, 0.35), lighten(colour, 0.6), darken(colour, 0.25), '#ffffff', mix(colour, '#ffe9a8', 0.4)];
  const n = Math.round(5200 * density);
  for (let i = 0; i < n; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = (0.6 + rand() * rand() * 3.4) * RES;
    g.globalAlpha = 0.55 + rand() * 0.45;
    g.fillStyle = shades[(rand() * shades.length) | 0];
    if (rand() < 0.65) {
      // hex flake
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rand();
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        k ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.closePath();
      g.fill();
    } else {
      g.beginPath();
      g.arc(x, y, r * 0.7, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 70; i++) sparkle(g, rand() * W, rand() * H, (1 + rand() * 2.2) * RES, 'rgba(255,255,255,0.9)');
  return c;
}

// ---------------------------------------------------------------- per-pixel helpers
// Textures are drawn in raster pixels. (u, v) are positions on the visible nail:
// u 0..1 across its width, v 0..1 from the free edge (top) to the cuticle.
function nailFrame(top) {
  const x0 = (CX - HALF) * RES, x1 = (CX + HALF) * RES;
  const y0 = top * RES, y1 = BASE_Y * RES;
  return { x0, x1, y0, y1, uw: x1 - x0, vh: y1 - y0 };
}
function paint(fn) {
  const c = makeCanvas();
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) fn(x, y, d, i);
  g.putImageData(img, 0, 0);
  return { c, g };
}
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const gauss = (d, s) => Math.exp(-(d * d) / (2 * s * s));
function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

// ---------------------------------------------------------------- cat eye (magnetic gel)
export const CAT_STYLES = [
  { id: 'classic', label: 'Classic' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'french', label: 'French' },
  { id: 'velvet', label: 'Velvet' },
  { id: 'double', label: 'Double' },
  { id: 'aura', label: 'Aura' },
];

// How strongly the magnet has gathered particles at (u, v): 0 (scattered) .. 1 (the bright line).
function catField(style, u, v) {
  const du = u - 0.5;
  switch (style) {
    case 'vertical': return gauss(du, 0.07) * 0.9 + gauss(du, 0.22) * 0.35;
    case 'french': {
      const vv = v - 0.06 * (1 - (2 * u - 1) ** 2); // follows a soft smile line
      return gauss(vv, 0.16) * 0.95 + gauss(vv, 0.35) * 0.3;
    }
    case 'velvet': return 0.42 + 0.5 * gauss(Math.hypot(du * 1.3, v - 0.42), 0.32);
    case 'double': {
      const a = 0.42, d = du * Math.cos(a) + (v - 0.45) * Math.sin(a);
      return Math.max(gauss(d - 0.17, 0.055), gauss(d + 0.17, 0.055)) * 0.9 + gauss(d, 0.3) * 0.25;
    }
    case 'aura': return gauss(Math.hypot(du * 1.4, v - 0.55), 0.2) * 0.95 + 0.12;
    default: { // classic: one diagonal band, soft glow either side
      const a = 0.5, d = du * Math.cos(a) + (v - 0.42) * Math.sin(a);
      return gauss(d, 0.075) * 0.95 + gauss(d, 0.26) * 0.35;
    }
  }
}
function catDir(style) {
  // particles align along the magnetic line
  return { vertical: Math.PI / 2, french: 0, double: 0.42 + Math.PI / 2, aura: null, velvet: null }[style] ?? 0.5 + Math.PI / 2;
}

function cateye(colour, style, top) {
  const F = nailFrame(top);
  const P = hexToRgb(colour); // particle colour
  const base = hexToRgb(mix(darken(colour, 0.86), '#0b0a10', 0.45)); // sheer dark magnetic base
  const glowHi = hexToRgb(lighten(colour, 0.55));
  const rand = rng(31 + P.r + P.g * 3 + style.length);
  const { c, g } = paint((x, y, d, i) => {
    const u = (x - F.x0) / F.uw, v = clamp01((y - F.y0) / F.vh);
    const I = clamp01(catField(style, u, v));
    // smooth glow: base -> particle colour -> bright core
    const t1 = clamp01(I * 1.25), t2 = clamp01((I - 0.6) / 0.4);
    const n = (rand() - 0.5) * 18 * (0.3 + I); // fine grain, like suspended pigment
    d[i] = base.r + (P.r - base.r) * t1 * 0.85 + (glowHi.r - P.r) * t2 * 0.8 + n;
    d[i + 1] = base.g + (P.g - base.g) * t1 * 0.85 + (glowHi.g - P.g) * t2 * 0.8 + n;
    d[i + 2] = base.b + (P.b - base.b) * t1 * 0.85 + (glowHi.b - P.b) * t2 * 0.8 + n;
    d[i + 3] = 255;
  });
  // aligned micro-particles: denser and brighter where the magnet pulled them
  const dir = catDir(style);
  g.lineCap = 'round';
  for (let k = 0; k < 42000; k++) {
    const u = rand() * 1.1 - 0.05, v = rand() * 1.05 - 0.02;
    const I = clamp01(catField(style, u, v));
    if (rand() > 0.12 + 0.88 * I) continue;
    const x = F.x0 + u * F.uw, y = F.y0 + v * F.vh;
    const ang = dir == null ? Math.atan2(v - 0.55, u - 0.5) + Math.PI / 2 : dir + (rand() - 0.5) * 0.5;
    const len = (0.6 + rand() * 2.2) * RES * (0.6 + I);
    const L = 0.55 + 0.45 * I * rand();
    g.strokeStyle = `rgba(${Math.round(P.r + (255 - P.r) * L)},${Math.round(P.g + (255 - P.g) * L)},${Math.round(P.b + (255 - P.b) * L)},${(0.18 + 0.55 * I) * (0.5 + rand() * 0.5)})`;
    g.lineWidth = RES * (0.35 + rand() * 0.45);
    g.beginPath();
    g.moveTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  // a few bright glints in the core
  for (let k = 0; k < 90; k++) {
    const u = rand(), v = rand();
    if (catField(style, u, v) < 0.75) continue;
    sparkle(g, F.x0 + u * F.uw, F.y0 + v * F.vh, (0.5 + rand()) * RES, 'rgba(255,255,255,0.85)');
  }
  return c;
}

// ---------------------------------------------------------------- chrome (mirror)
function chrome(colour, top) {
  const F = nailFrame(top);
  const lo = hexToRgb(darken(colour, 0.55)), mid = hexToRgb(colour), hi = hexToRgb(lighten(colour, 0.92));
  const rand = rng(7);
  return paint((x, y, d, i) => {
    const u = (x - F.x0) / F.uw, v = clamp01((y - F.y0) / F.vh);
    const n = (u - 0.5) * 2; // across the curve
    const e = Math.asin(Math.max(-1, Math.min(1, n * 0.95))) / 1.3; // what the curved surface reflects: straight bands down the nail
    let b = 0.5 + 0.38 * Math.sin(e * 5.4 + 0.9);
    b += 0.75 * gauss(e + 0.42, 0.045) + 0.35 * gauss(e - 0.38, 0.06); // crisp highlight + secondary
    b -= 0.25 * gauss(e - 0.05, 0.05); // horizon line
    b = clamp01(b + (rand() - 0.5) * 0.02);
    const a = b < 0.5 ? b * 2 : (b - 0.5) * 2;
    const A = b < 0.5 ? lo : mid, B = b < 0.5 ? mid : hi;
    d[i] = A.r + (B.r - A.r) * a; d[i + 1] = A.g + (B.g - A.g) * a; d[i + 2] = A.b + (B.b - A.b) * a; d[i + 3] = 255;
  }).c;
}

// ---------------------------------------------------------------- glazed pearl ("glazed donut")
// A sheer iridescent veil that sits over whatever is already on the nail.
function glazed(colour, top) {
  const F = nailFrame(top);
  const T = hexToRgb(colour);
  return paint((x, y, d, i) => {
    const u = (x - F.x0) / F.uw, v = clamp01((y - F.y0) / F.vh);
    const sheen = gauss(u - 0.36, 0.15) * (0.75 + 0.25 * (1 - v)) + 0.3 * gauss(u - 0.72, 0.22) + 0.2;
    const hue = 300 + u * 90 + v * 40; // pink -> lilac -> blue shift
    const [r, g, b] = hsl(hue, 70, 88);
    const k = 0.55; // mix iridescence with the chosen tint
    d[i] = r * k + T.r * (1 - k) * 0.3 + 255 * (1 - k) * 0.7;
    d[i + 1] = g * k + T.g * (1 - k) * 0.3 + 255 * (1 - k) * 0.7;
    d[i + 2] = b * k + T.b * (1 - k) * 0.3 + 255 * (1 - k) * 0.7;
    d[i + 3] = 255 * clamp01(0.34 + 0.62 * sheen);
  }).c;
}

// ---------------------------------------------------------------- holographic
function holo(colour, top) {
  const F = nailFrame(top);
  const base = hexToRgb(mix(colour, '#c9ccd6', 0.6));
  const rand = rng(77);
  const { c, g } = paint((x, y, d, i) => {
    const u = (x - F.x0) / F.uw, v = clamp01((y - F.y0) / F.vh);
    const band = 0.5 + 0.5 * Math.sin((u * 1.4 + v * 0.8) * Math.PI * 2.2);
    const [r, gg, b] = hsl(u * 300 + v * 180 + band * 60, 85, 62);
    const k = 0.35 + 0.45 * gauss(u - 0.45 + (v - 0.5) * 0.4, 0.22);
    d[i] = base.r * (1 - k) + r * k; d[i + 1] = base.g * (1 - k) + gg * k; d[i + 2] = base.b * (1 - k) + b * k; d[i + 3] = 255;
  });
  for (let k = 0; k < 3200; k++) {
    const [r, gg, b] = hsl(rand() * 360, 90, 70);
    g.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${0.5 + rand() * 0.5})`;
    g.fillRect(rand() * W, rand() * H, RES * (0.5 + rand()), RES * (0.5 + rand()));
  }
  return c;
}

// ---------------------------------------------------------------- shimmer (fine mica in colour)
function shimmer(colour) {
  const c = makeCanvas();
  const g = c.getContext('2d');
  g.fillStyle = colour;
  g.fillRect(0, 0, W, H);
  const rand = rng(hexToRgb(colour).g + 5);
  const shades = [lighten(colour, 0.5), lighten(colour, 0.75), '#ffffff', mix(colour, '#ffe9b0', 0.5)];
  for (let k = 0; k < 16000; k++) {
    g.globalAlpha = 0.25 + rand() * 0.5;
    g.fillStyle = shades[(rand() * shades.length) | 0];
    const s = RES * (0.35 + rand() * 0.6);
    g.fillRect(rand() * W, rand() * H, s, s);
  }
  g.globalAlpha = 1;
  return c;
}

// ---------------------------------------------------------------- jelly (sheer tinted)
function jelly(colour, top) {
  const F = nailFrame(top);
  const C = hexToRgb(colour), L = hexToRgb(lighten(colour, 0.25));
  return paint((x, y, d, i) => {
    const u = (x - F.x0) / F.uw, v = clamp01((y - F.y0) / F.vh);
    const glow = gauss(Math.hypot((u - 0.5) * 1.2, v - 0.45), 0.3);
    d[i] = C.r + (L.r - C.r) * glow; d[i + 1] = C.g + (L.g - C.g) * glow; d[i + 2] = C.b + (L.b - C.b) * glow;
    d[i + 3] = 255 * (0.5 + 0.15 * (1 - glow)); // see-through, slightly denser at the edges
  }).c;
}

export const EFFECTS = [
  { id: 'cateye', label: 'Cat eye' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'glazed', label: 'Glazed' },
  { id: 'holo', label: 'Holo' },
  { id: 'glitter', label: 'Glitter' },
  { id: 'shimmer', label: 'Shimmer' },
  { id: 'jelly', label: 'Jelly' },
];

/**
 * Full-nail texture (raster resolution) for an effect in a colour.
 * opts.style picks the cat-eye magnet style; opts.top (nail-local units) centres effects on the visible nail.
 */
export function effectTexture(type, colour, opts = {}) {
  const style = opts.style || 'classic';
  const top = opts.top ?? 215;
  const key = [type, colour, type === 'cateye' ? style : '', top].join('|');
  if (cache.has(key)) return cache.get(key);
  let c;
  switch (type) {
    case 'chrome': c = chrome(colour, top); break;
    case 'glitter': c = glitter(colour); break;
    case 'glazed': c = glazed(colour, top); break;
    case 'holo': c = holo(colour, top); break;
    case 'shimmer': c = shimmer(colour); break;
    case 'jelly': c = jelly(colour, top); break;
    default: c = cateye(colour, style, top);
  }
  if (cache.size > 10) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

// ---------- Finish overlays (drawn in nail-local units, already clipped to the nail) ----------
let noise = null;
function noisePattern(ctx) {
  if (!noise) {
    const c = makeCanvas(96, 96);
    const g = c.getContext('2d');
    const img = g.createImageData(96, 96);
    const rand = rng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rand() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 22;
    }
    g.putImageData(img, 0, 0);
    noise = c;
  }
  return ctx.createPattern(noise, 'repeat');
}

export function drawFinish(ctx, finish, top) {
  if (finish === 'matte') {
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(0, 0, NW, NH);
    ctx.fillStyle = noisePattern(ctx);
    ctx.fillRect(0, 0, NW, NH);
    return;
  }
  // glossy: a soft highlight streak plus a gentle sheen near the free edge
  const len = BASE_Y - top;
  const x0 = CX - HALF + 24;
  const g = ctx.createLinearGradient(0, top, 0, BASE_Y);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x0 + 10, top + len * 0.5, 11, len * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const sheen = ctx.createRadialGradient(CX + 30, top + len * 0.22, 4, CX + 30, top + len * 0.22, 90);
  sheen.addColorStop(0, 'rgba(255,255,255,0.32)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, NW, NH);
}


/**
 * 3D chrome lines ("liquid metal"): turns a painted mask into raised, polished metal.
 * The mask is blurred into a rounded height map; its slope gives a surface normal, which is
 * shaded like chrome: bright highlight along the crest, dark reflective bands down the sides.
 * Returns { metal, shadow } canvases the same size as the mask.
 */
export function chromeLines(mask, colour, radiusPx) {
  const w = mask.width, h = mask.height;
  const src = mask.getContext('2d').getImageData(0, 0, w, h).data;
  const A = new Float32Array(w * h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0, p = 3; i < A.length; i++, p += 4) {
    const a = src[p] / 255;
    A[i] = a;
    if (a > 0) {
      const x = i % w, y = (i / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const out = (c) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
  const metal = out(), shadow = out();
  if (x1 < 0) return { metal, shadow };
  const r = Math.max(2, Math.round(radiusPx));
  const pad = r * 3 + 2;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  let H = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) H[y * bw + x] = A[(y + y0) * w + x + x0];
  // two passes of a separable box blur ≈ a smooth bump
  const tmp = new Float32Array(bw * bh);
  const blur = (inp, o) => {
    for (let y = 0; y < bh; y++) {
      let s = 0;
      for (let x = -r; x <= r; x++) s += inp[y * bw + Math.min(bw - 1, Math.max(0, x))];
      for (let x = 0; x < bw; x++) {
        tmp[y * bw + x] = s / (2 * r + 1);
        s += inp[y * bw + Math.min(bw - 1, x + r + 1)] - inp[y * bw + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < bw; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += tmp[Math.min(bh - 1, Math.max(0, y)) * bw + x];
      for (let y = 0; y < bh; y++) {
        o[y * bw + x] = s / (2 * r + 1);
        s += tmp[Math.min(bh - 1, y + r + 1) * bw + x] - tmp[Math.max(0, y - r) * bw + x];
      }
    }
  };
  const B = new Float32Array(bw * bh);
  blur(H, B); blur(B, H);
  const { r: cr, g: cg, b: cb } = hexToRgb(colour);
  const mg = metal.getContext('2d');
  const img = mg.createImageData(bw, bh);
  const d = img.data;
  const k = r * 2.2;
  // light from the top left, viewer straight on
  let lx = -0.45, ly = -0.65, lz = 0.62; const ll = Math.hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;
  for (let y = 1; y < bh - 1; y++) {
    for (let x = 1; x < bw - 1; x++) {
      const i = y * bw + x;
      const a = A[(y + y0) * w + x + x0];
      if (a <= 0) continue;
      const hh = Math.sqrt(H[i]);
      const dx = (Math.sqrt(H[i + 1]) - Math.sqrt(H[i - 1])) * k;
      const dy = (Math.sqrt(H[i + bw]) - Math.sqrt(H[i - bw])) * k;
      let nx = -dx, ny = -dy, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      // chrome reflects its surroundings: banded brightness by surface angle, darker towards the sides
      const t = ny * 0.85 + nx * 0.4;
      let b = 0.14 + 0.85 * nz * nz * nz + 0.32 * Math.sin(t * 7 + 0.6) - 0.15 * (1 - hh);
      const hx = lx, hy = ly, hz = lz + 1; const hl = Math.hypot(hx, hy, hz);
      const spec = 1.2 * Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), 45);
      const rim = Math.pow(Math.max(0, -(nx * lx + ny * ly)), 3) * 0.25;
      b = Math.max(0.05, Math.min(1.15, b + rim));
      const p = i * 4;
      d[p] = Math.min(255, cr * b + 255 * spec);
      d[p + 1] = Math.min(255, cg * b + 255 * spec);
      d[p + 2] = Math.min(255, cb * b + 255 * spec);
      d[p + 3] = a * 255;
    }
  }
  mg.putImageData(img, x0, y0);
  // soft contact shadow, offset away from the light
  const sg = shadow.getContext('2d');
  sg.drawImage(mask, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = 'rgba(35, 25, 35, 0.3)';
  sg.fillRect(0, 0, w, h);
  return { metal, shadow };
}


/**
 * Aura, edge glow and outline, following the nail's own shape. g is in nail units.
 * aura: a soft smoky glow centred on (x, y); d (drag distance) sizes it
 * edge: colour hugging the edges and fading inwards; d sets how far it reaches
 * outline: a crisp rim; size sets the thickness
 */
export function renderGlow(g, path, mode, col, { x = CX, y = 380, d = 0, hw = HALF, L = 330, size = 10 } = {}) {
  const dragged = d > 10;
  const hex = (a) => col + Math.max(0, Math.min(255, Math.round(a * 255))).toString(16).padStart(2, '0');
  g.save();
  g.clip(path);
  if (mode === 'aura') {
    const rx = dragged ? Math.max(24, d) : hw * 1.1;
    const ry = rx * Math.max(1.2, Math.min(2.2, (L * 0.5) / hw));
    g.translate(x, y);
    g.scale(1, ry / rx);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      grad.addColorStop(t, hex(Math.exp(-3.2 * t * t) * (1 - t * t)));
    }
    g.fillStyle = grad;
    g.fillRect(-rx, -rx, rx * 2, rx * 2);
  } else if (mode === 'edge') {
    // stacked strokes of the outline, widest first, tuned so the opacity falls off smoothly inwards
    const D = dragged ? Math.max(14, Math.min(hw * 1.8, d)) : hw * 1.15;
    const N = 40;
    const O = (t) => 0.97 * Math.pow(1 - t / D, 1.5);
    g.strokeStyle = col;
    g.lineJoin = 'round';
    let prev = 0;
    for (let k = 0; k < N; k++) {
      const t = D * (1 - k / N);
      const o = O(t);
      const a = 1 - (1 - o) / (1 - prev);
      prev = o;
      if (a <= 0) continue;
      g.globalAlpha = a;
      g.lineWidth = t * 2;
      g.stroke(path);
    }
    g.globalAlpha = 1;
  } else {
    g.strokeStyle = col;
    g.lineJoin = 'round';
    g.lineWidth = Math.max(3, size * 0.7) * 2;
    g.stroke(path);
  }
  g.restore();
}
