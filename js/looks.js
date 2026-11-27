// Quick looks: one tap paints a complete design (base, glow, 3D chrome, gems) onto a nail,
// or builds a balanced full set. Everything lands in normal layers and items, so it stays editable.
import { NW, NH, RES, CX, HALF, BASE_Y, widthOf, nailPath, nailTop } from './nails.js';
import { chromeLines, renderGlow, effectTexture, EFFECTS, CAT_STYLES } from './effects.js';
import { makeArt } from './art.js';
import { PaintLayer } from './editor.js';

export const PALETTES = [
  { id: 'midnight', label: 'Midnight', base: '#141418', light: '#ececec', dark: '#111111', aura: '#8090a8', metal: '#c8c8d0', outline: '#c8c8d0' },
  { id: 'lilac', label: 'Lilac', base: '#b89ad8', light: '#e6dcf2', dark: '#2c3550', aura: '#2a1020', metal: '#c8c8d0', outline: '#141414' },
  { id: 'ice', label: 'Ice blue', base: '#c3d2e6', light: '#eef2f7', dark: '#1e2c48', aura: '#3f6fd8', metal: '#d2d6de', outline: '#d2d6de' },
  { id: 'sage', label: 'Sage', base: '#9fc0a8', light: '#dfeee2', dark: '#15242a', aura: '#2f5a50', metal: '#c8c8d0', outline: '#c8c8d0' },
  { id: 'blush', label: 'Blush', base: '#f0c8d2', light: '#fbeef0', dark: '#5a1c34', aura: '#a83a62', metal: '#e6bfae', outline: '#e6bfae' },
  { id: 'lime', label: 'Lime', base: '#c4d66a', light: '#eef4c8', dark: '#2e3a14', aura: '#6f8f20', metal: '#c8c8d0', outline: '#c8c8d0' },
  { id: 'gold', label: 'Gold', base: '#f3ece2', light: '#faf6f0', dark: '#2a2018', aura: '#8a6a48', metal: '#e3c37a', outline: '#e3c37a' },
];

// Looks: hero = busy statement designs; the rest are calm supporting nails.
export const LOOKS = [
  { id: 'web', label: 'Chrome web', hero: true },
  { id: 'spine', label: 'Chrome spine', hero: true },
  { id: 'spiral', label: 'Chrome spiral', hero: true },
  { id: 'flames', label: 'Chrome flames', hero: true },
  { id: 'waves', label: 'Chrome waves', hero: true },
  { id: 'stars', label: 'Starry', hero: true },
  { id: 'aura', label: 'Aura + studs', hero: true },
  { id: 'bubbles', label: 'Bubbles', hero: true },
  { id: 'edge', label: 'Edge glow' },
  { id: 'rim', label: 'Chrome rim' },
  { id: 'french', label: 'Chrome French' },
  { id: 'glow', label: 'Soft aura' },
];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- chrome line designs, in nail units
// u runs -1 (left edge) .. 1 (right edge); v runs 0 (tip) .. 1 (cuticle).
const DESIGNS = {
  spine(r) {
    const ph = r() * 6;
    const c = (v) => [Math.sin(v * 5 + ph) * 0.07, v];
    const lines = [Array.from({ length: 12 }, (_, k) => c(0.12 + (k / 11) * 0.8))];
    for (let k = 0; k < 5; k++) {
      const v = 0.3 + k * 0.13;
      for (const s of [-1, 1]) {
        const [u0] = c(v);
        lines.push([[u0, v], [u0 + s * 0.4, v - 0.04 - r() * 0.02], [s * 0.85, v - 0.1 - r() * 0.03]]);
      }
    }
    return lines;
  },
  web(r, ar) {
    const lines = [];
    const cells = [[-0.25 + r() * 0.15, 0.32], [0.25 - r() * 0.1, 0.55], [-0.2, 0.78]];
    for (const [cu, cv] of cells) {
      const ru = 0.4 + r() * 0.12, rv = (ru * ar) * (0.9 + r() * 0.3);
      const n = 6 + Math.floor(r() * 2);
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const a = (k % n) / n * Math.PI * 2 + 0.3;
        const j = 0.85 + ((k * 7919) % 5) / 20;
        pts.push([cu + Math.cos(a) * ru * j, cv + Math.sin(a) * rv * j]);
      }
      lines.push(pts);
      const s = cu < 0 ? -1 : 1;
      lines.push([[cu + s * ru * 0.9, cv], [s * 1.05, cv - 0.05]]);
    }
    lines.push([[cells[0][0], cells[0][1] - 0.12], [0, 0.08]]);
    return lines;
  },
  spiral(r, ar) {
    const pts = [];
    const turns = 2.6 + r() * 0.6, ph = r() * 6;
    for (let a = 0; a < turns * Math.PI * 2; a += 0.25) {
      const rr = 0.06 + (a / (turns * Math.PI * 2)) * 0.72;
      pts.push([Math.cos(a + ph) * rr, 0.56 + Math.sin(a + ph) * rr * ar]);
    }
    return [pts];
  },
  flames(r) {
    const lines = [];
    for (const u0 of [-0.55, 0, 0.55]) {
      const top = 0.18 + r() * 0.25, ph = r() * 6;
      lines.push(Array.from({ length: 10 }, (_, k) => {
        const v = 0.95 - (k / 9) * (0.95 - top);
        return [u0 * (0.6 + 0.4 * (v - top) / (0.95 - top)) + Math.sin(k * 0.9 + ph) * 0.16, v];
      }));
    }
    return lines;
  },
  waves(r) {
    const lines = [];
    const ph = r() * 6;
    for (let k = 0; k < 6; k++) {
      const v0 = 0.14 + k * 0.15;
      lines.push(Array.from({ length: 12 }, (_, i) => {
        const u = -1.1 + (i / 11) * 2.2;
        return [u, v0 + u * 0.12 + Math.sin(u * 3.2 + ph + k * 0.5) * 0.045];
      }));
    }
    return lines;
  },
  french() {
    return [Array.from({ length: 13 }, (_, i) => { const u = -1.05 + (i / 12) * 2.1; return [u, 0.36 - 0.14 * (1 - u * u)]; })];
  },
};

