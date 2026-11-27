// Nail art that stays editable: stamps (flowers, swirls, bows, …) and full-nail patterns
// (marble, leopard, …). Each is a nail item { type: 'art', art, colour, x, y, w, h, scale,
// rot, opacity, clip, flip } that can be moved, resized, rotated, recoloured or merged.
import { NW, NH, RES, CX, HALF, BASE_Y, heartPath, starPath } from './nails.js';
import { mix, lighten, darken, isLight } from './colour.js';

export const STAMPS = [
  { id: 'heart', label: 'Hearts' },
  { id: 'star', label: 'Stars' },
  { id: 'flower', label: 'Flowers' },
  { id: 'daisy', label: 'Daisies' },
  { id: 'swirl', label: 'Swirls' },
  { id: 'wave', label: 'Waves' },
  { id: 'leaf', label: 'Leaves' },
  { id: 'sparkle', label: 'Sparkles' },
  { id: 'butterfly', label: 'Butterflies' },
  { id: 'bow', label: 'Bows' },
];

export const PATTERNS = [
  { id: 'marble', label: 'Marble' },
  { id: 'swirls', label: 'Swirl lines' },
  { id: 'leopard', label: 'Leopard' },
  { id: 'tortoise', label: 'Tortoise' },
  { id: 'zebra', label: 'Zebra' },
  { id: 'checks', label: 'Checks' },
  { id: 'polka', label: 'Polka dots' },
  { id: 'ombre', label: 'Ombré' },
  { id: 'aura', label: 'Aura' },
];

export const isStamp = (id) => STAMPS.some((s) => s.id === id) || is3D(id) || isGem(id);
export const isPattern = (id) => PATTERNS.some((s) => s.id === id);

const STAMP_BOX = 100; // stamps are drawn in a 100 x 100 box, radius 50

/** A new editable art item. Stamps start at radius r (local units); patterns cover the nail. */
export function makeArt(art, colour, x, y, r, rot = 0, top = 215) {
  if (isPattern(art)) {
    return { type: 'art', art, colour, top, x: CX, y: NH / 2, w: NW, h: NH, scale: 1, rot: 0, opacity: 1, clip: true, flip: false };
  }
  if (is3D(art)) colour = null; // clear gel unless tinted later
  if (isGem(art) && !colour) colour = '#e8e8f0';
  return { type: 'art', art, colour, x, y, w: STAMP_BOX, h: STAMP_BOX, scale: (r * 2) / STAMP_BOX, rot, opacity: 1, clip: true, flip: false };
}

