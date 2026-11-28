// Nail art that stays editable: stamps (flowers, swirls, bows, …) and full-nail patterns
// (marble, leopard, …). Each is a nail item { type: 'art', art, colour, x, y, w, h, scale,
// rot, opacity, clip, flip } that can be moved, resized, rotated, recoloured or merged.
import { NW, NH, RES, CX, HALF, BASE_Y, heartPath, starPath, nailPath, nailTop, frenchPath, frenchEdgePath, halfMoonPath } from './nails.js';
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
  { id: 'eightball', label: '8-ball' },
  { id: 'evileye', label: 'Evil eye' },
  { id: 'moon', label: 'Moon & star' },
  { id: 'bolt', label: 'Lightning' },
  { id: 'sun', label: 'Sun' },
  { id: 'lips', label: 'Kiss lips' },
  { id: 'sakura', label: 'Cherry blossom' },
  { id: 'sunflower', label: 'Sunflower' },
  { id: 'snowflake', label: 'Snowflake' },
  { id: 'staroutline', label: 'Star outline' },
  { id: 'heartoutline', label: 'Heart outline' },
];
// motifs that have their own natural colour when first placed
export const STAMP_DEFAULT = { cherries: '#c71f2d', strawberry: '#d8283a', lemon: '#f2d34a', orange: '#f08a24', blueberries: '#2e4fae', smiley: '#f7d33a', starfish: '#f0a35e', shell: '#f3c9c0', flame: '#d6262e', cloud: '#ffffff', ladybug: '#d8283a', bee: '#f5c430', egg: '#f6b02a', eightball: '#1c1c1c', tulip: '#e8466a', rose: '#c8203a' , evileye: '#1d4fb0', moon: '#e3c37a', bolt: '#f2c230', sun: '#f0a83a', lips: '#c71f3a', sakura: '#f5b8c8', sunflower: '#f2c230', snowflake: '#ffffff' };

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
  { id: 'fawn', label: 'Deer (fawn)' },
  { id: 'bands', label: 'Bee stripes' },
  { id: 'vbands', label: 'Vertical bee stripes' },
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
    case 'evileye': {
      g.beginPath(); g.ellipse(0, 0, 46, 30, 0, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#1d3f8f'; g.stroke();
      g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fillStyle = c; g.fill();
      g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fillStyle = '#a8d4f5'; g.fill();
      g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.fillStyle = '#111'; g.fill();
      g.beginPath(); g.arc(-3, -3, 2.4, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
      break;
    }
    case 'moon': {
      const p = new Path2D();
      p.arc(0, 0, 40, 0.5, Math.PI * 2 - 0.5 + Math.PI * 2 * 0, false);
      p.arc(16, -8, 32, Math.PI * 2 - 0.9, 0.9, true);
      g.beginPath(); g.arc(-4, 0, 40, 0, Math.PI * 2); g.arc(14, -10, 33, 0, Math.PI * 2, true);
      g.fillStyle = c; g.fill('evenodd');
      g.fillStyle = c; g.fill(starPath(30, 26, 9));
      break;
    }
    case 'bolt': {
      g.beginPath(); g.moveTo(8, -48); g.lineTo(-24, 6); g.lineTo(-2, 6); g.lineTo(-12, 48); g.lineTo(26, -10); g.lineTo(4, -10); g.closePath();
      g.fillStyle = c; g.fill();
      break;
    }
    case 'sun': {
      g.fillStyle = c;
      for (let k = 0; k < 12; k++) { g.save(); g.rotate((k * Math.PI) / 6); g.beginPath(); g.moveTo(-5, -26); g.lineTo(0, -46); g.lineTo(5, -26); g.closePath(); g.fill(); g.restore(); }
      g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'lips': {
      const top = new Path2D();
      top.moveTo(-44, 2); top.bezierCurveTo(-30, -22, -12, -24, 0, -12); top.bezierCurveTo(12, -24, 30, -22, 44, 2); top.bezierCurveTo(20, 0, -20, 0, -44, 2);
      const bot = new Path2D();
      bot.moveTo(-44, 2); bot.bezierCurveTo(-20, 6, 20, 6, 44, 2); bot.bezierCurveTo(30, 30, -30, 30, -44, 2);
      g.fillStyle = c; g.fill(top); g.fill(bot);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-10, 14, 10, 4, -0.1, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'sakura': {
      for (let k = 0; k < 5; k++) {
        g.save(); g.rotate((k * Math.PI * 2) / 5);
        g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-20, -14, -18, -40, -4, -44); g.lineTo(0, -38); g.lineTo(4, -44); g.bezierCurveTo(18, -40, 20, -14, 0, 0);
        g.fillStyle = c; g.fill();
        g.strokeStyle = darken(c, 0.15); g.lineWidth = 1.2; g.stroke();
        g.restore();
      }
      g.fillStyle = darken(c, 0.3);
      for (let k = 0; k < 5; k++) { const a = (k * Math.PI * 2) / 5 + 0.6; g.beginPath(); g.arc(Math.cos(a) * 9, Math.sin(a) * 9, 2.2, 0, Math.PI * 2); g.fill(); }
      g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fillStyle = '#f5d36a'; g.fill();
      break;
    }
    case 'sunflower': {
      for (let k = 0; k < 16; k++) petal(g, 0, 0, 7, 22, (k * Math.PI * 2) / 16, k % 2 ? c : darken(c, 0.08));
      g.beginPath(); g.arc(0, 0, 17, 0, Math.PI * 2); g.fillStyle = '#5a3314'; g.fill();
      g.fillStyle = '#3a200b';
      for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 3 + (k % 5) * 2.6; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.6, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'snowflake': {
      g.strokeStyle = c; g.lineCap = 'round'; g.lineWidth = 5;
      for (let k = 0; k < 6; k++) {
        g.save(); g.rotate((k * Math.PI) / 3);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -44);
        for (const d of [-18, -30]) { g.moveTo(0, d); g.lineTo(-10, d - 10); g.moveTo(0, d); g.lineTo(10, d - 10); }
        g.stroke(); g.restore();
      }
      break;
    }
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

// cellular patches (giraffe, croc, snake): jittered seeds on a grid; for each pixel the distance to the
// nearest seed (d1) and to the second nearest (d2). d2 - d1 is small along the lines between cells.
function cellular(g, rand, x0, y0, x1, y1, cw, ch, shade, jitter = 0.75) {
  const gx0 = Math.floor((x0 - 60) / cw) - 1, gy0 = Math.floor((y0 - 60) / ch) - 1;
  const cols = Math.ceil((x1 - x0 + 120) / cw) + 3, rows = Math.ceil((y1 - y0 + 120) / ch) + 3;
  const seeds = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const gx = gx0 + c, gy = gy0 + r;
    seeds.push([(gx + 0.5 + (gy % 2 ? 0.5 : 0) + (rand() - 0.5) * jitter) * cw, (gy + 0.5 + (rand() - 0.5) * jitter) * ch, rand()]);
  }
  const X0 = Math.max(0, Math.floor(x0 - 60)), Y0 = Math.max(0, Math.floor(y0 - 40));
  const X1 = Math.min(W, Math.ceil(x1 + 60)), Y1 = Math.min(H, Math.ceil(y1 + 40));
  const img = g.getImageData(X0, Y0, X1 - X0, Y1 - Y0);
  const d = img.data;
  for (let y = Y0; y < Y1; y++) {
    const gy = Math.floor(y / ch) - gy0;
    for (let x = X0; x < X1; x++) {
      const gx = Math.floor(x / cw) - gx0;
      let d1 = 1e9, d2 = 1e9, best = null;
      for (let r = gy - 1; r <= gy + 1; r++) {
        if (r < 0 || r >= rows) continue;
        for (let c = gx - 2; c <= gx + 1; c++) {
          if (c < 0 || c >= cols) continue;
          const sd = seeds[r * cols + c];
          const dd = Math.hypot(x - sd[0], y - sd[1]);
          if (dd < d1) { d2 = d1; d1 = dd; best = sd; } else if (dd < d2) d2 = dd;
        }
      }
      const out = shade(d2 - d1, x - best[0], y - best[1], best[2]);
      if (!out) continue;
      const p = ((y - Y0) * (X1 - X0) + (x - X0)) * 4;
      d[p] = out[0]; d[p + 1] = out[1]; d[p + 2] = out[2]; d[p + 3] = out[3];
    }
  }
  g.putImageData(img, X0, Y0);
}
function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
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
      // fewer, bigger rosettes with nude showing between: a caramel centre inside 2-3 chunky open C-marks,
      // plus a few small solid spots filling the gaps
      const ink = mix(darken(c, 0.82), '#140c08', 0.5);
      const cells = spread(rand, x0, y0, x1, y1, 92, 0.6);
      for (const [x, y] of cells) {
        const rx = 22 + rand() * 12, ry = rx * (0.74 + rand() * 0.22), rot = rand() * Math.PI;
        g.fillStyle = c; g.globalAlpha = 0.95; blob(g, x, y, rx * 0.92, ry * 0.92, rand, 8, 0.35, rot); g.fill(); g.globalAlpha = 1;
        g.fillStyle = ink;
        const n = 2 + Math.floor(rand() * 2);
        let a = rand() * Math.PI * 2;
        for (let k = 0; k < n; k++) {
          const span = (Math.PI * 2 / n) * (0.6 + rand() * 0.22);
          const pts = [];
          for (let t = 0; t <= 10; t++) { const aa = a + (t / 10) * span; const rr = 1.12 + (rand() - 0.5) * 0.08; pts.push([x + Math.cos(aa) * rx * rr, y + Math.sin(aa) * ry * rr]); }
          const th = 6.5 + rand() * 4;
          taper(g, pts, (t) => th * (0.3 + 0.7 * Math.sin(Math.PI * t)) + 1.2);
          a += (Math.PI * 2) / n + (rand() - 0.5) * 0.5;
        }
      }
      // small solid spots in the gaps between rosettes
      g.fillStyle = ink;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 92, 0.6)) {
        const dx = x + 46, dy = y + 26;
        if (rand() < 0.5) { blob(g, dx, dy, 5 + rand() * 5, 4 + rand() * 4, rand, 6, 0.5, rand() * 6); g.fill(); }
      }
      break;
    }
    case 'tortoise': {
      // amber jelly, soft brown clouds, near-black cores and honey-coloured clear patches, for real depth
      const amber = mix('#c9862f', c, 0.3);
      const bg = g.createLinearGradient(0, y0, 0, y1);
      bg.addColorStop(0, lighten(amber, 0.15)); bg.addColorStop(1, darken(amber, 0.05));
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const pts = spread(rand, x0, y0, x1, y1, 64, 1);
      for (const [x, y] of pts) {
        const r1 = 24 + rand() * 30;
        const grad = g.createRadialGradient(x, y, 0, x, y, r1);
        grad.addColorStop(0, 'rgba(70, 30, 8, 0.85)'); grad.addColorStop(0.65, 'rgba(90, 40, 10, 0.45)'); grad.addColorStop(1, 'rgba(90, 40, 10, 0)');
        g.fillStyle = grad; blob(g, x, y, r1, r1 * (0.6 + rand() * 0.4), rand, 8, 0.5, rand() * 6); g.fill();
      }
      for (const [x, y] of pts) {
        if (rand() < 0.35) continue;
        g.fillStyle = 'rgba(22, 9, 3, 0.85)';
        blob(g, x + (rand() - 0.5) * 16, y + (rand() - 0.5) * 16, 7 + rand() * 12, 6 + rand() * 9, rand, 7, 0.6, rand() * 6); g.fill();
      }
      g.fillStyle = 'rgba(255, 200, 110, 0.4)';
      for (let k = 0; k < 9; k++) { blob(g, x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 12 + rand() * 14, 8 + rand() * 10, rand, 7, 0.5, rand() * 6); g.fill(); }
      break;
    }
    case 'zebra': {
      // smooth wavy stripes all flowing the same way across the nail, swelling and thinning,
      // some running right across and some tapering off to a point partway
      g.fillStyle = c;
      const width = x1 - x0, span = width + 120;
      const tilt = 0.32, gap = 31;
      let k = 0;
      for (let y = y0 - 120; y < y1 + 80; y += gap + (rand() - 0.5) * 8, k++) {
        const full = rand() < 0.6;
        const fromLeft = rand() < 0.5;
        const len = full ? span : span * (0.45 + rand() * 0.35);
        const ph = rand() * 6, amp = 7 + rand() * 6, th = 6 + rand() * 6;
        const pts = [];
        for (let t = 0; t <= 24; t++) {
          const d = (t / 24) * len;
          const x = fromLeft ? x0 - 60 + d : x1 + 60 - d;
          pts.push([x, y + (x - x0) * tilt + Math.sin((x - x0) / 46 + ph) * amp]);
        }
        // thickness swells and thins along the stripe; ends taper to a point
        taper(g, pts, (t) => {
          const swell = 0.65 + 0.35 * Math.sin(t * Math.PI * 2.2 + ph);
          const ends = full ? Math.min(1, t * 8, (1 - t) * 8) : Math.min(1, (fromLeft ? t : 1 - t) * 8) * Math.pow(fromLeft ? 1 - t : t, 0.5);
          return th * swell * ends + 0.4;
        });
        if (rand() < 0.3) {
          // a short fork branching off
          const j = 8 + Math.floor(rand() * 8), [fx, fy] = pts[j];
          const fp = [];
          for (let t = 0; t <= 8; t++) { const x = fx + (fromLeft ? 1 : -1) * t * 7; fp.push([x, fy + (x - fx) * tilt + t * 2.4]); }
          taper(g, fp, (t) => th * 0.6 * (1 - t) + 0.3);
        }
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
      const s = 84;
      for (let y = 0, row = 0; y < H + s; y += s, row++) {
        for (let x = (row % 2) * (s / 2); x < W + s; x += s) {
          g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.fill();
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
      // warm orange deepening towards the edges; thick curved stripes coming in from both sides,
      // tapering to points, some forked, with nothing quite straight
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const vig = g.createRadialGradient(cx, cy, 20, cx, cy, (x1 - x0) * 1.05);
      vig.addColorStop(0, 'rgba(255, 220, 150, 0.35)'); vig.addColorStop(0.6, 'rgba(255, 220, 150, 0)'); vig.addColorStop(1, 'rgba(150, 50, 0, 0.45)');
      g.fillStyle = vig; g.fillRect(0, 0, W, H);
      g.fillStyle = c;
      const width = x1 - x0;
      for (let y = y0 - 40; y < y1 + 40; y += 44 + rand() * 18) {
        for (const side of [-1, 1]) {
          if (rand() < 0.12) continue;
          const yy = y + (side > 0 ? 20 : 0) + (rand() - 0.5) * 12;
          const len = width * (0.38 + rand() * 0.3), xa = side < 0 ? x0 - 24 : x1 + 24;
          const drop = 18 + rand() * 22, bow = (rand() - 0.3) * 22;
          const pts = [];
          for (let t = 0; t <= 16; t++) {
            const u = t / 16;
            pts.push([xa - side * len * u, yy + drop * u * u + Math.sin(u * Math.PI) * bow]);
          }
          const th = 12 + rand() * 7;
          taper(g, pts, (t) => th * Math.pow(1 - t, 0.9) * Math.min(1, 0.55 + t * 3) + 0.4);
          if (rand() < 0.45) {
            const j = 5 + Math.floor(rand() * 4), [fx, fy] = pts[j];
            const fp = [];
            for (let t = 0; t <= 8; t++) fp.push([fx - side * t * 6, fy + t * 4.5]);
            taper(g, fp, (t) => th * 0.45 * (1 - t) + 0.3);
          }
        }
      }
      break;
    }
    case 'cheetah': {
      // small solid spots, evenly spread, each slightly irregular
      g.fillStyle = c;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 36, 0.85)) { const rr = 6 + rand() * 6; blob(g, x, y, rr, rr * (0.75 + rand() * 0.3), rand, 7, 0.45, rand() * 6); g.fill(); }
      break;
    }
    case 'dalmatian': {
      g.fillStyle = c;
      for (const [x, y] of spread(rand, x0, y0, x1, y1, 60, 0.9)) { if (rand() < 0.15) continue; const rr = rand() < 0.35 ? 15 + rand() * 9 : 8 + rand() * 6; blob(g, x, y, rr, rr * (0.8 + rand() * 0.25), rand, 8, 0.3, rand() * 6); g.fill(); }
      break;
    }
    case 'croc': {
      // raised scales in rows, darker in the creases, with a glossy highlight on each scale's upper side
      const [r0, g0, b0] = rgbOf(c);
      cellular(g, rand, x0, y0, x1, y1, 46, 40, (gap, dx, dy) => {
        if (gap < 3.5) return [r0 * 0.3, g0 * 0.3, b0 * 0.3, 255];
        const edge = Math.min(1, (gap - 3.5) / 16);
        const lift = Math.max(0, -dy / 22) * edge;
        const s = 0.55 + 0.45 * edge + 0.45 * lift;
        return [Math.min(255, r0 * s + 40 * lift), Math.min(255, g0 * s + 40 * lift), Math.min(255, b0 * s + 40 * lift), 255];
      }, 0.5);
      break;
    }
    case 'snake': {
      // small scales outlined in pale lines, with darker blotches running in a chain down the nail
      const [r0, g0, b0] = rgbOf(c);
      const cx = (x0 + x1) / 2;
      cellular(g, rand, x0, y0, x1, y1, 30, 26, (gap, dx, dy, k) => {
        if (gap < 3) return [236, 226, 190, 255];
        return null;
      }, 0.5);
      // blotches: a chain of dark diamonds with pale rims down the middle, and half-diamonds at the sides
      g.globalCompositeOperation = 'destination-over';
      for (let y = y0 - 40; y < y1 + 60; y += 110) {
        for (const [x, s] of [[cx, 1], [x0 - 6, 0.75], [x1 + 6, 0.75]]) {
          for (const [grow, col] of [[1, darken(c, 0.55)], [1.22, '#ece2be']]) {
            g.fillStyle = col;
            g.beginPath(); g.moveTo(x, y - 46 * s * grow); g.lineTo(x + 40 * s * grow, y); g.lineTo(x, y + 46 * s * grow); g.lineTo(x - 40 * s * grow, y); g.closePath(); g.fill();
          }
        }
      }
      g.fillStyle = c; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      break;
    }
    case 'vbands': {
      // bee stripes running down the nail
      g.fillStyle = c;
      const cx = (x0 + x1) / 2;
      for (const off of [-1, 0, 1]) {
        const x = cx + off * 92;
        g.beginPath(); g.moveTo(x - 16, y0 - 40); g.quadraticCurveTo(x - 16 + off * 8, (y0 + y1) / 2, x - 16, y1 + 40);
        g.lineTo(x + 16, y1 + 40); g.quadraticCurveTo(x + 16 + off * 8, (y0 + y1) / 2, x + 16, y0 - 40); g.closePath(); g.fill();
      }
      break;
    }
    case 'bands': {
      // bold bee stripes: thick bands across the nail with a gentle curve
      g.fillStyle = c;
      for (let y = y0 + 10; y < y1 + 40; y += 76) {
        g.beginPath(); g.moveTo(x0 - 40, y + 14); g.quadraticCurveTo((x0 + x1) / 2, y - 14, x1 + 40, y + 14);
        g.lineTo(x1 + 40, y + 50); g.quadraticCurveTo((x0 + x1) / 2, y + 22, x0 - 40, y + 50); g.closePath(); g.fill();
      }
      break;
    }
    case 'giraffe': {
      // joined patches with thin pale gaps; each patch darker towards its edge
      const [r0, g0, b0] = rgbOf(c);
      cellular(g, rand, x0, y0, x1, y1, 58, 50, (gap, dx, dy) => {
        if (gap < 7) return null;
        const k = Math.min(1, (gap - 7) / 26);
        const s = 0.7 + 0.3 * k;
        return [r0 * s, g0 * s, b0 * s, 255 * Math.min(1, (gap - 7) / 2)];
      });
      break;
    }
    case 'fawn': {
      // deer (fawn) coat: a slightly darker band down the middle like a fawn's back, with soft, irregular
      // cream spots in two loose rows either side of it, bigger near the middle and fading out to the sides
      const cx = (x0 + x1) / 2;
      const band = g.createLinearGradient(x0, 0, x1, 0);
      band.addColorStop(0, 'rgba(60, 30, 10, 0)'); band.addColorStop(0.5, 'rgba(60, 30, 10, 0.22)'); band.addColorStop(1, 'rgba(60, 30, 10, 0)');
      g.fillStyle = band; g.fillRect(0, 0, W, H);
      for (let y = y0 + 10, row = 0; y < y1 + 30; y += 56 + rand() * 14, row++) {
        for (const side of [-1, 1]) {
          for (let k = 0; k < 2; k++) {
            if (k === 1 && rand() < 0.45) continue;
            const off = (24 + k * 48 + (row % 2) * 12) * side + (rand() - 0.5) * 10;
            const r = (k === 0 ? 14 : 10) * (0.8 + rand() * 0.4);
            const x = cx + off, yy = y + (rand() - 0.5) * 16 + k * 18;
            const gr = g.createRadialGradient(x, yy, 0, x, yy, r * 1.4);
            gr.addColorStop(0, c); gr.addColorStop(0.55, c + 'ee'); gr.addColorStop(1, c + '00');
            g.fillStyle = gr;
            blob(g, x, yy, r * 1.4, r * 1.05, rand, 7, 0.55, rand() * 6);
            g.fill();
          }
        }
      }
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
  if (isBasic(it.art)) {
    drawBasic(g, it);
  } else if (isPattern(it.art)) {
    g.drawImage(patternCanvas(it.art, it.colour, it.top ?? 215), -it.w / 2, -it.h / 2, it.w, it.h);
  } else if (is3D(it.art)) {
    draw3DGel(g, it);
  } else if (isGem(it.art)) {
    drawGem(g, it);
  } else if (it.art === 'text') {
    drawText(g, it);
  } else {
    g.save();
    g.shadowColor = 'rgba(70, 35, 35, 0.28)';
    g.shadowBlur = 2.5;
    g.shadowOffsetY = 1.2;
    drawStamp(g, it.art, it.colour);
    g.restore();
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
  { id: 'g3swoosh', label: 'Swoosh' },
  { id: 'g3swooshes', label: 'Swooshes' },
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
    case 'g3swoosh': {
      // the bulk sits in a round head on one side, then it thins and sweeps across in a long curved tail
      const p = new Path2D();
      p.moveTo(-38, -24);
      p.arc(-16, -24, 22, Math.PI, 0);
      p.bezierCurveTo(8, 2, 30, 18, 34, 50);
      p.bezierCurveTo(22, 26, -6, 14, -30, -2);
      p.quadraticCurveTo(-40, -10, -38, -24);
      return [blob(p, 22)];
    }
    case 'g3swooshes': {
      // a fan of swooshes, like 3D gel lines swept off a French tip
      const parts = [];
      for (const [ox, oy, k] of [[-14, -10, 0.8], [6, -2, 0.72], [24, 8, 0.6]]) {
        const p = new Path2D();
        const T = (x, y) => [ox + x * k, oy + y * k];
        p.moveTo(...T(-38, -24));
        p.arc(...T(-16, -24), 22 * k, Math.PI, 0);
        p.bezierCurveTo(...T(8, 2), ...T(30, 18), ...T(34, 50));
        p.bezierCurveTo(...T(22, 26), ...T(-6, 14), ...T(-30, -2));
        p.quadraticCurveTo(...T(-40, -10), ...T(-38, -24));
        parts.push(blob(p, 22 * k));
      }
      return parts;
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


// ---------------------------------------------------------------- basics as editable pieces
// Dots, lines, French tips, half moons and borders stay editable after they're placed, so their size,
// depth and thickness can be compared and changed. Full-nail pieces read the nail they sit on from
// artNail (set by drawNail just before it draws a nail's items).
export const BASICS = { b_dot: 'Dot', b_line: 'Line', b_french: 'French tip', b_halfmoon: 'Half moon', b_outline: 'Border' };
export const isBasic = (id) => id in BASICS;
export const isFull = (id) => isPattern(id) || id === 'b_french' || id === 'b_halfmoon' || id === 'b_outline';
let artNail = { wf: 1, shape: 'almond', length: 'medium' };
export function setArtNail(n) { artNail = n; }
export function makeBasic(art, colour, extra = {}) {
  const base = { type: 'art', art, colour, rot: 0, opacity: 1, clip: true, flip: false };
  if (art === 'b_french' || art === 'b_halfmoon' || art === 'b_outline') return { ...base, x: CX, y: NH / 2, w: NW, h: NH, scale: 1, ...extra };
  if (art === 'b_dot') return { ...base, x: 0, y: 0, w: STAMP_BOX, h: STAMP_BOX, scale: 0.1, ...extra };
  return { ...base, x: 0, y: 0, w: STAMP_BOX, h: 30, scale: 0.4, thick: 3, ...extra }; // line
}
const dblCache = new Map();
function drawBasic(g, it) {
  const { wf, shape, length } = artNail;
  const top = nailTop(length), L = BASE_Y - top;
  if (it.art === 'b_dot') {
    g.fillStyle = it.colour;
    g.beginPath(); g.arc(0, 0, 48, 0, Math.PI * 2); g.fill();
    return;
  }
  if (it.art === 'b_line') {
    g.strokeStyle = it.colour;
    g.lineCap = 'round';
    g.lineWidth = (it.thick || 3) / Math.max(0.05, it.scale);
    g.beginPath(); g.moveTo(-STAMP_BOX / 2, 0); g.lineTo(STAMP_BOX / 2, 0); g.stroke();
    return;
  }
  g.translate(-NW / 2, -NH / 2); // full-nail pieces draw in nail units
  if (it.art === 'b_outline') {
    g.save();
    g.clip(nailPath(shape, length, wf));
    g.strokeStyle = it.colour;
    g.lineJoin = 'round';
    g.lineWidth = (it.thick || 5) * 2;
    g.stroke(nailPath(shape, length, wf));
    g.restore();
    return;
  }
  if (it.art === 'b_halfmoon') {
    g.fillStyle = it.colour;
    g.fill(halfMoonPath(BASE_Y - (it.v ?? 0.2) * L));
    return;
  }
  // French tip
  const style = it.style || 'deepround', y = top + (it.v ?? 0.27) * L;
  if (style === 'gradient') {
    const gr = g.createLinearGradient(0, top, 0, Math.max(top + 30, y));
    gr.addColorStop(0, it.colour); gr.addColorStop(0.3, it.colour); gr.addColorStop(1, it.colour + '00');
    g.fillStyle = gr; g.fillRect(0, 0, NW, NH);
    return;
  }
  if (!it.dbl) { g.fillStyle = it.colour; g.fill(frenchPath(y, style, wf)); return; }
  // double French: the tip with a thin bare line through it, drawn on its own so the gap shows the nail beneath
  const key = [style, y.toFixed(1), wf, it.colour, it.thick || 4, it.gap || 12].join('|');
  let cv = dblCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = NW * 2; cv.height = NH * 2;
    const c = cv.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.fillStyle = it.colour; c.fill(frenchPath(y, style, wf));
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = it.thick || 4; c.lineCap = 'round'; c.lineJoin = 'round';
    c.stroke(frenchEdgePath(y, style, wf, it.gap || 12));
    if (dblCache.size > 24) dblCache.delete(dblCache.keys().next().value);
    dblCache.set(key, cv);
  }
  g.drawImage(cv, 0, 0, NW, NH);
}
