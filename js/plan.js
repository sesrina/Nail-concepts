// "How to recreate": turns a set's layers and design pieces into an efficient application order.
// Steps follow the technical order of a gel service (prep, base, colour, art, top coat, powders,
// 3D gel) and batch work by product so each colour is opened once and lamp cycles are shared.
import { FINGERS, SHAPES, LENGTHS } from './nails.js';
import { hexToRgb, rgbToHsv } from './colour.js';

/** A plain colour name for a hex code ("navy", "light lilac", "nude") when it isn't one of your gels. */
export function colourName(hex) {
  const { h, s, v } = rgbToHsv(hexToRgb(hex));
  if (s < 0.12) return v > 0.93 ? 'white' : v > 0.75 ? 'light grey' : v > 0.45 ? 'grey' : v > 0.18 ? 'charcoal' : 'black';
  if (h < 45 && s < 0.45 && v > 0.65) return v > 0.88 ? 'nude' : 'beige';
  if (h >= 20 && h < 45 && v < 0.62) return 'brown';
  const hues = [[12, 'red'], [22, 'coral'], [42, 'orange'], [52, 'gold'], [68, 'yellow'], [85, 'lime'], [160, 'green'], [185, 'teal'], [205, 'sky blue'], [245, 'blue'], [275, 'purple'], [300, 'lilac'], [335, 'pink'], [350, 'rose'], [361, 'red']];
  let base = hues.find(([to]) => h < to)[1];
  if (base === 'blue' && v < 0.45) base = 'navy';
  if (base === 'red' && v < 0.5) base = 'burgundy';
  if ((base === 'purple' || base === 'lilac') && v < 0.35) base = 'plum';
  if (base === 'gold' && s < 0.5 && v > 0.8) base = 'champagne';
  if (v < 0.24) { if (['pink', 'rose', 'lilac', 'purple'].includes(base)) return 'plum'; if (base === 'red' || base === 'coral') return 'burgundy'; if (['blue', 'sky blue', 'teal'].includes(base)) return 'navy'; if (base === 'green' || base === 'lime') return 'forest green'; return 'black'; }
  const tone = v < 0.3 ? 'deep ' : v > 0.85 && s < 0.35 ? 'light ' : s < 0.3 ? 'soft ' : '';
  return (base === 'navy' || base === 'burgundy' || base === 'plum') ? base : tone + base;
}
import { STAMPS, PATTERNS, GEL3D, GEMS, is3D, isPattern, isGem } from './art.js';

// How the core steps read for each product system
const SYSTEMS = {
  gel: { name: 'gel polish', base: 'Thin base coat on every nail; cure.', coat: 'Two thin coats, curing after each.', top: 'No-wipe top coat, capping the free edge; cure.', lamp: true },
  biab: { name: 'BIAB / builder gel', base: 'Builder gel (BIAB): a thin scrub-in layer, then float a bead to build the apex for strength; cure and refine the shape.', coat: 'Two thin coats of gel colour, curing after each.', top: 'No-wipe top coat, capping the free edge; cure.', lamp: true },
  acrylic: { name: 'acrylic', base: 'Primer, then build the acrylic overlay or extensions bead by bead; let it set, file to shape and buff smooth. Colour then goes on with gel polish.', coat: 'Gel polish: two thin coats, curing after each.', top: 'No-wipe top coat, capping the free edge; cure.', lamp: true },
  dip: { name: 'dip powder', base: 'Base resin and two or three dips in clear powder; activator, then file and buff.', coat: 'Resin then dip in the colour powder, twice; activator when done.', top: 'Dip top coat, two coats.', lamp: false },
  polish: { name: 'regular polish', base: 'Base coat on every nail; let it dry.', coat: 'Two thin coats, letting each dry.', top: 'Quick-dry top coat over everything.', lamp: false },
};

