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
  { id: 'cherries', label: 'Cherries' },
  { id: 'strawberry', label: 'Strawberry' },
  { id: 'lemon', label: 'Lemon' },
  { id: 'orange', label: 'Orange' },
  { id: 'blueberries', label: 'Blueberries' },
  { id: 'tulip', label: 'Tulip' },
  { id: 'rose', label: 'Rose' },
  { id: 'smiley', label: 'Smiley' },
  { id: 'starfish', label: 'Starfish' },
  { id: 'shell', label: 'Shell' },
  { id: 'flame', label: 'Flame' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'ladybug', label: 'Ladybird' },
  { id: 'bee', label: 'Bee' },
  { id: 'egg', label: 'Fried egg' },
  { id: 'eightball', label: '8-ball' },
  { id: 'staroutline', label: 'Star outline' },
  { id: 'heartoutline', label: 'Heart outline' },
];
// motifs that have their own natural colour when first placed
export const STAMP_DEFAULT = { cherries: '#c71f2d', strawberry: '#d8283a', lemon: '#f2d34a', orange: '#f08a24', blueberries: '#2e4fae', smiley: '#f7d33a', starfish: '#f0a35e', shell: '#f3c9c0', flame: '#d6262e', cloud: '#ffffff', ladybug: '#d8283a', bee: '#f5c430', egg: '#f6b02a', eightball: '#1c1c1c', tulip: '#e8466a', rose: '#c8203a' };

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
  { id: 'cow', label: 'Cow' },
  { id: 'tiger', label: 'Tiger' },
  { id: 'cheetah', label: 'Cheetah' },
  { id: 'dalmatian', label: 'Dalmatian' },
  { id: 'snake', label: 'Snakeskin' },
  { id: 'croc', label: 'Croc' },
  { id: 'giraffe', label: 'Giraffe' },
  { id: 'gingham', label: 'Gingham' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'waves', label: 'Retro waves' },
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
function berry(g, x, y, rr, c) {
  const gr = g.createRadialGradient(x - rr * 0.35, y - rr * 0.4, rr * 0.1, x, y, rr * 1.1);
  gr.addColorStop(0, lighten(c, 0.35)); gr.addColorStop(0.5, c); gr.addColorStop(1, darken(c, 0.3));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(x - rr * 0.4, y - rr * 0.4, rr * 0.22, rr * 0.14, -0.6, 0, Math.PI * 2); g.fill();
}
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

    case 'cherries': {
      g.strokeStyle = '#4d7a2c'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(4, -40); g.quadraticCurveTo(-6, -10, -17, 12); g.stroke();
      g.beginPath(); g.moveTo(4, -40); g.quadraticCurveTo(14, -8, 17, 16); g.stroke();
      g.save(); g.translate(6, -40); g.rotate(-0.45); g.beginPath(); g.ellipse(11, 0, 12, 5, 0, 0, Math.PI * 2); g.fillStyle = '#5f9a3a'; g.fill(); g.restore();
      for (const [x, y] of [[-17, 24], [17, 28]]) berry(g, x, y, 15, c);
      break;
    }
    case 'strawberry': {
      const body = new Path2D();
      body.moveTo(0, 44); body.bezierCurveTo(-32, 20, -36, -14, -20, -22); body.bezierCurveTo(-8, -30, 8, -30, 20, -22); body.bezierCurveTo(36, -14, 32, 20, 0, 44); body.closePath();
      const gr = g.createLinearGradient(-20, -24, 20, 40); gr.addColorStop(0, lighten(c, 0.25)); gr.addColorStop(1, darken(c, 0.2));
      g.fillStyle = gr; g.fill(body);
      g.fillStyle = '#f6e08a';
      for (let y = -12; y < 36; y += 10) for (let x = -24 + ((y / 10) % 2) * 5; x <= 24; x += 11) if (g.isPointInPath(body, x, y)) { g.beginPath(); g.ellipse(x, y, 1.6, 2.6, 0, 0, Math.PI * 2); g.fill(); }
      for (const a of [-1.3, -0.65, 0, 0.65, 1.3]) petal(g, 0, -24, 5, 11, a, '#4f8f34');
      break;
    }
    case 'lemon':
    case 'orange': {
      g.beginPath(); g.arc(0, 0, 42, 0, Math.PI * 2); g.fillStyle = darken(c, 0.08); g.fill();
      g.beginPath(); g.arc(0, 0, 37, 0, Math.PI * 2); g.fillStyle = mix(c, '#ffffff', 0.78); g.fill();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        g.beginPath(); g.moveTo(Math.cos(a + 0.35) * 4, Math.sin(a + 0.35) * 4);
        g.arc(0, 0, 33, a + 0.07, a + (Math.PI * 2) / 9 - 0.07); g.closePath();
        g.fillStyle = mix(c, '#ffffff', 0.22); g.fill();
      }
      break;
    }
    case 'blueberries': {
      g.save(); g.translate(18, -30); g.rotate(0.5); g.beginPath(); g.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2); g.fillStyle = '#5f9a3a'; g.fill(); g.restore();
      for (const [x, y] of [[0, -14], [-16, 10], [16, 14]]) {
        berry(g, x, y, 16, c);
        g.fillStyle = darken(c, 0.45); g.fill(starPath(x, y - 3, 5));
      }
      break;
    }
    case 'smiley': {
      g.beginPath(); g.arc(0, 0, 42, 0, Math.PI * 2); g.fillStyle = c; g.fill();
      g.strokeStyle = darken(c, 0.25); g.lineWidth = 2; g.stroke();
      g.fillStyle = '#1c1c1c';
      for (const x of [-14, 14]) { g.beginPath(); g.ellipse(x, -10, 4.5, 8, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = '#1c1c1c'; g.lineWidth = 5; g.beginPath(); g.arc(0, 2, 23, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke();
      break;
    }
    case 'starfish': {
      const p = new Path2D();
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? 17 : 48;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr + 4;
        if (!k) p.moveTo(x, y); else if (k % 2) p.lineTo(x, y); else { const am = a - Math.PI / 10; p.quadraticCurveTo(Math.cos(am) * 30, Math.sin(am) * 30 + 4, x, y); }
      }
      const gr = g.createRadialGradient(-6, -4, 4, 0, 4, 50); gr.addColorStop(0, lighten(c, 0.3)); gr.addColorStop(1, darken(c, 0.15));
      g.fillStyle = gr; g.fill(p);
      g.fillStyle = isLight(c) ? darken(c, 0.15) : lighten(c, 0.35);
      for (let k = 0; k < 5; k++) for (let d = 10; d < 40; d += 9) { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d + 4, 2.2, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'shell': {
      const tops = [];
      for (let k = 0; k <= 8; k++) { const a = Math.PI + (k / 8) * Math.PI; tops.push([Math.cos(a) * 44, Math.sin(a) * 44 + 8]); }
      const p = new Path2D(); p.moveTo(0, 40); p.lineTo(tops[0][0], tops[0][1]);
      for (let k = 1; k < tops.length; k++) { const [xa, ya] = tops[k - 1], [xb, yb] = tops[k]; p.quadraticCurveTo((xa + xb) / 2 * 1.12, (ya + yb) / 2 * 1.12 - 2, xb, yb); }
      p.closePath();
      const gr = g.createLinearGradient(0, -40, 0, 40); gr.addColorStop(0, lighten(c, 0.35)); gr.addColorStop(1, darken(c, 0.12));
      g.fillStyle = gr; g.fill(p);
      g.strokeStyle = darken(c, 0.22); g.lineWidth = 2;
      for (const [x, y] of tops.slice(1, -1)) { g.beginPath(); g.moveTo(0, 38); g.lineTo(x * 0.96, y * 0.96); g.stroke(); }
      g.beginPath(); g.moveTo(-12, 40); g.lineTo(12, 40); g.lineTo(6, 48); g.lineTo(-6, 48); g.closePath(); g.fillStyle = darken(c, 0.1); g.fill();
      break;
    }
    case 'flame': {
      const p = new Path2D();
      p.moveTo(-26, 48); p.bezierCurveTo(-42, 12, -22, -10, -26, -46); p.bezierCurveTo(-8, -22, -6, -8, -2, -10);
      p.bezierCurveTo(-4, -32, 6, -42, 4, -54); p.bezierCurveTo(20, -32, 16, -16, 16, -12); p.bezierCurveTo(22, -24, 30, -28, 32, -36);
      p.bezierCurveTo(42, -6, 40, 26, 24, 48); p.closePath();
      g.fillStyle = c; g.fill(p);
      g.save(); g.translate(0, 18); g.scale(0.5, 0.55); g.fillStyle = lighten(c, 0.45); g.fill(p); g.restore();
      break;
    }
    case 'cloud': {
      const blobs = [[-18, 6, 17], [2, -8, 21], [22, 4, 17], [-32, 16, 12], [34, 16, 12], [0, 14, 18]];
      g.fillStyle = 'rgba(60, 80, 110, 0.14)';
      for (const [x, y, rr] of blobs) { g.beginPath(); g.arc(x + 2, y + 4, rr, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = c;
      for (const [x, y, rr] of blobs) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'ladybug': {
      g.beginPath(); g.arc(0, -28, 13, 0, Math.PI * 2); g.fillStyle = '#1b1b1b'; g.fill();
      berry(g, 0, 6, 31, c);
      g.strokeStyle = '#1b1b1b'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 36); g.stroke();
      g.fillStyle = '#1b1b1b';
      for (const [x, y, rr] of [[-14, -6, 6], [14, -6, 6], [-15, 16, 5], [15, 16, 5], [-6, 30, 3.5], [6, 30, 3.5]]) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#fff'; for (const x of [-5, 5]) { g.beginPath(); g.arc(x, -31, 2.2, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'bee': {
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.strokeStyle = 'rgba(60,60,60,0.6)'; g.lineWidth = 1.5;
      for (const [x, a] of [[-6, -0.5], [10, 0.4]]) { g.beginPath(); g.ellipse(x, -18, 11, 17, a, 0, Math.PI * 2); g.fill(); g.stroke(); }
      g.save(); g.beginPath(); g.ellipse(4, 8, 28, 19, 0, 0, Math.PI * 2); g.fillStyle = c; g.fill(); g.clip();
      g.fillStyle = '#1b1b1b'; for (const x of [-6, 12]) g.fillRect(x, -20, 8, 50); g.restore();
      g.beginPath(); g.arc(-26, 8, 11, 0, Math.PI * 2); g.fillStyle = '#1b1b1b'; g.fill();
      g.beginPath(); g.moveTo(31, 4); g.lineTo(40, 9); g.lineTo(31, 13); g.fill();
      break;
    }
    case 'egg': {
      const p = new Path2D();
      const pts = [];
      for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; const rr = 38 + Math.sin(k * 2.3) * 6; pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.92]); }
      pts.forEach(([x, y], k) => { const [nx, ny] = pts[(k + 1) % pts.length]; const mx = (x + nx) / 2, my = (y + ny) / 2; if (!k) p.moveTo(mx, my); else p.quadraticCurveTo(x, y, mx, my); });
      p.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.save(); g.translate(2, 3); g.fill(p); g.restore();
      g.fillStyle = '#fdfbf6'; g.fill(p);
      berry(g, 4, 2, 16, c);
      break;
    }
    case 'eightball': {
      berry(g, 0, 0, 42, c);
      g.beginPath(); g.arc(-2, -6, 17, 0, Math.PI * 2); g.fillStyle = '#fbfbfb'; g.fill();
      g.fillStyle = '#111'; g.font = '700 22px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('8', -2, -5);
      break;
    }
    case 'tulip': {
      g.strokeStyle = '#4f8f34'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 48); g.quadraticCurveTo(-2, 22, 0, 2); g.stroke();
      g.save(); g.translate(2, 30); g.rotate(0.6); g.beginPath(); g.ellipse(9, 0, 13, 5, 0, 0, Math.PI * 2); g.fillStyle = '#5f9a3a'; g.fill(); g.restore();
      petal(g, 0, 6, 12, 22, -0.32, darken(c, 0.12));
      petal(g, 0, 6, 12, 22, 0.32, darken(c, 0.12));
      petal(g, 0, 6, 11, 24, 0, lighten(c, 0.12));
      g.beginPath(); g.ellipse(0, -4, 15, 11, 0, 0, Math.PI); g.fillStyle = c; g.fill();
      break;
    }
    case 'rose': {
      for (const [x, a] of [[-22, 2.6], [22, 0.55]]) { g.save(); g.translate(x * 0.9, 24); g.rotate(a); g.beginPath(); g.ellipse(10, 0, 13, 6, 0, 0, Math.PI * 2); g.fillStyle = '#4f8f34'; g.fill(); g.restore(); }
      g.beginPath(); g.arc(0, 0, 31, 0, Math.PI * 2); g.fillStyle = c; g.fill();
      g.strokeStyle = darken(c, 0.32); g.lineWidth = 3;
      for (let k = 0; k < 4; k++) { const rr = 26 - k * 6.5, a0 = k * 1.9; g.beginPath(); g.arc(k % 2 ? 2 : -2, k % 2 ? -1 : 1, rr, a0, a0 + 4.2); g.stroke(); }
      break;
    }
    case 'staroutline': {
      g.strokeStyle = c; g.lineWidth = 7; g.stroke(starPath(0, 2, 46));
      break;
    }
    case 'heartoutline': {
      g.strokeStyle = c; g.lineWidth = 7; g.stroke(heartPath(0, 4, 42));
      break;
    }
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

// ---- shapes for natural-looking prints (all in raster units)
// a smooth, wobbly closed blob
function blob(g, x, y, rx, ry, rand, n = 9, wobble = 0.35, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rot, q = 1 - wobble / 2 + rand() * wobble;
    pts.push([x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q]);
  }
  g.beginPath();
  pts.forEach(([px, py], i) => {
    const [nx, ny] = pts[(i + 1) % n];
    const mx = (px + nx) / 2, my = (py + ny) / 2;
    if (!i) g.moveTo(mx, my); else g.quadraticCurveTo(px, py, mx, my);
  });
  g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
  g.closePath();
}
// a filled stroke along points whose width swells and tapers (w(t) gives the half-width, t from 0 to 1)
function taper(g, pts, w) {
  const L = [], Rr = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(by - ay), ny = bx - ax; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const hw = w(i / (pts.length - 1));
    L.push([x + nx * hw, y + ny * hw]); Rr.push([x - nx * hw, y - ny * hw]);
  }
  const all = [...L, ...Rr.reverse()];
  g.beginPath();
  g.moveTo(all[0][0], all[0][1]);
  for (let i = 1; i < all.length; i++) g.lineTo(all[i][0], all[i][1]);
  g.closePath();
  g.fill();
}
// points spread evenly with jitter (no clumps), covering the nail and a little past it
function spread(rand, x0, y0, x1, y1, cell, jitter = 0.8) {
  const out = [];
  for (let y = y0 - cell / 2, row = 0; y < y1 + cell; y += cell * 0.87, row++) {
    for (let x = x0 - cell / 2 + (row % 2) * cell / 2; x < x1 + cell; x += cell) out.push([x + (rand() - 0.5) * cell * jitter, y + (rand() - 0.5) * cell * jitter]);
  }
  return out;
}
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
      // rosettes: a soft darker centre inside 2-4 broken, uneven dark marks; a few solid dots between
      const ink = mix('#1f140e', c, 0.12);
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 66)) {
        if (rand() < 0.18) { g.fillStyle = ink; blob(g, x, y, 5 + rand() * 6, 4 + rand() * 5, rand, 6, 0.6, rand() * 6); g.fill(); continue; }
        const rx = 15 + rand() * 11, ry = rx * (0.7 + rand() * 0.25), rot = rand() * Math.PI;
        g.fillStyle = c; g.globalAlpha = 0.8; blob(g, x, y, rx, ry, rand, 8, 0.4, rot); g.fill(); g.globalAlpha = 1;
        g.fillStyle = ink;
        const n = 2 + Math.floor(rand() * 3);
        let a = rand() * Math.PI * 2;
        for (let k = 0; k < n; k++) {
          const span = (Math.PI * 2 / n) * (0.45 + rand() * 0.35);
          const pts = [];
          for (let t = 0; t <= 8; t++) { const aa = a + (t / 8) * span; const rr = 1.18 + (rand() - 0.5) * 0.1; pts.push([x + Math.cos(aa) * rx * rr, y + Math.sin(aa) * ry * rr]); }
          const th = 3 + rand() * 4;
          taper(g, pts, (t) => th * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) + 1);
          a += (Math.PI * 2) / n + (rand() - 0.5) * 0.4;
        }
      }
      break;
    }
    case 'tortoise': {
      // amber jelly with soft brown clouds, darker cores and a few fine flecks, layered for depth
      const amber = mix('#c9862f', c, 0.3);
      const bg = g.createLinearGradient(0, y0, 0, y1);
      bg.addColorStop(0, lighten(amber, 0.12)); bg.addColorStop(1, darken(amber, 0.08));
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const pts = spread(rand, x0, y0, x1, y1, 70, 1);
      for (const [x, y] of pts) {
        const r1 = 22 + rand() * 34;
        const grad = g.createRadialGradient(x, y, 0, x, y, r1);
        grad.addColorStop(0, 'rgba(92, 44, 14, 0.75)'); grad.addColorStop(0.7, 'rgba(92, 44, 14, 0.35)'); grad.addColorStop(1, 'rgba(92, 44, 14, 0)');
        g.fillStyle = grad; blob(g, x, y, r1, r1 * (0.6 + rand() * 0.4), rand, 8, 0.5, rand() * 6); g.fill();
      }
      for (const [x, y] of pts) {
        if (rand() < 0.45) continue;
        g.fillStyle = 'rgba(38, 16, 6, 0.75)';
        blob(g, x + (rand() - 0.5) * 14, y + (rand() - 0.5) * 14, 6 + rand() * 10, 5 + rand() * 8, rand, 7, 0.6, rand() * 6); g.fill();
      }
      g.fillStyle = 'rgba(255, 214, 140, 0.35)';
      for (let k = 0; k < 10; k++) { blob(g, x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 10 + rand() * 14, 6 + rand() * 9, rand, 7, 0.5, rand() * 6); g.fill(); }
      break;
    }
    case 'zebra': {
      // flowing stripes that sweep across on a slight diagonal, swell in the middle, taper to points and sometimes fork
      g.fillStyle = c;
      const width = x1 - x0;
      let y = y0 - 50;
      let side = rand() < 0.5 ? -1 : 1;
      while (y < y1 + 60) {
        const full = rand() < 0.45;
        const len = full ? width * 1.25 : width * (0.55 + rand() * 0.35);
        const xa = side < 0 ? x0 - 30 : x1 + 30;
        const slope = 0.18 + rand() * 0.25, wav = 8 + rand() * 14, ph = rand() * 6;
        const pts = [];
        for (let t = 0; t <= 16; t++) {
          const d = (t / 16) * len;
          pts.push([xa - side * d, y + d * slope + Math.sin(t / 16 * Math.PI * 1.6 + ph) * wav]);
        }
        const th = 9 + rand() * 9;
        taper(g, pts, (t) => th * (full ? 0.55 + 0.45 * Math.sin(Math.PI * t) : Math.pow(1 - t, 0.8)) + 0.5);
        if (rand() < 0.35) {
          // a fork splitting off two thirds along
          const k = 10 + Math.floor(rand() * 3), [fx, fy] = pts[k];
          const fp = [];
          for (let t = 0; t <= 8; t++) fp.push([fx - side * t * 6, fy + t * (4 + slope * 6) + 3]);
          taper(g, fp, (t) => th * 0.5 * (1 - t) + 0.4);
        }
        y += 34 + rand() * 18;
        side = rand() < 0.7 ? -side : side;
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

    case 'cow': {
      // big, soft-edged irregular patches, some running off the edge, lots of white between
      g.fillStyle = c;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 120, 1)) {
        if (rand() < 0.3) continue;
        const rx = 26 + rand() * 34, ry = rx * (0.6 + rand() * 0.5);
        blob(g, x, y, rx, ry, rand, 11, 0.55, rand() * 6);
        g.fill();
        if (rand() < 0.4) { blob(g, x + (rand() - 0.5) * rx * 2.2, y + (rand() - 0.5) * ry * 2.2, 6 + rand() * 8, 5 + rand() * 7, rand, 7, 0.5); g.fill(); }
      }
      break;
    }
    case 'tiger': {
      // warm glow in the middle, then stripes that come in from both sides, taper to sharp points and often pair up
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const glow = g.createRadialGradient(cx, cy, 10, cx, cy, (x1 - x0) * 0.9);
      glow.addColorStop(0, 'rgba(255, 236, 190, 0.45)'); glow.addColorStop(1, 'rgba(255, 236, 190, 0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
      g.fillStyle = c;
      const width = x1 - x0;
      for (let y = y0 - 30; y < y1 + 40; y += 40 + rand() * 22) {
        for (const side of [-1, 1]) {
          if (rand() < 0.15) continue;
          const yy = y + (rand() - 0.5) * 18 + (side > 0 ? 14 : 0);
          const len = width * (0.32 + rand() * 0.3), xa = side < 0 ? x0 - 24 : x1 + 24;
          const drop = 12 + rand() * 26;
          const pts = [];
          for (let t = 0; t <= 12; t++) { const d = (t / 12) * len; pts.push([xa - side * d, yy + Math.pow(t / 12, 1.6) * drop]); }
          const th = 8 + rand() * 7;
          taper(g, pts, (t) => th * Math.pow(1 - t, 1.2) + 0.3);
          if (rand() < 0.5) {
            const p2 = pts.map(([px, py], i) => [px + side * 4, py + 14 + i * 0.6]).slice(0, 9);
            taper(g, p2, (t) => th * 0.45 * (1 - t) + 0.3);
          }
        }
      }
      break;
    }
    case 'cheetah': {
      // small solid spots, evenly spread, each slightly irregular
      g.fillStyle = c;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 34, 0.9)) { const rr = 5 + rand() * 6; blob(g, x, y, rr, rr * (0.75 + rand() * 0.3), rand, 7, 0.45, rand() * 6); g.fill(); }
      break;
    }
    case 'dalmatian': {
      g.fillStyle = c;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 52, 1)) { if (rand() < 0.2) continue; const rr = rand() < 0.3 ? 13 + rand() * 9 : 5 + rand() * 6; blob(g, x, y, rr, rr * (0.8 + rand() * 0.25), rand, 8, 0.3, rand() * 6); g.fill(); }
      break;
    }
    case 'snake': {
      // overlapping scales in offset rows, each darker at the edge with a soft highlight, plus a few big python blotches
      const sw = 30, sh = 24;
      for (let y = y0 - sh * 2, row = 0; y < y1 + sh * 2; y += sh * 0.72, row++) {
        for (let x = x0 - sw + (row % 2) * sw / 2; x < x1 + sw; x += sw) {
          g.beginPath(); g.moveTo(x, y - sh / 2); g.lineTo(x + sw / 2, y); g.lineTo(x, y + sh / 2); g.lineTo(x - sw / 2, y); g.closePath();
          const grad = g.createRadialGradient(x, y - 3, 1, x, y, sw * 0.6);
          grad.addColorStop(0, 'rgba(255,255,255,0.35)'); grad.addColorStop(0.55, 'rgba(255,255,255,0)'); grad.addColorStop(1, mix(c, '#000000', 0.1) + 'dd');
          g.fillStyle = grad; g.fill();
          g.strokeStyle = darken(c, 0.25); g.lineWidth = 2; g.stroke();
        }
      }
      g.fillStyle = c + 'b0';
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 120, 1)) { if (rand() < 0.4) continue; blob(g, x, y, 20 + rand() * 18, 12 + rand() * 12, rand, 9, 0.5, rand() * 6); g.fill(); }
      break;
    }
    case 'croc': {
      // raised scales: rounded tiles in rows, bigger down the middle, shaded so they look embossed
      for (let y = y0 - 40; y < y1 + 40;) {
        const th = 30 + rand() * 18;
        for (let x = x0 - 30; x < x1 + 30;) {
          const tw = 30 + rand() * 26 + (Math.abs(x - (x0 + x1) / 2) < 50 ? 16 : 0);
          const rx = x + 2, ry = y + 2 + (rand() - 0.5) * 4, w = tw - 4, h = th - 4, rr = Math.min(w, h) * 0.42;
          g.beginPath(); g.moveTo(rx + rr, ry); g.arcTo(rx + w, ry, rx + w, ry + h, rr); g.arcTo(rx + w, ry + h, rx, ry + h, rr); g.arcTo(rx, ry + h, rx, ry, rr); g.arcTo(rx, ry, rx + w, ry, rr); g.closePath();
          const grad = g.createLinearGradient(0, ry, 0, ry + h);
          grad.addColorStop(0, lighten(c, 0.28)); grad.addColorStop(0.45, c); grad.addColorStop(1, darken(c, 0.3));
          g.fillStyle = grad; g.fill();
          g.strokeStyle = darken(c, 0.45); g.lineWidth = 2; g.stroke();
          x += tw;
        }
        y += th;
      }
      break;
    }
    case 'giraffe': {
      // patches with pale gaps between, like a giraffe's coat
      g.fillStyle = c;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 62, 0.5)) { blob(g, x, y, 25 + rand() * 6, 22 + rand() * 6, rand, 6, 0.35, rand() * 6); g.fill(); }
      break;
    }
    case 'gingham': {
      const s = 30;
      g.fillStyle = c;
      g.globalAlpha = 0.5;
      for (let x = 0; x < W; x += s * 2) g.fillRect(x, 0, s, H);
      for (let y = 0; y < H; y += s * 2) g.fillRect(0, y, W, s);
      g.globalAlpha = 1;
      break;
    }
    case 'stripes': {
      g.fillStyle = c;
      for (let x = x0 - 6; x < x1 + 60; x += 56) g.fillRect(x, 0, 28, H);
      break;
    }
    case 'waves': {
      const cols = [c, mix(c, '#ffffff', 0.5)];
      for (let k = 0, y = y0 - 30; y < y1 + 60; k++, y += 46) {
        g.strokeStyle = cols[k % 2]; g.lineWidth = 22;
        g.beginPath();
        for (let x = x0 - 40; x <= x1 + 40; x += 8) { const yy = y + Math.sin((x - x0) / 38 + k) * 16; x === x0 - 40 ? g.moveTo(x, yy) : g.lineTo(x, yy); }
        g.stroke();
      }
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
  { id: 'charmcross', label: 'Cross charm' },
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

    case 'charmcross': {
      const cross = () => { g.beginPath(); g.rect(-8, -44, 16, 88); g.rect(-28, -24, 56, 15); };
      shadow(g, L, cross);
      cross();
      g.fillStyle = metal(g, L, 44, c);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5; g.stroke();
      g.save(); g.translate(0, -16); g.scale(0.16, 0.16); drawGem(g, { ...it, art: 'rhinestone', colour: '#f4f4fa' }); g.restore();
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