// ---------------------------------------------------------------- stamps
function petal(g, cx, cy, rx, ry, ang, fill) {
  g.save();
  g.translate(cx, cy);
  g.rotate(ang);
  g.beginPath();
  g.ellipse(0, -ry, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.restore();
}

export function drawStamp(g, art, c) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (art) {
    case 'heart': {
      g.fillStyle = c;
      g.fill(heartPath(0, 4, 44));
      break;
    }
    case 'star': {
      g.fillStyle = c;
      g.fill(starPath(0, 2, 50));
      break;
    }
    case 'flower': {
      const shade = g.createRadialGradient(0, 0, 4, 0, 0, 50);
      shade.addColorStop(0, darken(c, 0.18));
      shade.addColorStop(0.55, c);
      shade.addColorStop(1, lighten(c, 0.12));
      for (let k = 0; k < 5; k++) petal(g, 0, 0, 16, 23, (k * Math.PI * 2) / 5, shade);
      g.beginPath();
      g.arc(0, 0, 11, 0, Math.PI * 2);
      g.fillStyle = isLight(c) ? '#e3a83a' : mix(c, '#fff1b8', 0.8);
      g.fill();
      break;
    }
    case 'daisy': {
      for (let k = 0; k < 12; k++) petal(g, 0, 0, 6.5, 21, (k * Math.PI * 2) / 12, c);
      g.beginPath();
      g.arc(0, 0, 11, 0, Math.PI * 2);
      g.fillStyle = '#f0c13d';
      g.fill();
      g.fillStyle = 'rgba(150, 90, 10, 0.45)';
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4, r = 3 + (k % 3) * 2.2;
        g.beginPath();
        g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.2, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case 'swirl': {
      g.strokeStyle = c;
      g.lineWidth = 7;
      g.beginPath();
      const turns = 2.3;
      for (let i = 0; i <= 120; i++) {
        const t = i / 120, th = t * turns * Math.PI * 2, r = 4 + 44 * t;
        const x = Math.cos(th) * r, y = Math.sin(th) * r;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      break;
    }
    case 'wave': {
      g.strokeStyle = c;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(-48, 0);
      g.bezierCurveTo(-36, -30, -14, -30, 0, 0);
      g.bezierCurveTo(14, 30, 36, 30, 48, 0);
      g.stroke();
      break;
    }
    case 'leaf': {
      g.beginPath();
      g.moveTo(0, 50);
      g.quadraticCurveTo(44, 4, 0, -50);
      g.quadraticCurveTo(-44, 4, 0, 50);
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = isLight(c) ? darken(c, 0.25) : lighten(c, 0.35);
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(0, 46);
      g.lineTo(0, -42);
      for (const y of [-22, -2, 18]) {
        g.moveTo(0, y + 8); g.lineTo(-13, y - 4);
        g.moveTo(0, y + 8); g.lineTo(13, y - 4);
      }
      g.stroke();
      break;
    }
    case 'sparkle': {
      g.beginPath();
      g.moveTo(0, -50);
      g.quadraticCurveTo(5, -5, 50, 0);
      g.quadraticCurveTo(5, 5, 0, 50);
      g.quadraticCurveTo(-5, 5, -50, 0);
      g.quadraticCurveTo(-5, -5, 0, -50);
      g.fillStyle = c;
      g.fill();
      break;
    }
    case 'butterfly': {
      const lo = lighten(c, 0.3);
      for (const s of [-1, 1]) {
        g.save(); g.translate(s * 21, -12); g.rotate(s * 0.45);
        g.beginPath(); g.ellipse(0, 0, 19, 25, 0, 0, Math.PI * 2); g.fillStyle = c; g.fill(); g.restore();
        g.save(); g.translate(s * 15, 18); g.rotate(-s * 0.35);
        g.beginPath(); g.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2); g.fillStyle = lo; g.fill(); g.restore();
      }
      g.fillStyle = darken(c, 0.45);
      g.beginPath(); g.ellipse(0, 4, 3.6, 26, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = darken(c, 0.45); g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(-6, -38, -14, -44); g.moveTo(0, -20); g.quadraticCurveTo(6, -38, 14, -44); g.stroke();
      break;
    }
    case 'bow': {
      const dk = darken(c, 0.2);
      g.fillStyle = dk;
      g.beginPath(); g.moveTo(-4, 4); g.lineTo(-24, 48); g.lineTo(-12, 44); g.lineTo(-4, 50); g.lineTo(2, 6); g.fill();
      g.beginPath(); g.moveTo(4, 4); g.lineTo(24, 48); g.lineTo(12, 44); g.lineTo(4, 50); g.lineTo(-2, 6); g.fill();
      g.fillStyle = c;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(s * 18, -30, s * 52, -26, s * 48, 0);
        g.bezierCurveTo(s * 46, 20, s * 18, 18, 0, 0);
        g.fill();
      }
      g.beginPath(); g.ellipse(0, 0, 9, 10, 0, 0, Math.PI * 2); g.fillStyle = dk; g.fill();
      break;
    }
  }
}

// ---------------------------------------------------------------- patterns (raster textures)
const W = NW * RES, H = NH * RES;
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

function pattern(art, c, top) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const rand = rng(art.length * 97 + 13);
  const x0 = (CX - HALF) * RES, x1 = (CX + HALF) * RES, y0 = top * RES, y1 = BASE_Y * RES;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (art) {
    case 'marble': {
      g.fillStyle = mix('#f8f6f3', c, 0.06);
      g.fillRect(0, 0, W, H);
      for (let v = 0; v < 9; v++) {
        let x = x0 + rand() * (x1 - x0), y = y0 - 40;
        const pts = [[x, y]];
        while (y < y1 + 40) {
          x += (rand() - 0.5) * 70; y += 30 + rand() * 50;
          pts.push([x, y]);
        }
        const main = v < 5;
        for (const [lw, a] of main ? [[16, 0.08], [6, 0.25], [2, 0.6]] : [[5, 0.1], [1.2, 0.45]]) {
          g.strokeStyle = main ? mix(c, '#000', 0.15) : c;
          g.globalAlpha = a;
          g.lineWidth = lw * (0.6 + rand() * 0.8);
          g.beginPath();
          g.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
      break;
    }
    case 'swirls': {
      const cols = [c, mix(c, '#ffffff', 0.55), darken(c, 0.25)];
      for (let k = 0; k < 6; k++) {
        g.strokeStyle = cols[k % 3];
        g.lineWidth = 14 + rand() * 16;
        const xs = x0 + (k / 6) * (x1 - x0) * 1.2 - 40;
        g.beginPath();
        g.moveTo(xs, y0 - 60);
        g.bezierCurveTo(xs + 160 * (rand() - 0.3), y0 + (y1 - y0) * 0.3, xs - 160 * rand(), y0 + (y1 - y0) * 0.6, xs + 80 * (rand() - 0.5), y1 + 60);
        g.stroke();
      }
      break;
    }
    case 'leopard': {
      const ring = mix('#1f140e', c, 0.15);
      for (let k = 0; k < 70; k++) {
        const x = rand() * W, y = rand() * H, r = 12 + rand() * 16;
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(x, y, r, r * (0.7 + rand() * 0.3), rand() * 3, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = ring;
        g.lineWidth = 5 + rand() * 4;
        for (let a = rand() * 6, n = 0; n < 3; n++, a += 2.1) {
          g.beginPath();
          g.ellipse(x, y, r + 4, (r + 4) * 0.85, 0, a, a + 1.2 + rand() * 0.5);
          g.stroke();
        }
      }
      break;
    }
    case 'tortoise': {
      g.fillStyle = mix('#c9862f', c, 0.3);
      g.fillRect(0, 0, W, H);
      for (let k = 0; k < 60; k++) {
        const x = rand() * W, y = rand() * H, r = 18 + rand() * 50;
        const dark = rand() < 0.6;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, dark ? 'rgba(48, 22, 8, 0.85)' : 'rgba(120, 60, 18, 0.6)');
        grad.addColorStop(1, 'rgba(48, 22, 8, 0)');
        g.fillStyle = grad;
        g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rand() * 0.5), rand() * 3, 0, Math.PI * 2); g.fill();
      }
      break;
    }
    case 'zebra': {
      g.fillStyle = c;
      for (let y = y0 - 40; y < y1 + 40; y += 34 + rand() * 22) {
        const fromLeft = rand() < 0.5;
        const len = (x1 - x0) * (0.5 + rand() * 0.6);
        const xa = fromLeft ? x0 - 20 : x1 + 20, xb = fromLeft ? xa + len : xa - len;
        const th = 9 + rand() * 9, bend = (rand() - 0.5) * 50;
        g.beginPath();
        g.moveTo(xa, y - th);
        g.quadraticCurveTo((xa + xb) / 2, y - th + bend, xb, y);
        g.quadraticCurveTo((xa + xb) / 2, y + th + bend, xa, y + th);
        g.fill();
      }
      break;
    }
    case 'checks': {
      const s = 34;
      g.fillStyle = c;
      for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) if (((x + y) / s) % 2 === 0) g.fillRect(x, y, s, s);
      break;
    }
    case 'polka': {
      g.fillStyle = c;
      const s = 44;
      for (let y = 0, row = 0; y < H + s; y += s, row++) {
        for (let x = (row % 2) * (s / 2); x < W + s; x += s) {
          g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
        }
      }
      break;
    }
    case 'ombre': {
      const grad = g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, c);
      grad.addColorStop(0.3, c);
      grad.addColorStop(0.85, mix(c, '#ffffff', 0.4).replace(/^#/, '#') + '00');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      g.fillStyle = c;
      g.fillRect(0, 0, W, y0 + 1);
      break;
    }
    case 'aura': {
      const cx = (x0 + x1) / 2, cy = y0 + (y1 - y0) * 0.55, r = (x1 - x0) * 0.75;
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, c);
      grad.addColorStop(0.4, c + 'cc');
      grad.addColorStop(1, c + '00');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      break;
    }
  }
  return cv;
}

