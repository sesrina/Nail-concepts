// Balance check: measures each nail's visual weight and the set's colour proportions,
// then turns them into feedback based on the design guide (guide.html).
import { NW, NH, nailPath, FINGERS, SHAPES, widthOf } from './nails.js';
import { drawItem } from './render.js';
import { setArtNail } from './art.js';
import { rgbToHex, rgbToHsv } from './colour.js';

const S = 0.25; // sample scale: 60 x 140 px per nail
const SW = Math.round(NW * S), SH = Math.round(NH * S);
const BARE = { r: 239, g: 229, b: 226 };

let maskCache = { key: '', data: null };
function mask(shape, length, finger) {
  const key = shape + length + finger;
  if (maskCache.key === key) return maskCache.data;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  g.setTransform(S, 0, 0, S, 0, 0);
  g.fill(nailPath(shape, length, widthOf(finger)));
  maskCache = { key, data: g.getImageData(0, 0, SW, SH).data };
  return maskCache.data;
}

const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Measures one nail. Returns { weight, coverage, detail, contrast, buckets, light } */
function measure(nail, shape, length, finger) {
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(S, 0, 0, S, 0, 0);
  g.save();
  g.clip(nailPath(shape, length, widthOf(finger)));
  for (const l of nail.layers) {
    if (!l.visible) continue;
    g.globalAlpha = l.opacity;
    g.drawImage(l.canvas, 0, 0, NW, NH);
  }
  g.globalAlpha = 1;
  setArtNail({ wf: widthOf(finger), shape, length });
  for (const it of nail.items) if (it.clip && !it.hidden) drawItem(g, it);
  g.restore();
  const d = g.getImageData(0, 0, SW, SH).data;
  const m = mask(shape, length, finger);

  let inside = 0, painted = 0, contrastSum = 0, satSum = 0, edges = 0, pairs = 0, lightSum = 0;
  const buckets = new Map();
  const comp = new Float32Array(SW * SH * 3);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    if (m[i + 3] < 128) continue;
    inside++;
    const a = d[i + 3] / 255;
    const r = d[i] * a + BARE.r * (1 - a), gg = d[i + 1] * a + BARE.g * (1 - a), b = d[i + 2] * a + BARE.b * (1 - a);
    comp[p * 3] = r; comp[p * 3 + 1] = gg; comp[p * 3 + 2] = b;
    const L = luma(r, gg, b);
    lightSum += L;
    if (a > 0.4) {
      painted++;
      const hsv = rgbToHsv({ r, g: gg, b });
      contrastSum += Math.abs(L - luma(BARE.r, BARE.g, BARE.b)) / 255;
      satSum += hsv.s * hsv.v;
      const key = ((r >> 4) << 8) | ((gg >> 4) << 4) | (b >> 4);
      const bk = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      bk.n++; bk.r += r; bk.g += gg; bk.b += b;
      buckets.set(key, bk);
    }
  }
  // detail: share of neighbouring pixel pairs with a visible colour jump
  for (let y = 0; y < SH - 1; y++) {
    for (let x = 0; x < SW - 1; x++) {
      const p = y * SW + x;
      if (m[p * 4 + 3] < 128 || m[(p + 1) * 4 + 3] < 128 || m[(p + SW) * 4 + 3] < 128) continue;
      for (const q of [p + 1, p + SW]) {
        pairs++;
        const dr = comp[p * 3] - comp[q * 3], dg = comp[p * 3 + 1] - comp[q * 3 + 1], db = comp[p * 3 + 2] - comp[q * 3 + 2];
        if (Math.abs(dr) + Math.abs(dg) + Math.abs(db) > 70) edges++;
      }
    }
  }
  const coverage = inside ? painted / inside : 0;
  const contrast = painted ? contrastSum / painted : 0;
  const sat = painted ? satSum / painted : 0;
  const detail = pairs ? Math.min(1, (edges / pairs) * 6) : 0;
  const outsideItems = nail.items.some((it) => !it.clip) ? 0.08 : 0;
  const weight = Math.min(1, coverage * (0.12 + contrast * 0.9 + sat * 0.45) + detail * 0.55 + outsideItems);
  return { weight, coverage, detail, contrast, buckets, painted, light: inside ? lightSum / inside / 255 : 1 };
}