/** Paints one look onto a nail. flip mirrors it (for the other hand). */
export function paintLook(nail, finger, look, pal, { shape, length, seed = 1, flip = false, texture = null, finish = null, gems = [] } = {}) {
  const wf = widthOf(finger);
  const path = nailPath(shape, length, wf);
  const top = nailTop(length);
  const hw = HALF * wf, L = BASE_Y - top;
  const ar = hw / L; // keeps circles round in u/v units
  const P = (u, v) => ({ x: CX + (flip ? -u : u) * hw, y: top + v * L });
  const r = rng(seed * 977 + finger * 131 + look.length * 17);

  // start fresh: a Base layer, plus a Chrome layer if the look has metal
  const base = new PaintLayer('Base');
  nail.layers = [base];
  nail.active = 0;
  nail.items = [];
  nail.finish = 'glossy';
  const g = base.ctx;
  g.setTransform(RES, 0, 0, RES, 0, 0);
  const fill = (c) => { g.save(); g.fillStyle = c; g.fill(path); g.restore(); base.record({ op: 'fill', colour: c }); };
  const glow = (mode, c, opts = {}) => {
    const at = P(opts.u || 0, opts.v == null ? 0.5 : opts.v);
    renderGlow(g, path, mode, c, { x: at.x, y: at.y, d: opts.d || 0, hw, L, size: opts.size || 8 });
    base.record({ op: mode, colour: c });
  };
  const chrome = (lines, width = 7) => {
    const layer = new PaintLayer('Chrome');
    nail.layers.push(layer);
    nail.active = nail.layers.length - 1;
    const mask = document.createElement('canvas');
    mask.width = NW * RES; mask.height = NH * RES;
    const m = mask.getContext('2d');
    m.setTransform(RES, 0, 0, RES, 0, 0);
    m.save();
    m.clip(path);
    m.strokeStyle = m.fillStyle = '#fff';
    m.lineCap = m.lineJoin = 'round';
    for (const pts of lines) {
      // smooth through the points (Catmull-Rom) with a slightly uneven, poured-metal width
      const q = pts.map(([u, v]) => P(u, v));
      let prev = q[0];
      for (let i = 0; i < q.length - 1; i++) {
        const p0 = q[Math.max(0, i - 1)], p1 = q[i], p2 = q[i + 1], p3 = q[Math.min(q.length - 1, i + 2)];
        for (let t = 0.125; t <= 1.001; t += 0.125) {
          const t2 = t * t, t3 = t2 * t;
          const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
          const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
          m.lineWidth = width * (0.8 + 0.45 * Math.abs(Math.sin((i + t) * 1.7 + seed)));
          m.beginPath(); m.moveTo(prev.x, prev.y); m.lineTo(x, y); m.stroke();
          prev = { x, y };
        }
      }
    }
    m.restore();
    const { metal, shadow } = chromeLines(mask, pal.metal, width * RES * 0.45);
    layer.ctx.drawImage(shadow, RES * 1.5, RES * 2.5);
    layer.ctx.drawImage(metal, 0, 0);
    layer.record({ op: 'brush', colour: pal.metal, brush: 'chrome' });
    layer.changed();
  };
  const rim = (width = 5) => {
    const pts = [];
    // the outline as a chrome line: trace the nail path's edge by sampling it
    const probe = document.createElement('canvas').getContext('2d');
    for (let k = 0; k <= 72; k++) {
      // walk around an ellipse and push each point out to the nail edge
      const a = (k / 72) * Math.PI * 2 - Math.PI / 2;
      let lo = 0, hi = 2;
      for (let it = 0; it < 14; it++) {
        const mid = (lo + hi) / 2;
        const x = CX + Math.cos(a) * hw * mid, y = (top + L * 0.5) + Math.sin(a) * L * 0.6 * mid;
        if (probe.isPointInPath(path, x, y)) lo = mid; else hi = mid;
      }
      const x = CX + Math.cos(a) * hw * lo, y = (top + L * 0.5) + Math.sin(a) * L * 0.6 * lo;
      pts.push([(x - CX) / hw * (flip ? -1 : 1) * 0.97, (y - top) / L + 0.004]);
    }
    return { pts, width };
  };
  const gem = (art, u, v, size, colour, rot = 0) => {
    const at = P(u, v);
    nail.items.push(makeArt(art, colour, at.x, at.y, size, rot, top));
  };

  switch (look) {
    case 'web': fill(pal.dark); glow('aura', pal.aura, { v: 0.5 }); chrome(DESIGNS.web(r, ar)); break;
    case 'spine': fill(pal.light); glow('edge', pal.dark); chrome(DESIGNS.spine(r)); break;
    case 'spiral': { fill(pal.light); const rm = rim(); chrome([...DESIGNS.spiral(r, ar), rm.pts], 6.5); break; }
    case 'flames': fill(pal.base); glow('edge', pal.dark, { d: hw * 0.8 }); chrome(DESIGNS.flames(r), 7.5); break;
    case 'waves': fill(pal.light); glow('edge', pal.aura, { d: hw * 0.6 }); chrome(DESIGNS.waves(r), 6); break;
    case 'stars':
      fill(pal.dark); glow('aura', pal.aura, { v: 0.45 + r() * 0.15, u: (r() - 0.5) * 0.4 });
      gem('starburst', (r() - 0.5) * 0.3, 0.5, 26, pal.metal, r());
      gem('sparkle4', -0.45 + r() * 0.2, 0.25, 15, pal.metal);
      gem('sparkle4', 0.4, 0.76, 11, pal.metal);
      break;
    case 'aura':
      fill(pal.base); glow('aura', pal.dark === '#111111' ? pal.aura : pal.aura, { v: 0.5 }); glow('outline', pal.outline, { size: 7 });
      gem('stud', -0.9, 0.5, 9, pal.metal); gem('stud', 0.9, 0.5, 9, pal.metal);
      break;
    case 'bubbles': {
      fill(pal.base); glow('edge', pal.dark, { d: hw * 0.5 });
      for (const [u, v, s] of [[-0.3, 0.3, 18], [0.35, 0.45, 14], [-0.15, 0.62, 22], [0.3, 0.8, 12]]) gem('g3drop', u + (r() - 0.5) * 0.1, v, s, pal.base);
      const rm = rim(); chrome([rm.pts], 5);
      break;
    }
    case 'edge': fill(pal.light); glow('edge', pal.dark); glow('outline', pal.outline, { size: 6 }); break;
    case 'rim': { fill(pal.base); const rm = rim(); chrome([rm.pts], 5.5); break; }
    case 'french': fill(pal.light); glow('edge', pal.aura, { d: hw * 0.45 }); chrome(DESIGNS.french(), 7); break;
    case 'glow': fill(pal.light); glow('aura', pal.aura, { v: 0.5 }); break;
    default: break;
  }
  // a texture over the base (chrome, glazed, holo, glitter, shimmer, cat eye, jelly), under any 3D chrome
  if (texture && EFFECTS.some((e) => e.id === texture.effect)) {
    const tex = effectTexture(texture.effect, texture.colour || pal.metal, { style: texture.style || 'classic', top });
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = texture.effect === 'jelly' || texture.effect === 'glazed' ? 0.85 : 1;
    g.drawImage(tex, 0, 0);
    g.restore();
    base.record({ op: 'effect', effect: texture.effect, style: texture.effect === 'cateye' ? (texture.style || 'classic') : null, colour: texture.colour || pal.metal, whole: true });
  }
  if (finish === 'matte' || finish === 'glossy') nail.finish = finish;
  const SIZE = { small: 12, medium: 19, large: 28 };
  for (const x of gems || []) gem(x.art, x.u, x.v, SIZE[x.size] || 12, x.colour || pal.metal, x.rot || 0);
  base.changed();
  nail._content = undefined;
}