function patternCanvas(art, c, top) {
  const key = art + c + top;
  if (cache.has(key)) return cache.get(key);
  const cv = pattern(art, c, top);
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  cache.set(key, cv);
  return cv;
}

/** Draws an art item's content in item space (centred at 0,0; box w x h). */
export function drawArtContent(g, it) {
  if (isPattern(it.art)) {
    g.drawImage(patternCanvas(it.art, it.colour, it.top ?? 215), -it.w / 2, -it.h / 2, it.w, it.h);
  } else if (is3D(it.art)) {
    draw3DGel(g, it);
  } else if (isGem(it.art)) {
    drawGem(g, it);
  } else if (it.art === 'text') {
    drawText(g, it);
  } else {
    drawStamp(g, it.art, it.colour);
  }
}

// ---------------------------------------------------------------- clear 3D gel
// Raised clear (or tinted jelly) gel: it shows the nail through it, casts a small shadow,
// darkens at the rim and catches a bright highlight. Light comes from the top left of the
// nail, so highlights stay put when a piece is rotated.
export const GEL3D = [
  { id: 'g3drop', label: 'Droplet' },
  { id: 'g3drops', label: 'Droplets' },
  { id: 'g3drip', label: 'Drip' },
  { id: 'g3bubbles', label: 'Bubbles' },
  { id: 'g3line', label: 'Raised line' },
  { id: 'g3swirl', label: 'Raised swirl' },
  { id: 'g3heart', label: '3D heart' },
  { id: 'g3flower', label: '3D flower' },
];
export const is3D = (id) => GEL3D.some((s) => s.id === id);