const label = (h, i) => (h === 'R' ? 'R ' : 'L ') + FINGERS[i].toLowerCase();
const POWDERS = ['chrome', 'glazed', 'holo'];
const FX_NAME = { cateye: 'cat eye gel', glitter: 'glitter gel', shimmer: 'shimmer gel', jelly: 'jelly (sheer) gel', chrome: 'chrome powder', glazed: 'pearl (glazed) chrome powder', holo: 'holographic powder' };
const MAGNET = {
  classic: 'hold the magnet at an angle across the nail for a diagonal band',
  vertical: 'hold the magnet along the length, centred, for a narrow line',
  french: 'hold the magnet at the free edge to pull the shine to the tip',
  velvet: 'move the magnet in small circles over the whole nail, then pull it away slowly for an all-over velvet',
  double: 'use a double-line magnet, or pass a single magnet twice, for two bands',
  aura: 'hold the magnet directly under the centre of the nail for a glow',
};
const SHAPE_STEP = {
  french: ['French tips', 'Paint the smile line with a liner or angled brush, then fill the tip. A silicone stamper is faster for a full set.', 2.5],
  halfmoon: ['Half moons', 'Paint the moon at the cuticle with a small round brush. Leaving it bare (negative space) is quicker: paint around it.', 2.5],
  dot: ['Dots', 'Dotting tool; reload for every dot so they stay the same size.', 1],
  line: ['Lines', 'Striper or long liner brush in one confident stroke.', 1.5],
};
const STAMP_HOW = {
  heart: ['dotting tool', 2], star: ['detail brush', 2], flower: ['dotting tool (petals) + small dot centre', 4], daisy: ['dotting tool or detail brush', 4],
  swirl: ['liner brush', 2], wave: ['liner brush', 2], leaf: ['detail brush', 3], sparkle: ['liner brush', 2], butterfly: ['detail brush', 6], bow: ['detail brush', 5],
  cherries: ['dotting tool for the cherries, liner for stems', 3], strawberry: ['detail brush, then tiny dots for seeds', 4], lemon: ['detail brush (slice) + liner for segments', 4], orange: ['detail brush (slice) + liner for segments', 4],
  blueberries: ['dotting tool, then a tiny dark star on each', 3], tulip: ['detail brush', 3], rose: ['detail brush: a dot, then curved strokes around it', 4], smiley: ['dotting tool + liner', 3],
  starfish: ['detail brush, then small dots', 4], shell: ['detail brush + liner for ridges (or 3D gel ridges)', 4], flame: ['liner brush, pulling each tongue up', 4], cloud: ['dotting tool (overlapping dots)', 2],
  ladybug: ['dotting tool + liner', 3], bee: ['detail brush + liner', 4], evileye: ['dotting tools in 4 sizes, largest first', 3], moon: ['detail brush + dotting tool for the star', 2], bolt: ['detail brush', 2], sun: ['dotting tool + liner for the rays', 3], lips: ['detail brush', 3], sakura: ['detail brush, one petal at a time', 4], sunflower: ['detail brush + dotting tool for the centre', 5], snowflake: ['liner brush', 3], eightball: ['dotting tool + liner', 3],
  staroutline: ['liner brush', 2], heartoutline: ['liner brush', 2],
};
const PATTERN_HOW = {
  marble: ['Marble', 'Blooming gel over a white or sheer base, then drop and drag veins with a fine brush; cure.', 6],
  swirls: ['Swirl lines', 'Liner brush, one colour at a time; curing between colours keeps the lines crisp.', 5],
  leopard: ['Leopard', 'Spots first with a detail brush, then broken outlines around each spot with a liner.', 8],
  tortoise: ['Tortoiseshell', 'Sheer amber jelly, brown spots, cure, then a second jelly coat and smaller spots for depth.', 6],
  zebra: ['Zebra', 'Tapered stripes with a liner brush, pressing down mid-stroke and lifting at the ends.', 6],
  checks: ['Checks', 'Striping tape or a flat brush; mark the grid lightly before filling.', 6],
  polka: ['Polka dots', 'Dotting tool in rows; offset every other row.', 4],
  ombre: ['Ombré', 'Sponge or blend with a flat brush, cure, then repeat for a smoother fade.', 4],
  aura: ['Aura', 'Airbrush, or dab colour in the centre with a sponge and diffuse outwards.', 4],
  cow: ['Cow print', 'Irregular blobs with a detail brush, varying the size; leave plenty of white between.', 5],
  tiger: ['Tiger stripes', 'Liner brush from the sidewalls inwards, pressing then lifting to a point; add a few forks.', 6],
  cheetah: ['Cheetah', 'Small irregular spots with a detail brush, evenly spaced; vary the shapes.', 5],
  dalmatian: ['Dalmatian', 'Dotting tools in two or three sizes; keep the spots round-ish and spaced out.', 3],
  snake: ['Snakeskin', 'Darker diamond blotches first, then a stamping plate or a fine liner for the pale scale grid over the top; seal with gloss.', 8],
  croc: ['Croc', 'Draw the scale outlines with a thick, non-levelling gel or builder so they stay raised, cure, then shade with a darker gel in the gaps.', 9],
  giraffe: ['Giraffe', 'Patches with a detail brush, leaving even pale gaps between them.', 6],
  vbands: ['Vertical bee stripes', 'Thick black stripes from cuticle to tip with a flat brush or striping tape over yellow, evenly spaced.', 4],
  bands: ['Bee stripes', 'Thick black bands with a flat brush or striping tape over yellow, curving them slightly with the nail.', 4],
  fawn: ['Deer (fawn) print', 'Warm brown base, cure, then soft cream spots with a dotting tool in loose rows either side of the centre, bigger in the middle; tap the edges softer with a clean brush.', 5],
  gingham: ['Gingham', 'Sheer colour stripes one way, cure, then across: the overlaps go darker by themselves. Striping tape helps.', 7],
  stripes: ['Candy stripes', 'Striping tape or a long striper brush, evenly spaced.', 5],
  waves: ['Retro waves', 'Liner or flat brush in wavy bands, alternating two shades.', 6],
};
const GEL3D_HOW = 'Clear builder or 3D/emboss gel: pick up a bead with a dotting tool or detail brush, place it and cure straight away before it levels (1–2 nails at a time). Pull drips and raised lines with a liner brush.';