/** Merge per-pixel buckets into a small palette with shares of the painted area. */
function palette(measures) {
  const all = new Map();
  let total = 0;
  for (const m of measures) {
    for (const [k, b] of m.buckets) {
      const t = all.get(k) || { n: 0, r: 0, g: 0, b: 0 };
      t.n += b.n; t.r += b.r; t.g += b.g; t.b += b.b;
      all.set(k, t);
      total += b.n;
    }
  }
  if (!total) return [];
  const list = [...all.values()].map((b) => ({ n: b.n, r: b.r / b.n, g: b.g / b.n, b: b.b / b.n })).sort((a, b) => b.n - a.n);
  const clusters = [];
  for (const c of list) {
    const near = clusters.find((k) => Math.hypot(k.r - c.r, k.g - c.g, k.b - c.b) < 58);
    if (near) {
      const n = near.n + c.n;
      near.r = (near.r * near.n + c.r * c.n) / n;
      near.g = (near.g * near.n + c.g * c.n) / n;
      near.b = (near.b * near.n + c.b * c.n) / n;
      near.n = n;
    } else clusters.push({ ...c });
  }
  return clusters
    .map((k) => ({ hex: rgbToHex(k), share: k.n / total, light: luma(k.r, k.g, k.b) / 255, hsv: rgbToHsv(k) }))
    .filter((k) => k.share >= 0.03)
    .sort((a, b) => b.share - a.share)
    .slice(0, 6);
}

function harmony(pal) {
  const chroma = pal.filter((p) => p.hsv.s > 0.22 && p.hsv.v > 0.2 && p.share > 0.05);
  if (!pal.length) return null;
  if (!chroma.length) return { name: 'Neutral', note: 'nudes, whites, greys or black' };
  if (chroma.length === 1) return { name: pal.length > 1 ? 'Neutral plus pop' : 'Single colour', note: 'one colour carries the set' };
  const hues = chroma.map((c) => c.hsv.h);
  const dist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  let max = 0;
  for (const a of hues) for (const b of hues) max = Math.max(max, dist(a, b));
  if (max < 25) return { name: 'Monochrome', note: 'one hue in different values' };
  if (max < 70) return { name: 'Analogous', note: 'neighbouring hues' };
  if (max > 150 && chroma.length === 2) return { name: 'Complementary', note: 'opposite hues; let one lead' };
  return { name: 'Mixed', note: 'several unrelated hues' };
}

function handFindings(hand, ms, out) {
  const name = hand === 'R' ? 'right' : 'left';
  const w = ms.map((m) => m.weight);
  const sorted = [...w].sort((a, b) => a - b);
  const median = sorted[2];
  const heroes = w.map((x, i) => (x > median + 0.16 ? i : -1)).filter((i) => i >= 0);
  const spread = sorted[4] - sorted[0];

  // focal point
  if (heroes.length === 0 && spread < 0.12 && median > 0.05) {
    out.push({ level: 'tip', topic: 'focal', text: `No focal point on the ${name} hand: every nail carries similar weight. That suits a clean, regular set. For an art set, choose a hero nail (the ring is the classic choice) and give it more contrast or detail.` });
  } else if (heroes.length === 1 || heroes.length === 2) {
    const names = heroes.map((i) => FINGERS[i].toLowerCase()).join(' and ');
    const adjacent = heroes.length === 2 && Math.abs(heroes[0] - heroes[1]) === 1;
    if (adjacent) out.push({ level: 'consider', topic: 'focal', text: `The ${names} accents sit side by side on the ${name} hand and read as one heavy block. Separating them (index and ring, or thumb and ring) spreads the interest.` });
    else out.push({ level: 'good', topic: 'focal', text: `Clear focal point on the ${name} hand: ${names}.` });
  } else if (heroes.length >= 3) {
    out.push({ level: 'consider', topic: 'focal', text: `${heroes.length} statement nails on the ${name} hand compete for attention. Keep one hero and turn the others into simpler echoes of it.` });
  }

  // left/right of the middle finger
  const L = w[0] * 0.8 + w[1], R = w[3] + w[4] * 0.8;
  const diff = Math.abs(L - R);
  if (diff > 0.45 && diff / Math.max(0.3, L + R) > 0.4) {
    const heavy = L > R ? 'thumb and index' : 'ring and pinky';
    const light = L > R ? 'ring or pinky' : 'thumb or index';
    out.push({ level: 'consider', topic: 'balance', text: `The ${name} hand leans towards the ${heavy} side. Add a lighter echo on the ${light}, or move some detail across the middle finger.` });
  } else if (median > 0.05 || heroes.length) {
    out.push({ level: 'good', topic: 'balance', text: `The ${name} hand's weight is balanced either side of the middle finger.` });
  }

  // rhythm
  const close = (a, b) => Math.abs(a - b) < 0.1;
  if (spread < 0.1 && median > 0.05) out.push({ level: 'info', topic: 'rhythm', text: `Rhythm on the ${name} hand: regular, with the same weight on every nail.` });
  else if (close(w[0], w[2]) && close(w[2], w[4]) && close(w[1], w[3]) && Math.abs(w[1] - w[2]) > 0.15) out.push({ level: 'info', topic: 'rhythm', text: `Rhythm on the ${name} hand: alternating.` });
  else {
    const light = ms.map((m) => m.light);
    const up = light.every((v, i) => i === 0 || v >= light[i - 1] - 0.01), down = light.every((v, i) => i === 0 || v <= light[i - 1] + 0.01);
    if ((up || down) && Math.abs(light[4] - light[0]) > 0.2) out.push({ level: 'info', topic: 'rhythm', text: `Rhythm on the ${name} hand: progressive, stepping ${down ? 'darker' : 'lighter'} towards the pinky.` });
  }
}