// Each piece is a list of blobs (filled shapes) or beads (stroked raised lines).
function gelParts(art) {
  const blob = (path, r) => ({ path, r });
  const circle = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, Math.PI * 2); return blob(p, r); };
  switch (art) {
    case 'g3drop': { const p = new Path2D(); p.ellipse(0, 2, 40, 37, 0, 0, Math.PI * 2); return [blob(p, 40)]; }
    case 'g3drops': return [circle(-16, -14, 22), circle(20, 4, 15), circle(-6, 26, 11), circle(26, -28, 8), circle(-30, 14, 6)];
    case 'g3bubbles': return [[-28, -30, 9], [6, -36, 6], [30, -14, 11], [-10, -6, 14], [20, 22, 7], [-30, 22, 8], [2, 36, 10], [36, 38, 5]].map(([x, y, r]) => circle(x, y, r));
    case 'g3drip': {
      const p = new Path2D();
      p.moveTo(0, -50);
      p.bezierCurveTo(8, -26, 30, -2, 30, 20);
      p.arc(0, 20, 30, 0, Math.PI);
      p.bezierCurveTo(-30, -2, -8, -26, 0, -50);
      return [blob(p, 30)];
    }
    case 'g3heart': return [blob(heartPath(0, 4, 42), 40)];
    case 'g3flower': {
      const parts = [];
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
        const p = new Path2D();
        p.ellipse(Math.cos(a) * 24, Math.sin(a) * 24, 20, 14, a, 0, Math.PI * 2);
        parts.push(blob(p, 18));
      }
      parts.push(circle(0, 0, 11));
      return parts;
    }
    case 'g3line': {
      const p = new Path2D();
      p.moveTo(-46, 10);
      p.bezierCurveTo(-24, -26, 4, 30, 46, -8);
      return [{ path: p, bead: 9 }];
    }
    case 'g3swirl': {
      const p = new Path2D();
      for (let i = 0; i <= 120; i++) {
        const t = i / 120, th = t * 2.2 * Math.PI * 2, r = 5 + 41 * t;
        const x = Math.cos(th) * r, y = Math.sin(th) * r;
        i ? p.lineTo(x, y) : p.moveTo(x, y);
      }
      return [{ path: p, bead: 8 }];
    }
  }
  return [];
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function draw3DGel(g, it) {
  const tint = it.colour || null;
  const rot = it.rot || 0;
  // light direction in item space (fixed to the nail: top left)
  const lx = Math.cos(-rot) * -1 - Math.sin(-rot) * -1, ly = Math.sin(-rot) * -1 + Math.cos(-rot) * -1;
  const L = { x: lx / Math.SQRT2, y: ly / Math.SQRT2 };
  const parts = gelParts(it.art);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // 1. contact shadow, offset away from the light
  for (const p of parts) {
    g.save();
    g.translate(-L.x * 4, -L.y * 5);
    if (p.bead) { g.strokeStyle = 'rgba(60, 30, 30, 0.16)'; g.lineWidth = p.bead * 2.4; g.stroke(p.path); }
    else { g.fillStyle = 'rgba(60, 30, 30, 0.16)'; g.fill(p.path); }
    g.restore();
  }
  for (const p of parts) {
    const R = p.bead ? p.bead : p.r;
    if (p.bead) {
      // 2. raised line: body, rim, then a thin highlight ridge
      g.strokeStyle = tint ? rgba(tint, 0.42) : 'rgba(255, 255, 255, 0.16)';
      g.lineWidth = p.bead * 2;
      g.stroke(p.path);
      g.save();
      g.translate(-L.x * 4, -L.y * 4);
      g.strokeStyle = 'rgba(80, 50, 50, 0.16)';
      g.lineWidth = p.bead * 0.6;
      g.stroke(p.path);
      g.restore();
      g.save();
      g.translate(L.x * p.bead * 0.45, L.y * p.bead * 0.45);
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      g.lineWidth = Math.max(1.4, p.bead * 0.38);
      g.stroke(p.path);
      g.restore();
      continue;
    }
    g.save();
    g.clip(p.path);
    // 2. body: clear dome, a little brighter at the centre, darker towards the rim
    const box = R * 1.6;
    const body = g.createRadialGradient(L.x * R * 0.25, L.y * R * 0.25, R * 0.1, 0, 0, box);
    body.addColorStop(0, tint ? rgba(tint, 0.18) : 'rgba(255, 255, 255, 0.10)');
    body.addColorStop(0.55, tint ? rgba(tint, 0.38) : 'rgba(255, 255, 255, 0.04)');
    body.addColorStop(1, tint ? rgba(tint, 0.6) : 'rgba(60, 35, 35, 0.22)');
    g.fillStyle = body;
    g.fillRect(-120, -120, 240, 240);
    // 3. caustic: light focused through the drop onto the far side
    const caus = g.createRadialGradient(-L.x * R * 0.45, -L.y * R * 0.45, 0, -L.x * R * 0.45, -L.y * R * 0.45, R * 0.6);
    caus.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    caus.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = caus;
    g.fillRect(-120, -120, 240, 240);
    g.restore();
    // 4. rim
    g.strokeStyle = 'rgba(70, 40, 40, 0.28)';
    g.lineWidth = Math.max(1, R * 0.06);
    g.stroke(p.path);
    // 5. specular highlight towards the light
    g.save();
    g.clip(p.path);
    g.beginPath();
    g.ellipse(L.x * R * 0.42, L.y * R * 0.42, R * 0.26, R * 0.14, Math.atan2(L.y, L.x) + Math.PI / 2, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.92)';
    g.fill();
    g.beginPath();
    g.arc(L.x * R * 0.12, L.y * R * 0.62, R * 0.06, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.8)';
    g.fill();
    g.restore();
  }
}