function listNails(nails) {
  const all = new Set(nails);
  if (all.size === 10) return 'all 10 nails';
  const parts = [];
  for (const h of ['R', 'L']) {
    const hand = [0, 1, 2, 3, 4].map((i) => label(h, i));
    if (hand.every((n) => all.has(n))) {
      parts.push(h === 'R' ? 'right hand' : 'left hand');
      hand.forEach((n) => all.delete(n));
    }
  }
  const rest = [...all];
  const text = [...parts, ...rest].join(' + ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function buildPlan(editor, meta, gels = []) {
  const SYS = SYSTEMS[meta.system] || SYSTEMS.gel;
  let gelOnly = false;
  const name = (hex) => (hex ? (gels.find((g) => g.hex === hex) || {}).name || colourName(hex) : 'clear');
  const steps = new Map(); // key -> { order, title, detail, colour, nails:Set, minutes }
  // which step first shows each layer and piece, so the plan can picture the set after every step
  const reveal = new Map();
  let cur = null;
  const add = (key, order, title, detail, nail, minutes, colour = null) => {
    let s = steps.get(key);
    if (!s) steps.set(key, (s = { key, order, title, detail, colour, nails: new Set(), minutes: 0 }));
    if (cur && !(reveal.has(cur) && reveal.get(cur).order <= s.order)) reveal.set(cur, s);
    if (nail) s.nails.add(nail);
    s.minutes += minutes;
  };
  const designed = [];
  let powderNails = new Set(), isolatedPowder = false, threeD = false, cateye = false, colours = new Set();
  const finishes = { glossy: new Set(), matte: new Set() };

  for (const h of ['R', 'L']) {
    editor.hands[h].forEach((n, i) => {
      if (!n.hasContent()) return;
      const nl = label(h, i);
      designed.push(nl);
      finishes[n.finish === 'matte' ? 'matte' : 'glossy'].add(nl);
      n.layers.forEach((layer, li) => {
        if (!layer.visible) return;
        cur = layer;
        const base = 30 + li * 10;
        for (const op of layer.ops) {
          if (op.colour) colours.add(op.colour);
          if (op.op === 'fill') add(`fill|${li}|${op.colour}`, base, `Colour: ${name(op.colour)}`, SYS.coat, nl, 2, op.colour);
          else if (op.op === 'gradient') add(`grad|${li}|${op.colour}|${op.colour2}`, base + 0.5, `Gradient: ${name(op.colour)} to ${name(op.colour2)}`, 'Sponge both colours on and dab where they meet (or blend with a flat brush); cure, then repeat once for a smoother fade.', nl, 4, op.colour);
          else if (op.op === 'aura') add(`aura|${li}|${op.colour}`, base + 1, `Aura centre: ${name(op.colour)}`, 'Over the cured base, dab a small amount of colour in the centre with a detail brush, then tap it outwards with a clean, slightly damp sponge or small fluffy brush (or use an airbrush) until there is no hard edge. Cure, and repeat for a deeper centre.', nl, 3, op.colour);
          else if (op.op === 'edge') add(`edge|${li}|${op.colour}`, base + 1, `Edge glow: ${name(op.colour)}`, 'Paint the colour around the edges with a small brush or sponge, then soften it inwards with a clean brush or sponge so it fades into the base (an airbrush is quickest). Cure; repeat for a darker edge.', nl, 3, op.colour);
          else if (op.op === 'outline') add(`outline|${li}|${op.colour}`, base + 5, `Outline: ${name(op.colour)}`, 'With a long liner brush, trace the free edge and sidewalls in one steady line, turning the nail rather than your hand. On press-ons, outline the whole tip edge. Cure, then top coat.', nl, 3, op.colour);
          else if (op.op === 'blend') add(`blend|${li}`, base + 4.5, 'Blended detail', 'Blend the colours while still wet with a clean flat or fan brush, then cure.', nl, 2);
          else if (op.op === 'brush') {
            const B = { liner: ['Liner work', 'Long liner brush: light pressure for fine lines, press down for thicker ones; cure.'], airbrush: ['Airbrush shading', 'Airbrush, or dab with a sponge for a soft fade; build in thin layers and cure.'], sponge: ['Sponged texture', 'Dab with a makeup sponge for a speckled finish; cure.'], flat: ['Flat-brush strokes', 'Flat or angled brush, held at an angle for crisp edges; cure.'], chrome: ['3D chrome lines', 'Pull the lines with a thick, non-levelling gel (3D/emboss gel, builder or a liquid-metal gel) and a liner brush, curing each nail straight away so the lines stay raised. Wipe if tacky. For mirror chrome: brush no-wipe top coat (or chrome base) over the lines only, cure briefly, rub chrome powder onto the lines with a silicone tool, dust off, then seal the lines with top coat. Liquid-metal gel skips the powder: paint, cure, done.'], bloom: ['Blooming gel', 'Over the cured base colour, brush on a thin layer of blooming gel and leave it uncured. Drop the colour on with a dotting tool or detail brush and let it bloom for 5 to 30 seconds (a thicker layer spreads further), then cure to freeze it. For leopard spots, outline the cured blooms with a liner. Work 1 or 2 nails at a time, then finish with a matte or glossy top coat.'] }[op.brush] || ['Freehand detail', 'Detail or liner brush; cure.'];
            if (op.brush === 'bloom') {
              // one blooming-gel step per layer, listing every colour dropped in
              const key = `bloom|${li}`;
              add(key, base + 4, '', B[1], nl, 1.5, op.colour);
              const s = steps.get(key);
              (s.cols ||= new Set()).add(name(op.colour));
              s.title = `${B[0]}: ${[...s.cols].join(', ')}`;
              continue;
            }
            add(`brush|${li}|${op.brush || 'round'}|${op.colour}`, base + 4, `${B[0]}: ${name(op.colour)}`, B[1], nl, op.brush === 'airbrush' ? 3 : op.brush === 'bloom' ? 5 : op.brush === 'chrome' ? 7 : 4, op.colour);
          }
          else if (op.op === 'shape' && SHAPE_STEP[op.kind]) {
            const [t, d, m] = SHAPE_STEP[op.kind];
            add(`shape|${li}|${op.kind}|${op.colour}`, base + 3, `${t}: ${name(op.colour)}`, d + ' Cure.', nl, m, op.colour);
          } else if (op.op === 'effect') {
            if (['cateye', ...POWDERS].includes(op.effect)) gelOnly = true;
            if (POWDERS.includes(op.effect)) {
              powderNails.add(nl);
              if (!op.whole) isolatedPowder = true;
              add(`powder|${op.effect}|${op.whole ? 'full' : 'iso'}`, op.whole ? 310 : 312, `${op.whole ? '' : 'Isolated '}${FX_NAME[op.effect]}`, op.whole ? 'Over the cured no-wipe top coat: rub the powder in with a sponge or silicone tool until it turns mirror-bright, dust off the excess, then seal with top coat and cap the free edge.' : null, nl, 1.5, op.colour);
            } else {
              if (op.effect === 'cateye') cateye = true;
              const how = op.effect === 'cateye'
                ? `Two coats; before curing each, ${MAGNET[op.style || 'classic']} for 5–10 seconds, then cure immediately.`
                : op.effect === 'jelly' ? 'Build in thin coats until the depth looks right; each coat cured.'
                  : op.effect === 'glitter' ? 'Glitter gel, or press loose glitter into a wet layer; cure and cap with clear builder if it feels rough.'
                    : 'Two thin coats, curing after each.';
              add(`fx|${li}|${op.effect}|${op.style || ''}|${op.colour}|${op.whole ? 1 : 0}`, base + 1, `${op.whole ? '' : 'Partial '}${FX_NAME[op.effect]}${op.effect === 'cateye' ? ` (${op.style || 'classic'})` : ''}: ${name(op.colour)}`, op.whole ? how : `Paint only the design area with a detail brush. ${how}`, nl, op.effect === 'cateye' ? 3 : 2, op.colour);
            }
          } else if (op.op === 'art') {
            add(`merged|${li}|${op.art}|${op.colour}`, base + 5, `Painted ${op.art}: ${name(op.colour)}`, 'Hand-paint with a detail brush; cure.', nl, 4, op.colour);
          } else if (op.op === 'photo') {
            add('photo', 215, 'Reference artwork', 'Hand-paint from the reference photo, or use a decal/sticker cut to shape.', nl, 8);
          }
        }
      });
      cur = null;
      for (const it of n.items) {
        cur = it;
        if (it.hidden) continue;
        if (it.type === 'cut') { add('freehand', 214, 'Freehand detail', 'Paint with a detail brush; cure.', nl, 4); continue; }
        if (it.type !== 'art') { add('photo', 215, 'Reference artwork', 'Hand-paint from the reference photo, or use a decal/sticker cut to shape.', nl, 8); continue; }
        if (it.colour) colours.add(it.colour);
        if (it.art && it.art.startsWith('b_')) {
          const FS = { deepround: 'deep round', deepalmond: 'deep almond', thinalmond: 'deep thin almond', thin: 'thin classic', y2k: 'Y2K', oldschool: 'old school', deepv: 'deep V', figure8: 'figure 8' };
          if (it.art === 'b_french') {
            const st = FS[it.style] || it.style || 'deep round';
            add(`bfr|${it.style}|${it.dbl ? 1 : 0}|${it.colour}`, 205, `French tips (${st}${it.dbl ? ', double line' : ''}): ${name(it.colour)}`,
              `Paint the smile line with a liner or angled brush, following the ${st} shape, then fill the tip; a silicone stamper is faster for a full set.${it.dbl ? ' For the double line, leave a thin even gap of bare nail inside the tip (or paint it back in with your base colour).' : ''}`, nl, 3, it.colour);
          } else if (it.art === 'b_halfmoon') add(`bhm|${it.colour}`, 205, `Half moons: ${name(it.colour)}`, SHAPE_STEP.halfmoon[1], nl, 2.5, it.colour);
          else if (it.art === 'b_outline') add(`bout|${it.colour}`, 213, `Border: ${name(it.colour)}`, 'With a long liner brush, trace the free edge and sidewalls in one steady line, turning the nail rather than your hand; cure.', nl, 3, it.colour);
          else if (it.art === 'b_line') add(`bline|${it.colour}`, 211, `Lines: ${name(it.colour)}`, SHAPE_STEP.line[1], nl, 1.5, it.colour);
          else add(`bdot|${it.colour}`, 211, `Dots: ${name(it.colour)}`, SHAPE_STEP.dot[1], nl, 1, it.colour);
          continue;
        }
        if (it.art === 'text') {
          add(`text|${it.colour}`, 212, `Lettering: ${name(it.colour)}`, 'A fine liner brush, or nail stickers or stamping for crisp letters; cure.', nl, 4, it.colour);
          continue;
        }
        if (isGem(it.art)) {
          gelOnly = true;
          const lbl = ((GEMS.find((g) => g.id === it.art) || {}).label || 'gem').toLowerCase();
          add('gems', 316, 'Gems and charms', 'Place each piece with gem glue or a dot of builder gel and cure, then run top coat around the base of each piece (not over the stones) and cure.', nl, 1.5);
          (steps.get('gems').pieces = steps.get('gems').pieces || new Set()).add(lbl);
          continue;
        }
        if (isPattern(it.art)) {
          const [t, d, m] = PATTERN_HOW[it.art];
          add(`pat|${it.art}|${it.colour}`, 200, `${t}: ${name(it.colour)}`, d, nl, m, it.colour);
        } else if (is3D(it.art)) {
          threeD = true;
          gelOnly = true;
          const lbl = (GEL3D.find((g) => g.id === it.art) || {}).label || '3D gel';
          add(`3d|${it.colour || 'clear'}`, 320, `3D gel${it.colour ? ` (tinted ${name(it.colour)})` : ' (clear)'}`, GEL3D_HOW, nl, 2);
          steps.get(`3d|${it.colour || 'clear'}`).pieces = (steps.get(`3d|${it.colour || 'clear'}`).pieces || new Set()).add(lbl.toLowerCase());
        } else {
          const [tool, m] = STAMP_HOW[it.art] || ['detail brush', 3];
          const lbl = ((STAMPS.find((s) => s.id === it.art) || {}).label || it.art).toLowerCase();
          // group by colour so each bottle is opened once
          add(`stamp|${it.colour}`, 210, `Designs in ${name(it.colour)}`, null, nl, m, it.colour);
          const s = steps.get(`stamp|${it.colour}`);
          (s.pieces = s.pieces || new Map()).set(lbl, tool);
        }
      }
    });
  }

  cur = null;
  if (!designed.length) return { empty: true };

  // fixed stages
  const shape = (SHAPES.find((s) => s.id === editor.shape) || {}).label || '';
  const len = (LENGTHS.find((l) => l.id === editor.length) || {}).label || '';
  const presson = editor.skin === 'presson';
  const sizes = meta.sizes && ['R', 'L'].map((h) => (meta.sizes[h] || []).some((x) => x !== '') ? `${h === 'R' ? 'right' : 'left'} ${meta.sizes[h].map((x) => x || '–').join('·')}` : null).filter(Boolean).join(', ');
  const feature = [];
  for (const h of ['R', 'L']) editor.hands[h].forEach((n, i) => { if (n.shape && n.shape !== editor.shape) feature.push(`${label(h, i)} ${(SHAPES.find((s) => s.id === n.shape) || {}).label}`); });
  add('prep', 10, presson ? 'Prep the press-on tips' : 'Prep',
    (presson
      ? `Choose tips${sizes ? ` (sizes ${sizes})` : ''}, file to ${len.toLowerCase()} ${shape.toLowerCase()}${feature.length ? `, with ${feature.join(', ')}` : ''}. Lightly buff the surface, dehydrate, and mount the tips on sticks in order so you can work all of them together.`
      : `Push back cuticles, shape to ${len.toLowerCase()} ${shape.toLowerCase()}${feature.length ? ` (feature nails: ${feature.join(', ')})` : ''}, lightly buff and dehydrate.`),
    null, presson ? 8 : 12);
  add('base', 20, meta.system === 'biab' ? 'Builder gel base' : meta.system === 'acrylic' ? 'Acrylic' : meta.system === 'dip' ? 'Dip base' : 'Base coat', SYS.base, null, meta.system === 'acrylic' ? 35 : meta.system === 'biab' ? 15 : meta.system === 'dip' ? 20 : 5);
  for (const nl of finishes.glossy) add('top-gloss', 300, 'Glossy top coat', SYS.top + (powderNails.size ? ' On powder nails, cure fully before the powder step.' : ''), nl, 0.5);
  for (const nl of finishes.matte) add('top-matte', 305, 'Matte top coat', 'Matte top coat; cure. Any chrome or 3D gel goes on after this, so it stays shiny against the matte.', nl, 0.4);
  if (steps.has('top-gloss')) steps.get('top-gloss').minutes += 2;
  if (steps.has('top-matte')) steps.get('top-matte').minutes += 2;
  if (isolatedPowder) {
    const s = steps.get([...steps.keys()].find((k) => k.endsWith('|iso')));
    s.detail = 'Isolated chrome (powder on part of the nail only): '
      + '1) finish and cure everything underneath; '
      + '2) seal the whole nail with no-wipe top coat (or matte top coat for a matte background) and cure fully, so powder can’t cling outside the design; '
      + '3) paint the design (tip, lines, shapes) with a thin chrome base: no-wipe top coat, chrome/liner gel or a gel with a tacky layer, using a liner or detail brush; cure as the brand directs (often short, so it stays receptive); '
      + '4) rub the powder onto the design only with a sponge applicator or silicone tool; '
      + '5) sweep the loose powder away with a soft fluffy brush and clean edges with a small brush; '
      + '6) seal just the design with no-wipe top coat, capping the free edge, and cure. Matte top coat over chrome dulls it, so seal chrome with glossy.';
  }
  add('finish', 400, 'Finish', presson ? 'Clean up, apply cuticle oil to your hands (not the tips), then pack the tips in size order with glue or adhesive tabs, a file and prep pad.' : 'Clean up and apply cuticle oil.', null, 3);

  const all = designed;
  const sorted = [...steps.values()].sort((a, b) => a.order - b.order);
  const stepIndex = new Map(sorted.map((s, k) => [s, k]));
  const ordered = sorted.map((s) => {
    let detail = s.detail;
    if (s.pieces instanceof Map) detail = [...s.pieces].map(([p, tool]) => `${p}: ${tool}`).join('; ') + '. Paint everything in this colour together, then cure.';
    else if (s.pieces instanceof Set) detail = `${[...s.pieces].join(', ')}. ${detail}`;
    if (!SYS.lamp && detail) detail = detail.replace(/ Cure\./g, ' Let it dry.').replace(/; cure/g, '; let it dry').replace(/, then cure/g, ', then let it dry').replace(/ curing after each/g, ' letting each dry');
    const nails = s.nails.size ? listNails([...s.nails]) : listNails(all);
    return { title: s.title, detail, nails, colour: s.colour, minutes: Math.round(s.minutes), order: s.order, on: s.nails.size ? [...s.nails] : null, lamp: s.key !== 'prep' && s.key !== 'finish', twoCoats: s.key.startsWith('fill|') && /two/i.test(SYS.coat) };
  });
  const minutes = ordered.reduce((a, s) => a + s.minutes, 0);

  const tips = [];
  tips.push(presson
    ? 'Work on all tips at once on a stand: each colour and each lamp cure covers the whole set.'
    : 'Do four fingers of one hand while the other hand cures, and cure thumbs separately so they sit flat in the lamp.');
  const fillColours = new Set([...steps.keys()].filter((k) => k.startsWith('fill|')).map((k) => k.split('|')[2]));
  if (fillColours.size > 1) tips.push(`${fillColours.size} base colours: apply each one to every nail that needs it before opening the next, rather than finishing nail by nail.`);
  if (cateye) tips.push('Keep the magnet within reach: cat eye has to be magnetised just before each cure, so do one or two nails at a time.');
  if (powderNails.size) tips.push('Powders only stick to a cured no-wipe top coat or a fresh tacky layer; keep them for the end so dust can’t land on wet colour.');
  if (threeD) tips.push('3D gel goes on last, over the cured top coat: place and cure one or two nails at a time so the beads keep their shape.');
  if (finishes.matte.size && (threeD || powderNails.size)) tips.push('Matte areas: apply the matte top coat before 3D gel or chrome, so shiny details pop against it.');
  if (!SYS.lamp && gelOnly) tips.push(`Cat eye, chrome powders, 3D gel and gem gel need gel products and a lamp, so they don\u2019t work with ${SYS.name}. Do those nails in gel, or swap in a shimmer polish, foil or nail stickers.`);
  if (!SYS.lamp) tips.push(`With ${SYS.name}, let each layer dry fully before painting art on top, or the colours will drag.`);
  if (steps.has('photo')) tips.push('Reference artwork is the slowest step; a decal or sticker saves time on busy days.');

  // each layer and piece -> the number of the step that paints it, so pictures add one step at a time
  // Lamp rounds: paint everything you can, then cure once. A step joins the earliest round after the last
  // round that touched any of its nails, so base colours on different nails share one cure, the next layer
  // shares the next cure, and so on. Prep and the finish need no lamp.
  const rounds = [];
  const lastRound = new Map(); // nail -> index of the last round that painted it
  ordered.forEach((st, k) => {
    const nails = st.on || designed;
    if (!st.lamp) { rounds.push({ steps: [k], lamp: false, on: st.on }); for (const n of nails) lastRound.set(n, rounds.length - 1); return; }
    let r = 0;
    for (const n of nails) if (lastRound.has(n)) r = Math.max(r, lastRound.get(n) + 1);
    // never go back before the last no-lamp step (prep) or join a no-lamp round
    while (rounds[r] && !rounds[r].lamp) r++;
    while (rounds.length <= r) rounds.push({ steps: [], lamp: true, on: [] });
    rounds[r].steps.push(k);
    for (const n of nails) lastRound.set(n, r);
  });
  for (const rd of rounds) {
    if (!rd.lamp) continue;
    const all = new Set();
    for (const k of rd.steps) for (const n of ordered[k].on || designed) all.add(n);
    rd.on = [...all];
  }
  const roundOf = new Map();
  rounds.forEach((rd, i) => rd.steps.forEach((k) => roundOf.set(k, i)));
  for (const rd of rounds) rd.twice = rd.steps.some((k) => ordered[k].twoCoats);
  const cures = rounds.reduce((n, rd) => n + (rd.lamp ? (rd.twice ? 2 : 1) : 0), 0);
  if (SYS.lamp) tips.unshift(`${cures} trips to the lamp: each picture-book page is one round. Paint everything on that page, then cure all the nails together.`);
  return { empty: false, steps: ordered, rounds, cures, tips, minutes, nails: designed.length, reveal: new Map([...reveal].map(([k, s]) => [k, roundOf.get(stepIndex.get(s))])) };
}

/** Plain-text version for copying. */
export function planText(plan, meta) {
  const lines = [`${meta.name || 'Nail set'} — how to recreate (about ${plan.minutes} min)`, ''];
  plan.steps.forEach((s, i) => lines.push(`${i + 1}. ${s.title} — ${s.nails}`, `   ${s.detail || ''}`));
  lines.push('', 'Tips:');
  plan.tips.forEach((t) => lines.push(`• ${t}`));
  return lines.join('\n');
}
