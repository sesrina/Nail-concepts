// Procedural effect textures (chrome, glitter, cat eye) and finish overlays.
import { NW, NH, RES, CX, HALF, BASE_Y } from './nails.js';
import { mix, lighten, darken, hexToRgb } from './colour.js';

export const EFFECTS = [
  { id: 'chrome', label: 'Chrome' },
  { id: 'glitter', label: 'Glitter' },
  { id: 'cateye', label: 'Cat eye' },
];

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

function chrome(colour) {
  const c = makeCanvas();
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, W * 0.9, H);
  grad.addColorStop(0, lighten(colour, 0.75));
  grad.addColorStop(0.18, colour);
  grad.addColorStop(0.36, darken(colour, 0.38));
  grad.addColorStop(0.5, lighten(colour, 0.88));
  grad.addColorStop(0.62, mix(colour, '#ffffff', 0.25));
  grad.addColorStop(0.8, darken(colour, 0.3));
  grad.addColorStop(1, lighten(colour, 0.55));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // soft mirror streaks
  g.globalCompositeOperation = 'screen';
  const streak = g.createLinearGradient(0, 0, W, 0);
  streak.addColorStop(0.15, 'rgba(255,255,255,0)');
  streak.addColorStop(0.3, 'rgba(255,255,255,0.75)');
  streak.addColorStop(0.42, 'rgba(255,255,255,0)');
  streak.addColorStop(0.7, 'rgba(255,255,255,0)');
  streak.addColorStop(0.8, 'rgba(255,255,255,0.35)');
  streak.addColorStop(0.88, 'rgba(255,255,255,0)');
  g.fillStyle = streak;
  g.fillRect(0, 0, W, H);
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

function cateye(colour) {
  const c = makeCanvas();
  const g = c.getContext('2d');
  g.fillStyle = darken(colour, 0.62);
  g.fillRect(0, 0, W, H);
  const band = g.createLinearGradient(W * 0.1, H * 0.15, W * 0.9, H * 0.55);
  band.addColorStop(0, 'rgba(0,0,0,0)');
  band.addColorStop(0.35, darken(colour, 0.2));
  band.addColorStop(0.5, lighten(colour, 0.55));
  band.addColorStop(0.65, darken(colour, 0.2));
  band.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = band;
  g.fillRect(0, 0, W, H);
  // fine magnetic shimmer, concentrated along the band
  const rand = rng(99);
  for (let i = 0; i < 4200; i++) {
    const t = rand();
    const off = (rand() - 0.5) * (rand() * 0.35) * H;
    const x = W * (0.1 + 0.8 * t) + off * 0.45;
    const y = H * (0.15 + 0.4 * t) - off;
    g.globalAlpha = 0.25 + rand() * 0.5;
    g.fillStyle = rand() < 0.5 ? '#ffffff' : lighten(colour, 0.7);
    g.fillRect(x, y, RES * (0.5 + rand()), RES * (0.5 + rand()));
  }
  g.globalAlpha = 1;
  return c;
}

/** Full-nail texture canvas (raster resolution) for an effect tinted by a colour. */
export function effectTexture(type, colour) {
  const key = type + colour;
  if (cache.has(key)) return cache.get(key);
  let c;
  if (type === 'chrome') c = chrome(colour);
  else if (type === 'glitter') c = glitter(colour);
  else c = cateye(colour);
  if (cache.size > 12) cache.delete(cache.keys().next().value);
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