// ---------------------------------------------------------------- gems, charms and text
export const GEMS = [
  { id: 'rhinestone', label: 'Rhinestone' },
  { id: 'pearl', label: 'Pearl' },
  { id: 'stud', label: 'Stud' },
  { id: 'gemline', label: 'Gem line' },
  { id: 'charmheart', label: 'Heart charm' },
  { id: 'charmbow', label: 'Bow charm' },
  { id: 'charmstar', label: 'Star charm' },
  { id: 'sparkle4', label: 'Chrome sparkle' },
  { id: 'starburst', label: 'Starburst' },
  { id: 'foil', label: 'Foil flakes' },
];
export const isGem = (id) => GEMS.some((s) => s.id === id);
export const FONTS = [
  { id: 'script', label: 'Script', css: '"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive' },
  { id: 'serif', label: 'Serif', css: '"Cormorant Garamond", "Playfair Display", Georgia, serif' },
  { id: 'sans', label: 'Bold', css: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif' },
];

// light from the top left of the nail, whatever the piece's rotation
function lightDir(it) {
  const r = -(it.rot || 0);
  const x = -Math.cos(r) + Math.sin(r), y = -Math.sin(r) - Math.cos(r);
  return { x: x / Math.SQRT2, y: y / Math.SQRT2 };
}
function metal(g, L, r, c) {
  const grad = g.createLinearGradient(L.x * r, L.y * r, -L.x * r, -L.y * r);
  grad.addColorStop(0, lighten(c, 0.85));
  grad.addColorStop(0.35, lighten(c, 0.25));
  grad.addColorStop(0.6, darken(c, 0.35));
  grad.addColorStop(1, lighten(c, 0.15));
  return grad;
}
function shadow(g, L, draw) {
  g.save();
  g.translate(-L.x * 4, -L.y * 5);
  g.fillStyle = 'rgba(50, 25, 25, 0.22)';
  draw();
  g.fill();
  g.restore();
}

export function drawGem(g, it) {
  const c = it.colour || '#e8e8f0';
  const L = lightDir(it);
  switch (it.art) {
    case 'rhinestone': {
      const r = 42;
      const oct = () => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
      shadow(g, L, oct);
      oct();
      g.fillStyle = darken(c, 0.25);
      g.fill();
      // facets
      for (let k = 0; k < 8; k++) {
        const a1 = (k * Math.PI) / 4 + Math.PI / 8, a2 = a1 + Math.PI / 4;
        const lit = 0.5 + 0.5 * Math.cos((a1 + Math.PI / 8) - Math.atan2(L.y, L.x));
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        g.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
        g.closePath();
        g.fillStyle = lit > 0.5 ? lighten(c, 0.2 + lit * 0.5) : darken(c, (1 - lit) * 0.45);
        g.fill();
      }
      g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); } g.closePath();
      g.fillStyle = lighten(c, 0.35); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5; g.stroke();
      // sparkle glint
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath(); g.arc(L.x * 18, L.y * 18, 6, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'pearl': {
      const r = 42;
      shadow(g, L, () => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); });
      const grad = g.createRadialGradient(L.x * 16, L.y * 16, 2, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, mix('#f7f2ea', c, 0.25));
      grad.addColorStop(1, darken(mix('#e9dfd2', c, 0.3), 0.15));
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = grad; g.fill();
      g.beginPath(); g.ellipse(L.x * 18, L.y * 18, 10, 6, Math.atan2(L.y, L.x) + Math.PI / 2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
      break;
    }
    case 'stud': {
      const r = 40;
      shadow(g, L, () => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); });
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = metal(g, L, r, c); g.fill();
      g.beginPath(); g.ellipse(L.x * 15, L.y * 15, 11, 7, Math.atan2(L.y, L.x) + Math.PI / 2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
      break;
    }
    case 'sparkle4':
    case 'starburst': {
      // chrome 4-point sparkle; the starburst adds thin diagonal rays and a chrome ball in the middle
      const pts = it.art === 'sparkle4' ? 4 : 8;
      const spark = () => {
        g.beginPath();
        for (let k = 0; k < pts * 2; k++) {
          const a = (k * Math.PI) / pts - Math.PI / 2;
          const long = k % 2 === 0;
          const rr = long ? (it.art === 'starburst' && k % 4 === 2 ? 30 : 48) : (it.art === 'sparkle4' ? 9 : 6);
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
      };
      shadow(g, L, spark);
      spark();
      g.fillStyle = metal(g, L, 48, c);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.5; g.stroke();
      if (it.art === 'starburst') {
        g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fillStyle = metal(g, L, 11, c); g.fill();
        g.beginPath(); g.arc(L.x * 4, L.y * 4, 3.5, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
      }
      break;
    }
    case 'gemline': {
      for (let k = -2; k <= 2; k++) {
        g.save(); g.translate(k * 19, 0); g.scale(0.22, 0.22);
        drawGem(g, { ...it, art: 'rhinestone' });
        g.restore();
      }
      break;
    }
    case 'charmheart':
    case 'charmstar':
    case 'charmbow': {
      const path = it.art === 'charmheart' ? heartPath(0, 4, 40) : it.art === 'charmstar' ? starPath(0, 2, 48) : null;
      if (path) {
        g.save(); g.translate(-L.x * 4, -L.y * 5); g.fillStyle = 'rgba(50,25,25,0.22)'; g.fill(path); g.restore();
        g.fillStyle = metal(g, L, 46, c); g.fill(path);
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.stroke(path);
      } else {
        g.save(); g.translate(-L.x * 4, -L.y * 5); g.globalAlpha = 0.25; drawStamp(g, 'bow', '#3a2020'); g.restore();
        g.save();
        drawStamp(g, 'bow', c);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = metal(g, L, 46, c);
        g.fillRect(-60, -60, 120, 120);
        g.restore();
      }
      g.beginPath(); g.ellipse(L.x * 16, L.y * 16, 8, 4, Math.atan2(L.y, L.x) + Math.PI / 2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
      break;
    }
    case 'foil': {
      let s = 9;
      const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let k = 0; k < 16; k++) {
        const x = (rand() - 0.5) * 80, y = (rand() - 0.5) * 80, r = 5 + rand() * 12;
        g.beginPath();
        for (let j = 0; j < 5; j++) { const a = j * 1.3 + rand(); g.lineTo(x + Math.cos(a) * r * (0.5 + rand()), y + Math.sin(a) * r * (0.5 + rand())); }
        g.closePath();
        g.fillStyle = rand() < 0.5 ? lighten(c, 0.5) : darken(c, 0.15);
        g.fill();
      }
      break;
    }
  }
}

export function measureText(text, font) {
  const g = document.createElement('canvas').getContext('2d');
  g.font = `600 40px ${(FONTS.find((f) => f.id === font) || FONTS[0]).css}`;
  return Math.max(30, g.measureText(text || ' ').width + 10);
}
export function drawText(g, it) {
  g.font = `600 40px ${(FONTS.find((f) => f.id === it.font) || FONTS[0]).css}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = it.colour || '#111111';
  g.fillText(it.text || '', 0, 2);
}
export function makeText(text, font, colour, x, y) {
  const w = measureText(text, font);
  return { type: 'art', art: 'text', text, font, colour, x, y, w, h: 60, scale: 1.1, rot: 0, opacity: 1, clip: true, flip: false };
}