/** Which looks go on which fingers for a balanced set: two statement designs, calm nails between. */
export function planSet(heroId, seed = Date.now()) {
  const r = rng(seed);
  const heroes = LOOKS.filter((l) => l.hero).map((l) => l.id);
  const calm = ['edge', 'rim', 'glow', 'french'];
  const a = heroId || heroes[Math.floor(r() * heroes.length)];
  let b = heroes[Math.floor(r() * heroes.length)];
  if (b === a) b = heroes[(heroes.indexOf(a) + 3) % heroes.length];
  const c1 = calm[Math.floor(r() * calm.length)];
  const c2 = r() < 0.5 ? c1 : calm[Math.floor(r() * calm.length)];
  // thumb and ring carry the main look, middle the second, index and pinky stay calm
  return [a, c1, b, a, c2];
}


// ---------------------------------------------------------------- inspo remix (asks Claude about the photos)
const GEM_IDS = ['stud', 'pearl', 'rhinestone', 'sparkle4', 'starburst', 'charmheart', 'charmstar', 'charmbow', 'heart', 'star', 'flower', 'daisy', 'leaf', 'swirl', 'wave', 'sparkle', 'butterfly', 'bow', 'g3drop', 'g3drip'];
const HEX = /^#[0-9a-f]{6}$/i;