/**
 * Analyses the editor's current set.
 * Returns { hands: { R: [weights], L: [weights] }, palette, harmony, findings, empty }
 */
export function analyse(editor, gels = []) {
  const res = { hands: {}, findings: [], palette: [], harmony: null, empty: true };
  const used = {};
  const allMeasures = [];
  for (const h of ['R', 'L']) {
    const ms = editor.hands[h].map((n, i) => measure(n, n.shape || editor.shape, n.length || editor.length, i));
    res.hands[h] = ms.map((m) => m.weight);
    used[h] = ms.some((m) => m.painted > 0);
    if (used[h]) allMeasures.push(...ms);
    res[h] = ms;
  }
  if (!used.R && !used.L) return res;
  res.empty = false;

  for (const h of ['R', 'L']) if (used[h]) handFindings(h, res[h], res.findings);

  // two hands
  if (used.R !== used.L) {
    const missing = used.R ? 'left' : 'right';
    res.findings.push({ level: 'tip', topic: 'balance', text: `Only one hand is designed. Use "Mirror to other hand" for a matching ${missing} hand, or echo the palette with the hero moved to a different finger.` });
  } else {
    const tR = res.hands.R.reduce((a, b) => a + b, 0), tL = res.hands.L.reduce((a, b) => a + b, 0);
    if (Math.abs(tR - tL) > 0.6) res.findings.push({ level: 'consider', topic: 'balance', text: `The ${tR > tL ? 'right' : 'left'} hand is noticeably heavier. In photos with both hands, the lighter one will look unfinished. Add an accent there or simplify the heavier hand.` });
    else res.findings.push({ level: 'good', topic: 'balance', text: 'Both hands carry similar weight, so they will photograph well together.' });
  }

  // colour
  const pal = palette(allMeasures);
  res.palette = pal.map((p) => {
    const g = gels.find((x) => colourDist(x.hex, p.hex) < 18);
    return { ...p, name: g ? g.name : '' };
  });
  res.harmony = harmony(pal);
  if (pal.length) {
    const top = pal[0].share;
    if (pal.length >= 3 && top < 0.4) res.findings.push({ level: 'consider', topic: 'colour', text: `No colour clearly leads: the biggest takes only ${Math.round(top * 100)}% of the painted area. Let one colour dominate (around 60%) with a supporting colour and a small accent.` });
    else if (pal.length >= 2) res.findings.push({ level: 'good', topic: 'colour', text: `Clear colour hierarchy: the main colour covers ${Math.round(top * 100)}% of the painted area.` });
    if (pal.length >= 6) res.findings.push({ level: 'consider', topic: 'colour', text: 'Six or more distinct colours. Unless it is a deliberate rainbow or skittle set, cutting one or two will make it look more considered.' });
    const lights = pal.filter((p) => p.share > 0.05).map((p) => p.light);
    if (lights.length >= 2 && Math.max(...lights) - Math.min(...lights) < 0.14) res.findings.push({ level: 'consider', topic: 'colour', text: 'Your colours are all a similar lightness, so detail will blur from a distance. Make the art colour clearly lighter or darker than the base.' });
  }

  // unity: does each hero share a colour with the rest?
  for (const h of ['R', 'L']) {
    if (!used[h]) continue;
    const ms = res[h];
    const w = res.hands[h];
    const median = [...w].sort((a, b) => a - b)[2];
    ms.forEach((m, i) => {
      if (w[i] <= median + 0.16) return;
      const own = dominantColours(m);
      const others = ms.filter((_, j) => j !== i).flatMap(dominantColours);
      const shared = own.some((c) => others.some((o) => colourDist(c, o) < 60));
      // a pop against neutrals, or a hue related to the rest, still reads as intentional
      const hsv = (h) => rgbToHsv({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });
      const ownHues = own.map(hsv).filter((c) => c.s > 0.3 && c.v > 0.2).map((c) => c.h);
      const otherHues = others.map(hsv).filter((c) => c.s > 0.15 && c.v > 0.2).map((c) => c.h);
      const hueDist = (x, y) => { const d = Math.abs(x - y) % 360; return d > 180 ? 360 - d : d; };
      const related = !otherHues.length || !ownHues.length || ownHues.some((h) => otherHues.some((o) => hueDist(h, o) <= 45));
      if (own.length && !shared && !related) res.findings.push({ level: 'consider', topic: 'unity', text: `The ${h === 'R' ? 'right' : 'left'} ${FINGERS[i].toLowerCase()} shares no colour with the other nails, so it can look disconnected. Repeat one of its colours elsewhere, even as a dot or thin line.` });
    });
  }

  // scale on short nails
  if (editor.length === 'short') {
    const busy = allMeasures.filter((m) => m.detail > 0.45).length;
    if (busy >= 4) res.findings.push({ level: 'consider', topic: 'scale', text: 'Lots of fine detail on short nails. Keep detailed art to one or two nails per hand so each design has room to read.' });
  }
  // shape and wear guidance (common technician training)
  const label = (id) => (SHAPES.find((s) => s.id === id) || {}).label || id;
  const isFeature = (id) => !!(SHAPES.find((s) => s.id === id) || {}).feature;
  if (editor.shape === 'square' && editor.length === 'short') {
    res.findings.push({ level: 'tip', topic: 'shape', text: 'Short square nails can make hands look blunt. Squoval or round give a softer, longer-looking result at the same length.' });
  }
  if (isFeature(editor.shape)) {
    res.findings.push({ level: 'tip', topic: 'shape', text: `${label(editor.shape)} is a feature shape: striking for an event, but less practical for everyday wear. Many artists keep feature shapes to one accent nail per hand.` });
  } else {
    for (const h of ['R', 'L']) {
      if (!used[h]) continue;
      const n = editor.hands[h].filter((x) => x.shape && isFeature(x.shape)).length;
      if (n > 2) res.findings.push({ level: 'consider', topic: 'shape', text: `${n} feature-shaped nails on the ${h === 'R' ? 'right' : 'left'} hand. Feature shapes work best as one or two accents, so they read as special.` });
    }
  }
  if (editor.length === 'xlong' && ['oval', 'stiletto', 'mountain', 'almond'].includes(editor.shape)) {
    res.findings.push({ level: 'info', topic: 'shape', text: `At extra-long lengths, ${label(editor.shape).toLowerCase()} has little straight sidewall, which makes it weaker. Square, squoval and coffin sides are stronger if the client is hard on their nails.` });
  }
  const tricky = res.palette.filter((p) => p.share > 0.2 && ((p.light > 0.92 && p.hsv.s < 0.1) || p.light < 0.13));
  if (tricky.length) {
    res.findings.push({ level: 'info', topic: 'wear', text: 'White and very dark shades are among the hardest to apply cleanly, and they need a flawless finish to look good. Allow extra appointment time for them.' });
  }
  const order = { consider: 0, tip: 1, good: 2, info: 3 };
  res.findings.sort((a, b) => order[a.level] - order[b.level]);
  return res;
}

function dominantColours(m) {
  if (!m.painted) return [];
  return [...m.buckets.values()]
    .filter((b) => b.n / m.painted > 0.12)
    .map((b) => rgbToHex({ r: b.r / b.n, g: b.g / b.n, b: b.b / b.n }));
}

function colourDist(a, b) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