export function remixPrompt({ shape, length, avoid = [], brief = '', photos = 0 }) {
  const looks = LOOKS.map((l) => `"${l.id}" (${l.label}${l.hero ? ', statement' : ', calm'})`).join(', ');
  const source = [brief ? `the client's brief: "${brief.replace(/"/g, "'")}"` : '', photos ? `the ${photos} attached inspiration photo${photos === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  return `You are helping a nail technician plan a press-on nail set. Work from ${source}. ${brief && photos ? 'Use both together: the brief is what the client asked for (theme, mood, limits like "nothing too busy") and comes first; the photos show the colours, textures, finishes and style to draw from, so filter them through the brief and drop anything that does not fit it. ' : ''}She works by taking colours, textures and motifs from her inspo and remixing them, so design a NEW set inspired by it. If the brief names a theme, character, season or film, translate it into colours, motifs and finishes (never draw a character's face or logo; capture it through its colours, objects and mood) and say in the nail notes which small details she could hand-paint. Use your own taste as a designer: pick out the colours, finishes, textures and motifs you think would look best together, leave out anything that would clash or overload the set, mix elements across the photos, and do not copy any one photo exactly. This is a suggestion she will take inspiration from while she designs the real set herself, so make confident, interesting choices she might not have thought of.

The app can only build designs from these parts:
- Palette (6 hex colours): base (main colour), light (a pale version or milky/sheer colour), dark (deep accent used for shadows and edge glows), aura (glow colour), metal (colour of chrome lines, studs and sparkles; silver ≈ #c8c8d0, gold ≈ #e3c37a), outline (rim colour).
- A look per nail, one of: ${looks}.
- Optional texture per nail over the base, one of: "none", "chrome", "glazed", "holo", "glitter", "shimmer", "cateye", "jelly"; with textureColour (hex) and, for cateye, catStyle: "classic", "vertical", "french", "velvet", "double" or "aura".
- Finish per nail: "glossy" or "matte".
- Optional extra pieces per nail (0 to 4): art one of "stud", "pearl", "rhinestone", "sparkle4" (4-point chrome sparkle), "starburst", "charmheart", "charmstar", "charmbow" (gems and charms), "heart", "star", "flower", "daisy", "leaf", "swirl", "wave", "sparkle", "butterfly", "bow" (painted motifs, give them a colour) or "g3drop", "g3drip" (clear 3D gel droplet or drip; a drip suits honey or melting looks); u from -1 (left edge) to 1 (right edge), v from 0 (tip) to 1 (cuticle); size "small", "medium" or "large"; optional colour hex.

The set is ${shape} shape, ${length} length. Plan five nails, thumb to pinky (the other hand is mirrored). Balance it like a pro: one or two statement nails (usually thumb and ring, or middle), calmer supporting nails, repeat colours and one motif across the hand so it looks like one set.${avoid.length ? `\nMake this version clearly different from these earlier ones: ${avoid.join('; ')}.` : ''}

Reply with only this JSON:
{"name": "short set name", "idea": "one sentence on what you took from the photos and how the set balances", "palette": {"base": "#hex", "light": "#hex", "dark": "#hex", "aura": "#hex", "metal": "#hex", "outline": "#hex"}, "nails": [{"look": "id", "texture": "none", "textureColour": "#hex", "catStyle": "classic", "finish": "glossy", "gems": [{"art": "stud", "u": 0.9, "v": 0.5, "size": "small"}], "note": "a few words"}, ... 5 nails]}`;
}

/** Checks and tidies Claude's answer so the app can always build it. */
export function normaliseRemix(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.nails)) throw new Error('bad remix');
  const fallback = PALETTES[1];
  const p = raw.palette || {};
  const pal = { id: 'remix', label: 'From your inspo' };
  for (const k of ['base', 'light', 'dark', 'aura', 'metal', 'outline']) pal[k] = HEX.test(String(p[k] || '')) ? String(p[k]).toLowerCase() : fallback[k];
  const lookIds = LOOKS.map((l) => l.id);
  const fx = EFFECTS.map((e) => e.id), cats = CAT_STYLES.map((c) => c.id);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, Number(n) || 0));
  const nails = [];
  for (let i = 0; i < 5; i++) {
    const n = raw.nails[i] || raw.nails[raw.nails.length - 1] || {};
    const look = lookIds.includes(n.look) ? n.look : (i % 2 ? 'edge' : 'aura');
    const tex = fx.includes(n.texture) ? { effect: n.texture, colour: HEX.test(String(n.textureColour || '')) ? n.textureColour : null, style: cats.includes(n.catStyle) ? n.catStyle : 'classic' } : null;
    const gems = (Array.isArray(n.gems) ? n.gems : []).slice(0, 4)
      .filter((x) => x && GEM_IDS.includes(x.art))
      .map((x) => ({ art: x.art, u: clamp(x.u, -0.95, 0.95), v: clamp(x.v, 0.08, 0.95), size: ['small', 'medium', 'large'].includes(x.size) ? x.size : 'small', colour: HEX.test(String(x.colour || '')) ? x.colour : null }));
    nails.push({ look, texture: tex, finish: n.finish === 'matte' ? 'matte' : 'glossy', gems, note: String(n.note || '').slice(0, 80) });
  }
  return { name: String(raw.name || 'Inspo remix').slice(0, 60), idea: String(raw.idea || '').slice(0, 240), pal, nails };
}
