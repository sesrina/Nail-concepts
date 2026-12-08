import { Editor, NailState } from './editor.js';
import { PALETTES, LOOKS, CATS, paintLook, planSet, mixMatch, remixPrompt, normaliseRemix } from './looks.js';
import { SHAPES, LENGTHS, FINGERS, SKIN_TONES, FRENCH_STYLES, frenchDefaultY, skinHex, nailPath, NW, NH, HALF } from './nails.js';
import { db, uid, requestPersistence, canvasToBlob, readable } from './store.js';
import { renderExport, renderThumb, renderSocial, renderMood, renderHands } from './exporter.js';
import { MoodBoard, BOARD_BGS, LAYOUTS } from './mood.js';
import { importPhoto, photoURL, thumbURL, PhotoViewer, extractPalette, decodePhoto } from './photos.js';
import { analyse } from './balance.js';
import { Cloud } from './cloud.js';
import { buildPlan, planText } from './plan.js';
import { drawNail, PRESSON, canFlex } from './render.js';
import { EFFECTS, CAT_STYLES } from './effects.js';
import { STAMPS, PATTERNS, GEL3D, GEMS, FONTS, STAMP_DEFAULT, BASICS, isStamp, isPattern, is3D, isGem, makeText, measureText } from './art.js';
import { drawItem } from './render.js';
import { hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, isHex, normaliseHex, STARTER_SWATCHES } from './colour.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const editor = new Editor($('#canvas'));
if (location.hostname === 'localhost') window.__editor = editor; // for automated tests only
window.nailEditor = editor; // handy for debugging

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const newMeta = () => ({ id: uid(), name: '', client: '', date: today(), time: '', notes: '', brief: '', mood: null, credits: {}, board: [], colours: [], sizes: emptySizes(), system: 'gel', created: Date.now() });
function emptySizes() { return { R: ['', '', '', '', ''], L: ['', '', '', '', ''] }; }

let meta = newMeta();
let lostWarned = false; // told once that some photos couldn't be loaded
let boardOn = false; // the brain-dump board is showing
let boardColourPick = false; // the colour sheet was opened from the Board's Colour button
let gels = [];
let prevTool = 'brush';

// ====================================================================== UI sync
function syncUI() {
  const t = editor.tool;
  $$('#toolbar [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $$('#options [data-for]').forEach((el) => {
    el.hidden = !el.dataset.for.split(' ').includes(t);
  });
  if (t === 'photo') {
    $('#photo-none').hidden = !!editor.selected;
    $('#photo-edit').hidden = !editor.selected;
  }
  if (t === 'fill') {
    $('#photo-edit').hidden = !(editor.selected && editor.selected.item.art === 'b_outline');
    if (!$('#photo-edit').hidden) syncItemSliders();
  }
  if (t === 'shape') {
    const k = editor.shapeKind;
    const editing = !!editor.selected && !editor.selected.fresh; // tap a placed design (or a basic piece) to edit it
    // while a design is selected the panel shows its controls instead of the palette
    // a selected basic piece (French, line, dot...) keeps the Art tabs on screen so you can move straight on
    const basicSel = editing && /^b_/.test(editor.selected.item.art || '');
    $('#row-shapes').hidden = editing && !basicSel;
    $('#photo-edit').hidden = !editing;
    $('#row-size').hidden = editing || k === 'french' || k === 'halfmoon' || isPattern(k);
    $('#row-french-style').hidden = editing || k !== 'french';
    $$('#row-french-style [data-fstyle]').forEach((b) => b.classList.toggle('on', b.dataset.fstyle === editor.frenchStyle));
    $('#row-french-style [data-fdouble]').classList.toggle('on', editor.frenchDouble);
    $('#shape-hint').hidden = editing;
    $('#shape-hint').textContent = is3D(k)
      ? 'Clear raised gel: tap to place, or drag to size and angle it. Tap a placed piece and drag its round bottom handle down to stretch it or sideways to curve it. Use current colour tints it like jelly 3D.'
      : isStamp(k)
      ? 'Tap a nail to place it, or drag to set its size and angle. Tap a placed design any time to move, resize, rotate or recolour it.'
      : isPattern(k)
        ? 'Tap a nail to add the pattern, then drag it, scale or rotate it with the corner handle, or change its colour.'
        : {
          dot: 'Tap to place a dot, or drag to size it. Tap it later to change its size.',
          line: 'Drag to draw a straight line. Tap it later to change its length, angle or thickness.',
          french: 'Pick a style (and Double line if you like), then tap a nail. Drag up or down to set the depth. Tap it again any time to change the style, depth or line.',
          halfmoon: 'Tap or drag on the nail to set the moon height.',
        }[k] || '';
  }
  $$('#row-shapes [data-shape]').forEach((b) => b.classList.toggle('on', b.dataset.shape === editor.shapeKind));
  if (t === 'shape') {
    $$('#art-tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === artTab));
    $$('[data-tab-row]').forEach((r) => (r.hidden = r.dataset.tabRow !== artTab || (!!editor.selected && !editor.selected.fresh && /^b_/.test(editor.selected.item.art || ''))));
    $$('#row-fonts [data-font]').forEach((b) => b.classList.toggle('on', b.dataset.font === textFont));
    if (artTab === 'text' && !editor.selected) {
      $('#row-size').hidden = true;
      $('#shape-hint').textContent = 'Type a word or initials, pick a style, then tap Add. Drag it into place and use the corner to size it.';
    }
  }
  $$('#row-brushes [data-brush]').forEach((b) => b.classList.toggle('on', b.dataset.brush === editor.brushType));
  $('#btn-mirror-draw').classList.toggle('on', editor.mirrorDraw);
  $('#brush-hint').textContent = BRUSH_HINT[editor.brushType];
  const blooming = t === 'brush' && editor.brushType === 'bloom';
  $('#bloom-panel').hidden = !blooming;
  if (blooming) $('#row-size').hidden = true;
  syncBloom();
  $$('#seg-fill [data-fill]').forEach((b) => b.classList.toggle('on', b.dataset.fill === editor.fillMode));
  $('#grad-to-row').hidden = editor.fillMode !== 'gradient';
  $('#colour2-swatch').style.setProperty('--c', editor.colour2);
  $('#fill-hint').textContent = {
    gradient: 'Drag across a nail from where the first colour starts to where the second ends. Tap for tip-to-cuticle.',
    aura: 'Aura: a soft, smoky centre. Tap where you want it, or drag outwards to make it bigger. Fill the base colour first.',
    edge: 'Edge glow: colour around the edges that fades towards the middle. Tap a nail, or drag inwards to choose how far it reaches.',
    outline: 'Outline: a neat rim around the whole nail. Tap a nail; the size slider sets the thickness.',
  }[editor.fillMode] || 'Tap inside a nail to fill that area; great for base colour.';
  if (t === 'fill') $('#row-size').hidden = editor.fillMode !== 'outline';
  $('#btn-lasso').classList.toggle('on', editor.lassoMode);
  $('#select-hint').textContent = editor.lassoMode ? 'Draw around the paint you want to move. It becomes a piece you can drag, size and rotate.' : 'Tap any design, photo or cut-out on a nail to move, resize or edit it.';
  $('#btn-guides').classList.toggle('on', editor.guides);
  $$('#row-effects [data-effect]').forEach((b) => b.classList.toggle('on', b.dataset.effect === editor.effect));
  $$('#row-cat-styles [data-style]').forEach((b) => b.classList.toggle('on', b.dataset.style === editor.effectStyle));
  if (t === 'effect') $('#row-cat-styles').hidden = editor.effect !== 'cateye';
  $$('#seg-finish [data-finish]').forEach((b) => b.classList.toggle('on', b.dataset.finish === editor.currentNail.finish));
  $$('#seg-mode [data-mode]').forEach((b) => b.classList.toggle('on', boardOn ? b.dataset.mode === 'board' : b.dataset.mode === editor.mode));
  $$('#seg-hand [data-hand]').forEach((b) => b.classList.toggle('on', b.dataset.hand === editor.hand));
  const shape = SHAPES.find((s) => s.id === editor.shape);
  const len = LENGTHS.find((l) => l.id === editor.length);
  const own = editor.currentNail.shape && SHAPES.find((s) => s.id === editor.currentNail.shape);
  $('#shape-label').textContent = `${shape.label} · ${len.label}` + (own ? ` · ${FINGERS[editor.finger]}: ${own.label}` : '');
  $('#finger-pill').textContent = `${editor.hand === 'R' ? 'Right' : 'Left'} ${FINGERS[editor.finger].toLowerCase()}`;
  $('#nail-nav').hidden = editor.mode !== 'single';
  $('#finger-pill').hidden = true; // nails are labelled on the canvas
  syncLayerChip();
  $('#size').value = editor.size;
  $('#size-out').textContent = Math.round(editor.size);
  const dot = $('#size-dot');
  dot.style.setProperty('--d', Math.max(3, Math.min(40, editor.size * 0.9)) + 'px');
  dot.style.setProperty('--c', t === 'eraser' ? '#d9c3ca' : editor.colour);
  $('#colour-swatch').style.setProperty('--c', editor.colour);
  $('#strength').value = editor.strength;
  syncItemSliders();
}

function syncHistory() {
  $('#btn-undo').disabled = !editor.canUndo;
  $('#btn-redo').disabled = !editor.canRedo;
}

function syncMeta() {
  editor.sizes = meta.sizes;
  editor.requestRender();
  $('#set-name').textContent = meta.name || 'Untitled set';
  const sub = [meta.client, meta.date ? formatDate(meta.date) : ''].filter(Boolean).join(' · ');
  $('#set-sub').textContent = sub || 'Add client & appointment';
}

function formatDate(d) {
  try {
    return new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (_) { return d; }
}

editor.addEventListener('state', syncUI);
editor.addEventListener('itemselect', () => {
  if (editor.tool === 'photo' || editor.tool === 'shape' || editor.tool === 'fill') syncUI();
  else syncItemSliders();
});
editor.addEventListener('history', syncHistory);
editor.addEventListener('change', () => markDirty());
editor.addEventListener('used', (e) => {
  const hex = e.detail;
  if (meta.colours.includes(hex)) return;
  meta.colours.push(hex);
  if (meta.colours.length > 24) meta.colours.shift();
  markDirty();
});

// ====================================================================== tools
$('#toolbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tool]');
  if (!b) return;
  editor.setTool(b.dataset.tool);
  savePrefs();
});

$('#size').addEventListener('input', (e) => {
  editor.size = +e.target.value;
  syncUI();
  savePrefs();
});
$('#strength').addEventListener('input', (e) => { editor.strength = +e.target.value; savePrefs(); });

for (const [row, list] of [['#row-stamps', STAMPS], ['#row-gems', GEMS], ['#row-gel3d', GEL3D], ['#row-patterns', PATTERNS]]) {
  for (const s of list) {
    const b = document.createElement('button');
    b.dataset.shape = s.id;
    b.textContent = s.label;
    $(row).append(b);
  }
}
$('#item-recolour').addEventListener('click', () => editor.recolourItem(editor.colour));
// art category tabs
const TAB_OF = (k) => (['dot', 'line', 'french', 'halfmoon'].includes(k) ? 'basics' : isGem(k) ? 'gems' : is3D(k) ? 'gel' : isPattern(k) ? 'patterns' : k === 'text' ? 'text' : 'designs');
let artTab = 'basics';
$('#art-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  artTab = b.dataset.tab;
  editor.deselect();
  const first = $(`[data-tab-row="${artTab}"] [data-shape]`);
  if (artTab === 'text') editor.shapeKind = 'text';
  else if (first && TAB_OF(editor.shapeKind) !== artTab) editor.shapeKind = first.dataset.shape;
  syncUI();
});
for (const f of FONTS) {
  const b = document.createElement('button');
  b.dataset.font = f.id;
  b.textContent = f.label;
  b.style.fontFamily = f.css;
  $('#row-fonts').append(b);
}
let textFont = 'script';
$('#row-fonts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-font]');
  if (!b) return;
  textFont = b.dataset.font;
  if (editor.selected && editor.selected.item.art === 'text') editor.updateItem(editor.selected.item, { font: textFont, w: measureText(editor.selected.item.text, textFont) });
  syncUI();
});
$('#btn-add-text').addEventListener('click', () => {
  const text = $('#text-input').value.trim();
  if (!text) { $('#text-input').focus(); return; }
  editor.addText(makeText(text, textFont, editor.colour, 120, 400));
  $('#text-input').value = '';
});
$('#item-text').addEventListener('input', (e) => {
  const it = editor.selected && editor.selected.item;
  if (it && it.art === 'text') { it.text = e.target.value; it.w = measureText(it.text, it.font); editor.requestRender(); }
});
$('#item-text').addEventListener('change', () => editor.emit('change'));
// brushes
const BRUSH_HINT = {
  round: 'Round: an even line, like a regular nail art brush.',
  liner: 'Liner: thin and tapered. Move faster for finer lines; great for swirls and stripes.',
  airbrush: 'Airbrush: soft colour that builds up. Hold still to spray a soft dot; go over an area to deepen it.',
  flat: 'Flat: a chisel stroke for smile lines, one-stroke petals and sharp edges.',
  sponge: 'Sponge: speckled colour for ombré and textured looks.',
  bloom: 'Blooming gel: tap or drag to drop colour. It keeps spreading with soft edges, like on real uncured gel, until you tap Cure. Drop more colours to let them mix.',
  chrome: 'Chrome 3D: raised liquid-metal lines for swirls, webs, flames and outlines. Silver or grey gives mirror chrome; pick gold, rose or any colour for tinted metal.',
  blend: 'Blend: smudges paint that is already on the layer, to soften edges or blend two colours.',
};
// ---- blooming gel panel
function syncBloom() {
  $('#bl-thick').value = editor.bloomThick;
  $('#bl-thick-out').textContent = editor.bloomThick < 0.34 ? 'Thin' : editor.bloomThick < 0.67 ? 'Medium' : 'Thick';
  $('#bl-drop').value = editor.bloomDrop;
  $('#bl-drop-out').textContent = editor.bloomDrop < 7 ? 'Small' : editor.bloomDrop < 15 ? 'Medium' : 'Large';
  $('#bl-pig').value = editor.bloomPigment;
  $('#bl-pig-out').textContent = editor.bloomPigment < 0.34 ? 'Sheer' : editor.bloomPigment < 0.67 ? 'Jelly' : 'Pigmented';
  const w = editor.wet;
  $('#btn-cure').disabled = !w;
  const st = $('#bl-status');
  st.textContent = !w ? 'Nothing wet' : w.spreading ? 'Wet · spreading…' : 'Wet · fully spread';
  st.classList.toggle('wet', !!w);
}
editor.addEventListener('wet', syncBloom);
for (const [id, key] of [['#bl-thick', 'bloomThick'], ['#bl-drop', 'bloomDrop'], ['#bl-pig', 'bloomPigment']]) {
  $(id).addEventListener('input', (e) => { editor[key] = +e.target.value; syncBloom(); savePrefs(); });
}
$('#btn-cure').addEventListener('click', () => { if (editor.cure()) toast('Cured: the bloom is frozen into the nail', 'Undo', () => editor.undo()); });
$('#bl-presets').addEventListener('click', (e) => {
  const b = e.target.closest('[data-bpreset]');
  if (!b) return;
  editor.bloomPreset(b.dataset.bpreset);
  toast('Blooming… tap Cure when you like the size');
});
document.addEventListener('visibilitychange', () => { if (document.hidden) editor.cure(); });
window.addEventListener('pagehide', () => editor.cure());
$('#row-brushes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-brush]');
  if (b) { if (b.dataset.brush !== 'bloom') editor.cure(); editor.brushType = b.dataset.brush; syncUI(); savePrefs(); return; }
  if (e.target.closest('#btn-mirror-draw')) { editor.mirrorDraw = !editor.mirrorDraw; syncUI(); toast(editor.mirrorDraw ? 'Mirror on: paint one side, both sides appear' : 'Mirror off'); }
});
// fill: solid or gradient
$('#seg-fill').addEventListener('click', (e) => {
  const b = e.target.closest('[data-fill]');
  if (b) { editor.fillMode = b.dataset.fill; syncUI(); }
});
$('#btn-colour2').addEventListener('click', () => { colourTarget = 'gradient'; openSheet('sheet-colour'); });
// select tool: lasso
$('#btn-lasso').addEventListener('click', () => { editor.lassoMode = !editor.lassoMode; editor.deselect(); syncUI(); });
// guides
$('#btn-guides').addEventListener('click', () => { editor.guides = !editor.guides; editor.requestRender(); syncUI(); });
// "Undone: French tip on ring" so you can see what came back
editor.addEventListener('undone', (e) => {
  const { redo, kind, art, where } = e.detail;
  const name = art && (art === 'photo' ? 'photo' : art === 'text' ? 'words' : (ART_LABEL[art] || art));
  const hands = new Set(where.map((w) => w.hand));
  const on = where.length === 10 ? 'all nails' : where.length === 5 && hands.size === 1 ? `the ${where[0].hand === 'R' ? 'right' : 'left'} hand` : where.length > 1 ? `${where.length} nails`
    : where.length ? `${where[0].hand === 'R' ? 'right' : 'left'} ${FINGERS[where[0].finger].toLowerCase()}` : 'this nail';
  const what = {
    add: redo ? `${name} back` : name,
    remove: redo ? `removing ${name}` : `${name} is back`,
    edit: `change to ${name}`,
    finish: `${art} finish`,
    shape: 'shape change',
    layer: 'layer change',
    paint: 'painting',
  }[kind];
  toast(`${redo ? 'Redone' : 'Undone'}: ${what} on ${on}`, redo ? 'Undo' : 'Redo', () => (redo ? editor.undo() : editor.redo()), 2600);
});
$('#item-dup').addEventListener('click', () => editor.duplicateItem());
$('#item-clear').addEventListener('click', () => editor.recolourItem(null));
// ---- favourites: a heart on Quick looks and French styles puts them first
let favs = { looks: [], french: [] };
const isFav = (kind, id) => favs[kind].includes(id);
function toggleFav(kind, id) {
  favs[kind] = isFav(kind, id) ? favs[kind].filter((x) => x !== id) : [id, ...favs[kind]];
  db.put('kv', favs, 'favs').catch(() => {});
  toast(isFav(kind, id) ? '♥ Added to favourites: it shows first now' : 'Removed from favourites');
}
const favFirst = (kind, list) => [...list.filter((x) => isFav(kind, x.id)).sort((a, b) => favs[kind].indexOf(a.id) - favs[kind].indexOf(b.id)), ...list.filter((x) => !isFav(kind, x.id))];
function heart(kind, id) {
  const h = Object.assign(document.createElement('span'), { className: 'fav' + (isFav(kind, id) ? ' on' : ''), textContent: isFav(kind, id) ? '♥' : '♡' });
  h.setAttribute('role', 'button');
  h.dataset.fav = id;
  h.setAttribute('aria-label', isFav(kind, id) ? 'Remove from favourites' : 'Add to favourites');
  return h;
}
function buildFrenchRows() {
  for (const row of ['#row-french-style', '#item-fstyle']) {
    $(row).innerHTML = '';
    const dbl = Object.assign(document.createElement('button'), { textContent: 'Double line', className: 'toggle' });
    dbl.dataset.fdouble = '1';
    $(row).append(dbl);
    for (const st of favFirst('french', FRENCH_STYLES)) {
      const b = Object.assign(document.createElement('button'), { textContent: st.label });
      b.dataset.fstyle = st.id;
      b.append(heart('french', st.id));
      $(row).append(b);
    }
  }
}
buildFrenchRows();
for (const row of ['#row-french-style', '#item-fstyle']) {
  $(row).addEventListener('click', (e) => {
    const h = e.target.closest('[data-fav]');
    if (!h) return;
    e.stopImmediatePropagation();
    toggleFav('french', h.dataset.fav);
    buildFrenchRows();
    $(row).scrollLeft = 0;
    syncUI();
    if (editor.selected && editor.selected.item.art === 'b_french') syncItemSliders();
  }, true);
}
// restyle the selected French tip
$('#item-fstyle').addEventListener('click', (e) => {
  const sel = editor.selected;
  if (!sel || sel.item.art !== 'b_french') return;
  const it = sel.item;
  const b = e.target.closest('[data-fstyle], [data-fdouble]');
  if (!b) return;
  if (b.dataset.fdouble) { editor.setItemProp('dbl', !it.dbl); editor.frenchDouble = it.dbl; }
  else {
    const n = sel.nail, len = editor.lengthOf(n), top = 545 - ({ short: 255, medium: 330, long: 420, xlong: 510 })[len], L = 545 - top;
    editor.setItemProp('style', b.dataset.fstyle);
    editor.setItemProp('v', (frenchDefaultY(b.dataset.fstyle, top, L) - top) / L); // each style starts at its own depth
    editor.frenchStyle = b.dataset.fstyle;
  }
  editor.commitItemProp();
  syncItemSliders();
  savePrefs();
});
$('#row-french-style').addEventListener('click', (e) => {
  if (e.target.closest('[data-fdouble]')) { editor.frenchDouble = !editor.frenchDouble; syncUI(); savePrefs(); return; }
  const b = e.target.closest('[data-fstyle]');
  if (!b) return;
  editor.frenchStyle = b.dataset.fstyle;
  syncUI();
  savePrefs();
});
$('#row-shapes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shape]');
  if (!b) return;
  editor.shapeKind = b.dataset.shape;
  if (STAMP_DEFAULT[editor.shapeKind]) setColour(STAMP_DEFAULT[editor.shapeKind]); // cherries start red, lemons yellow…
  syncUI();
  savePrefs();
});
for (const fx of EFFECTS) {
  const b = document.createElement('button');
  b.dataset.effect = fx.id;
  b.textContent = fx.label;
  $('#row-effects').append(b);
}
for (const st of CAT_STYLES) {
  const b = document.createElement('button');
  b.dataset.style = st.id;
  b.textContent = st.label;
  $('#row-cat-styles').append(b);
}
{
  const b = Object.assign(document.createElement('button'), { textContent: 'Blooming gel' });
  b.dataset.gotoBloom = '1';
  $('#row-effects').append(b);
}
$('#row-effects').addEventListener('click', (e) => {
  if (e.target.closest('[data-goto-bloom]')) { editor.brushType = 'bloom'; editor.setTool('brush'); syncUI(); savePrefs(); return; }
  const b = e.target.closest('[data-effect]');
  if (!b) return;
  editor.effect = b.dataset.effect;
  syncUI();
  savePrefs();
});
$('#row-cat-styles').addEventListener('click', (e) => {
  const b = e.target.closest('[data-style]');
  if (!b) return;
  editor.effectStyle = b.dataset.style;
  syncUI();
  savePrefs();
});
$('#seg-finish').addEventListener('click', (e) => {
  const b = e.target.closest('[data-finish]');
  if (b) editor.setFinish(b.dataset.finish);
});
$('#btn-finish-all').addEventListener('click', () => {
  editor.setFinish(editor.currentNail.finish, true);
  toast(`Finish set to ${editor.currentNail.finish} on all nails`);
});

// ---- the brain-dump board
const mood = new MoodBoard({
  el: $('#mood'),
  getMeta: () => meta,
  save: () => markDirty(),
  photos: async () => {
    const recs = (await Promise.all(meta.board.map((id) => getPhoto(id)))).filter(Boolean);
    const ok = await Promise.all(recs.map((r) => readable(r.blob)));
    const lost = ok.filter((x) => !x).length;
    if (lost && !lostWarned) {
      lostWarned = true;
      toast(cloud.ready ? `${lost} photo${lost > 1 ? 's' : ''} couldn\u2019t be loaded on this phone. Tap ${lost > 1 ? 'each one' : 'it'}, Take off board, then add ${lost > 1 ? 'them' : 'it'} again from Photos.`
        : 'Some photos are still loading from your account\u2026', null, null, 7000);
    }
    return Promise.all(recs.map(async (r) => ({ id: r.id, url: await thumbURL(r), sticker: !!r.sticker })));
  },
  renderNails: () => renderHands(editor),
  onOpenNails: () => showBoard(false),
  onChange: () => syncMoodTools(),
});
mood.credit = (id) => (meta.credits || {})[id] || null;
mood.penColour = () => editor.colour;
mood.penWidth = 4;
// The Board's toolbar changes with what's selected, Canva-style. Every button says what it does.
let moodPop = null;
function moodBtn(label, fn, cls = '') {
  const b = Object.assign(document.createElement('button'), { className: 'chip ' + cls, textContent: label });
  b.addEventListener('click', fn);
  return b;
}
function syncMoodTools() {
  const bar = $('#mood-tools');
  if (!bar) return;
  bar.innerHTML = '';
  if (mood.drawMode) {
    // drawing: pick a pen, an arrow or the eraser; the pen uses your current colour
    bar.append(Object.assign(document.createElement('span'), { className: 'mood-lbl', textContent: 'Draw' }));
    for (const [mode, label] of [['pen', '✏️ Pen'], ['arrow', '➜ Arrow'], ['erase', '🧽 Eraser']]) bar.append(moodBtn(label, () => mood.setDraw(mode), mood.drawMode === mode ? 'on' : ''));
    const widths = [[2.5, 'Thin'], [4, 'Medium'], [7, 'Thick']];
    const cur = widths.find(([w]) => w === mood.penWidth) || widths[1];
    bar.append(moodBtn('Line: ' + cur[1], () => { mood.penWidth = widths[(widths.indexOf(cur) + 1) % widths.length][0]; syncMoodTools(); }));
    const cb = moodBtn('Colour', () => { boardColourPick = false; colourTarget = 'main'; openSheet('sheet-colour'); });
    cb.prepend(Object.assign(document.createElement('span'), { className: 'swatch sm', style: `--c:${editor.colour}` }));
    bar.append(cb);
    const u = moodBtn('↶ Undo', () => mood.undo()); u.disabled = !mood.undoStack.length;
    bar.append(u, moodBtn('Done', () => mood.setDraw(null), 'primary'));
    $('#mood-tip').textContent = mood.drawMode === 'erase' ? 'Rub over a line to remove it. Two fingers scroll.' : mood.drawMode === 'arrow' ? 'Draw from one thing to another and it ends in an arrow. Two fingers scroll.' : 'Draw anywhere on the board, like a pen. Two fingers scroll.';
    $('#mood-pop').hidden = true;
    return;
  }
  const kind = mood.selectedKind;
  const NAMES = { nails: 'The nails', photo: 'Photo', note: 'Note', text: 'Words', swatch: 'Colour' };
  if (!kind) {
    const u = moodBtn('↶ Undo', () => mood.undo()); u.disabled = !mood.undoStack.length;
    const r = moodBtn('↷ Redo', () => mood.redo()); r.disabled = !mood.redoStack.length;
    // only the everyday buttons; Layout, Background and Credits live under More
    const inMore = ['more', 'layout', 'bg'].includes(moodPop);
    bar.append(u, r,
      moodBtn('Make a post', () => toggleMoodPop('post'), 'primary'),
      moodBtn('More ▾', () => toggleMoodPop(inMore ? null : 'more'), inMore ? 'on' : ''));
  } else {
    const pos = mood.selectedPos || {};
    bar.append(Object.assign(document.createElement('span'), { className: 'mood-lbl', textContent: NAMES[kind] }));
    if (kind === 'nails') bar.append(moodBtn('Design these nails', () => showBoard(false), 'primary'));
    if (kind === 'text') {
      bar.append(moodBtn('Font: ' + mood.fontLabel(), () => mood.cycleFont()));
      const cb = moodBtn('Use my colour', () => mood.recolourText(editor.colour));
      cb.prepend(Object.assign(document.createElement('span'), { className: 'swatch sm', style: `--c:${editor.colour}` }));
      bar.append(cb);
    }
    if (kind === 'photo') bar.append(moodBtn('✂ Crop', () => cutFromBoard()), moodBtn('© Credit', () => openCreditFor(boardPhotoId())));
    bar.append(moodBtn(kind === 'photo' || kind === 'nails' ? 'Take off board' : 'Delete', () => mood.removeSelected(), 'danger'));
    const open = moodPop === 'item';
    bar.append(moodBtn('More ▾', () => toggleMoodPop(open ? null : 'item'), open ? 'on' : ''));
    bar.append(moodBtn('Done', () => mood.select(null)));
  }
  $('#mood-tip').textContent = kind === 'nails' ? 'Tap "Design these nails" to go back and keep designing.'
    : kind ? 'Drag to move (it snaps into line). Drag the pink corner or pinch to resize.' + (pos0() ? ' It\'s locked, so it won\'t move.' : '')
      : 'Drag things around: they snap into line. Pinch or drag the pink corner to resize. Tap something for more options.';
  syncMoodPop();
}
const pos0 = () => !!(mood.selectedPos && mood.selectedPos.locked);
function toggleMoodPop(which) { moodPop = moodPop === which ? null : which; syncMoodTools(); }
function syncMoodPop() {
  const pop = $('#mood-pop');
  pop.innerHTML = '';
  const kind = mood.selectedKind;
  if (kind && moodPop !== 'item') moodPop = null;
  if (!kind && moodPop === 'item') moodPop = null;
  pop.hidden = !moodPop;
  if (pop.hidden) return;
  const back = () => moodBtn('‹', () => toggleMoodPop('more'));
  if (moodPop === 'item') {
    // the less-used options for the selected thing
    const pos = mood.selectedPos || {};
    if (kind === 'photo') pop.append(moodBtn('Shape: ' + mood.cropLabel(), () => mood.cycleCrop()));
    if (kind !== 'nails') pop.append(moodBtn('Copy', () => mood.duplicate()));
    pop.append(moodBtn('Bring forward', () => mood.forward()), moodBtn('Send back', () => mood.backward()));
    pop.append(moodBtn(pos.locked ? 'Unlock' : 'Lock', () => mood.toggleLock(), pos.locked ? 'on' : ''));
  } else if (moodPop === 'more') {
    pop.append(moodBtn('Layout', () => toggleMoodPop('layout')), moodBtn('Background', () => toggleMoodPop('bg')), moodBtn('© Credits', () => copyCredits()));
  } else if (moodPop === 'bg') {
    pop.append(back());
    pop.append(Object.assign(document.createElement('span'), { className: 'mood-lbl', textContent: 'Background' }));
    for (const b of BOARD_BGS) {
      const sw = Object.assign(document.createElement('button'), { className: 'bgsw' + (mood.mood.bg === b.id ? ' on' : '') });
      sw.style.background = b.css;
      sw.setAttribute('aria-label', b.label);
      sw.addEventListener('click', () => mood.setBackground(b.id));
      pop.append(sw);
    }
  } else if (moodPop === 'layout') {
    pop.append(back());
    pop.append(Object.assign(document.createElement('span'), { className: 'mood-lbl', textContent: 'Lay out as' }));
    for (const l of LAYOUTS) pop.append(moodBtn(l.label, async () => {
      if (await askConfirm(`Rearrange the board as "${l.label}"? (You can undo it.)`, 'Rearrange')) { mood.applyLayout(l.id); moodPop = null; syncMoodTools(); }
    }, mood.mood.layout === l.id ? 'on' : ''));
  } else if (moodPop === 'post') {
    pop.append(Object.assign(document.createElement('span'), { className: 'mood-lbl', textContent: 'Picture size' }));
    pop.append(moodBtn('Post (4:5)', () => { moodPop = null; mood.select(null); exportImage('boardpost'); }));
    pop.append(moodBtn('Story (9:16)', () => { moodPop = null; mood.select(null); exportImage('boardstory'); }));
  }
}
function showBoard(on) {
  boardOn = on;
  if (!on && mood.drawMode) mood.setDraw(null);
  editor.cure();
  editor.deselect();
  $('#mood').hidden = !on;
  document.body.classList.toggle('mood-on', on);
  $$('#seg-mode [data-mode]').forEach((b) => b.classList.toggle('on', on ? b.dataset.mode === 'board' : b.dataset.mode === editor.mode));
  if (on) { $('#mood-swatch-c').style.setProperty('--c', editor.colour); mood.render(); setupRemix().catch((e) => console.warn(e)).finally(() => { $('#mood-idea').hidden = !remixApi; }); }
}
$('#mood-text').addEventListener('click', () => mood.addText(editor.colour === '#ffffff' ? '#2b2626' : editor.colour));
$('#mood-note').addEventListener('click', () => mood.addNote());
// Colour on the Board opens the picker; pick any colour (or a gel), then add it
$('#mood-swatch').addEventListener('click', () => { boardColourPick = true; colourTarget = 'main'; openSheet('sheet-colour'); });
$('#btn-colour-board').addEventListener('click', () => {
  boardColourPick = false;
  closeSheets();
  mood.addSwatch(editor.colour);
  $('#mood-swatch-c').style.setProperty('--c', editor.colour);
  toast(`${editor.colour.toUpperCase()} added to the board`);
});
$('#mood-photo').addEventListener('click', () => $('#mood-files').click());
$('#mood-files').addEventListener('change', async (e) => {
  await addFiles(e.target.files);
  e.target.value = '';
  if (boardOn) mood.render();
});
$('#seg-mode').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  if (b.dataset.mode === 'board') { showBoard(true); return; }
  if (boardOn) showBoard(false);
  editor.setMode(b.dataset.mode);
  syncUI();
});
$('#seg-hand').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hand]');
  if (b) editor.setHand(b.dataset.hand);
});
$('#nail-nav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-step]');
  if (b) editor.selectFinger((editor.finger + +b.dataset.step + 5) % 5);
});
$('#btn-fit').addEventListener('click', () => editor.fit());
$('#btn-undo').addEventListener('click', () => editor.undo());
$('#btn-redo').addEventListener('click', () => editor.redo());

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    e.shiftKey ? editor.redo() : editor.undo();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    editor.redo();
  }
});

// dropper on the canvas
const bubble = $('#dropper-bubble');
editor.addEventListener('dropper', (e) => {
  const d = e.detail;
  if (!d || !d.colour) { bubble.hidden = true; return; }
  bubble.hidden = false;
  bubble.style.background = d.colour;
  bubble.style.transform = `translate(${d.x + 18}px, ${d.y - 90}px)`;
});
editor.addEventListener('picked', (e) => {
  bubble.hidden = true;
  setColour(e.detail);
  if (editor.tool === 'dropper') editor.setTool(prevTool === 'dropper' ? 'brush' : prevTool);
  toast('Colour sampled', 'Add to library', () => { openSheet('sheet-colour'); showGelForm(); });
});
$('#btn-dropper-cancel').addEventListener('click', () => editor.setTool(prevTool === 'dropper' ? 'brush' : prevTool));

// photo item controls
function baseScale(it) { return (HALF * 2) / it.w; }
function syncItemSliders() {
  const sel = editor.selected;
  if (!sel) return;
  const it = sel.item;
  $('#item-scale').value = Math.log2(it.scale / baseScale(it));
  let deg = ((it.rot * 180) / Math.PI) % 360;
  if (deg > 180) deg -= 360;
  if (deg < -180) deg += 360;
  $('#item-rot').value = deg;
  $('#item-opacity').value = it.opacity;
  $('#item-clip').classList.toggle('on', it.clip);
  $('#item-recolour').hidden = it.type !== 'art';
  $('#item-text').hidden = it.art !== 'text';
  if (it.art === 'text' && document.activeElement !== $('#item-text')) $('#item-text').value = it.text || '';
  $('#item-clear').hidden = !(it.type === 'art' && is3D(it.art) && it.colour);
  // basics: French tips and half moons get depth; lines, borders and double Frenches get thickness
  const full = ['b_french', 'b_halfmoon', 'b_outline'].includes(it.art);
  $('#item-scale-row').hidden = full;
  $('#item-rot-row').hidden = full;
  $('#item-fstyle').hidden = it.art !== 'b_french';
  if (it.art === 'b_french') {
    $$('#item-fstyle [data-fstyle]').forEach((b) => b.classList.toggle('on', b.dataset.fstyle === (it.style || 'deepround')));
    $('#item-fstyle [data-fdouble]').classList.toggle('on', !!it.dbl);
  }
  const flex = canFlex(it);
  $('#item-stretch-row').hidden = !flex;
  $('#item-bend-row').hidden = !flex;
  $('#item-taper-row').hidden = !flex;
  if (flex) { $('#item-stretch').value = it.stretch || 1; $('#item-bend').value = it.bend || 0; $('#item-taper').value = it.taper || 0; }
  $('#item-depth-row').hidden = !(it.art === 'b_french' || it.art === 'b_halfmoon') || it.style === 'natural';
  if (!$('#item-depth-row').hidden) $('#item-depth').value = it.v;
  const thick = it.art === 'b_line' || it.art === 'b_outline' || (it.art === 'b_french' && it.dbl);
  $('#item-thick-row').hidden = !thick;
  if (thick) { $('#item-thick').value = it.thick || 4; $('#item-thick-lbl').textContent = it.art === 'b_french' ? 'Line' : 'Thickness'; }
  $('#item-recolour-swatch').style.setProperty('--c', editor.colour);
  // where it sits among the paint and other pieces
  const { i, n } = editor.stackPos({ item: it }, sel.nail);
  $('#item-fwd').disabled = i >= n - 1;
  $('#item-back').disabled = i <= 0;
  $('#item-pos').textContent = i >= n - 1 ? 'On top' : i <= 0 ? 'At the back' : `${n - 1 - i} thing${n - 1 - i === 1 ? '' : 's'} on top`;
}
$('#item-fwd').addEventListener('click', () => { const sel = editor.selected; if (sel && editor.moveInStack({ item: sel.item }, 1, sel.nail)) toast(`${itemName(sel.item)} brought forward`); });
$('#item-back').addEventListener('click', () => { const sel = editor.selected; if (sel && editor.moveInStack({ item: sel.item }, -1, sel.nail)) toast(`${itemName(sel.item)} sent backward`); });
$('#item-paint').addEventListener('click', () => {
  const sel = editor.selected;
  if (!sel) return;
  const name = itemName(sel.item);
  editor.paintAbove(sel.item, sel.nail);
  syncUI();
  toast(`New paint layer on top of the ${name}: paint away. Undo takes it back.`, null, null, 4500);
});
const itemName = (it) => (it.type === 'art' ? (it.art === 'text' ? 'Words' : ART_LABEL[it.art] || 'Design') : 'Photo');
$('#item-scale').addEventListener('input', (e) => {
  const it = editor.selected && editor.selected.item;
  if (it) editor.setItemProp('scale', baseScale(it) * 2 ** +e.target.value);
});
$('#item-rot').addEventListener('input', (e) => editor.setItemProp('rot', (+e.target.value * Math.PI) / 180));
$('#item-opacity').addEventListener('input', (e) => editor.setItemProp('opacity', +e.target.value));
$('#item-depth').addEventListener('input', (e) => editor.setItemProp('v', +e.target.value));
$('#item-stretch').addEventListener('input', (e) => editor.setItemProp('stretch', +e.target.value));
$('#item-bend').addEventListener('input', (e) => editor.setItemProp('bend', +e.target.value));
$('#item-taper').addEventListener('input', (e) => editor.setItemProp('taper', +e.target.value));
$('#item-thick').addEventListener('input', (e) => editor.setItemProp('thick', +e.target.value));
for (const id of ['#item-scale', '#item-rot', '#item-opacity', '#item-depth', '#item-thick', '#item-stretch', '#item-bend', '#item-taper']) $(id).addEventListener('change', () => editor.commitItemProp());
$('#item-clip').addEventListener('click', () => editor.toggleItemClip());
$('#item-flip').addEventListener('click', () => editor.flipItem());
$('#item-flatten').addEventListener('click', () => { editor.flattenItem(); toast('Photo merged into the nail layer'); });
$('#item-delete').addEventListener('click', () => editor.deleteItem());
$('#item-done').addEventListener('click', () => editor.deselect());

// ====================================================================== sheets
function openSheet(id) {
  $$('.sheet').forEach((s) => (s.hidden = s.id !== id));
  $('#backdrop').hidden = false;
  const s = $('#' + id);
  s.scrollTop = 0;
  if (id === 'sheet-colour') { $('#btn-colour-board').hidden = !(boardOn && boardColourPick); $('#btn-pick-canvas').hidden = boardOn; hsv = rgbToHsv(hexToRgb(curColour())); syncPicker(); $('#sheet-colour h2').textContent = colourTarget === 'gradient' ? 'Second gradient colour' : 'Colour'; }
  if (id === 'sheet-shape') syncShapeSheet();
  if (id === 'sheet-details') syncDetails();
  if (id === 'sheet-board') renderBoard();
  if (id === 'sheet-layers') renderLayers();
}
function closeSheets() {
  boardColourPick = false;
  if (boardOn) $('#mood-swatch-c').style.setProperty('--c', editor.colour);
  if (colourTarget !== 'main') { colourTarget = 'main'; hsv = rgbToHsv(hexToRgb(editor.colour)); syncUI(); }
  $$('.sheet').forEach((s) => (s.hidden = true));
  $('#backdrop').hidden = true;
  $('#gel-form').hidden = true;
}
$('#backdrop').addEventListener('click', closeSheets);
$$('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));

$('#btn-colour').addEventListener('click', () => openSheet('sheet-colour'));
$('#btn-shape').addEventListener('click', () => openSheet('sheet-shape'));
$('#btn-details').addEventListener('click', () => openSheet('sheet-details'));
$('#btn-more').addEventListener('click', () => openSheet('sheet-more'));
$('#btn-open-board').addEventListener('click', () => openSheet('sheet-board'));

$('#sheet-more').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  switch (act) {
    case 'balance': runBalance(); break;
    case 'plan': openPlan(); break;
    case 'layers': openSheet('sheet-layers'); break;
    case 'guide': closeSheets(); openGuide(); break;
    case 'copy': picked.clear(); openSheet('sheet-copy'); renderPicker(); break;
    case 'saved': openSheet('sheet-saved'); renderSaved(); break;
    case 'looks': openLooks(); break;
    case 'tour': closeSheets(); startTour(); break;
    case 'mirror':
      closeSheets();
      editor.mirrorToOtherHand();
      toast(`Mirrored to ${editor.hand === 'R' ? 'left' : 'right'} hand`, 'View', () => editor.setHand(editor.hand === 'R' ? 'L' : 'R'));
      break;
    case 'board': openSheet('sheet-board'); break;
    case 'export': exportImage(); break;
    case 'details': openSheet('sheet-details'); break;
    case 'duplicate': closeSheets(); await duplicateSet(meta.id); break;
    case 'new': closeSheets(); await newSet(); break;
    case 'clear': closeSheets(); editor.clearNail(); toast('Nail cleared', 'Undo', () => editor.undo()); break;
  }
});
// copy to chosen nails
const picked = new Set();
function renderPicker() {
  const box = $('#nail-picker');
  box.innerHTML = '<i></i>' + FINGERS.map((f) => `<em style="text-align:center">${f}</em>`).join('');
  for (const h of ['R', 'L']) {
    box.append(Object.assign(document.createElement('em'), { textContent: h === 'R' ? 'Right' : 'Left' }));
    for (let i = 0; i < 5; i++) {
      const b = document.createElement('button');
      const key = h + i;
      const src = h === editor.hand && i === editor.finger;
      b.className = src ? 'src' : picked.has(key) ? 'on' : '';
      b.textContent = src ? 'This nail' : picked.has(key) ? '✓' : '';
      b.setAttribute('aria-label', `${h === 'R' ? 'Right' : 'Left'} ${FINGERS[i]}`);
      if (!src) b.addEventListener('click', () => { picked.has(key) ? picked.delete(key) : picked.add(key); renderPicker(); });
      box.append(b);
    }
  }
  $('#btn-copy-go').textContent = picked.size ? `Copy to ${picked.size} nail${picked.size > 1 ? 's' : ''}` : 'Pick nails to copy to';
  $('#btn-copy-go').disabled = !picked.size;
}
$('#sheet-copy').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  picked.clear();
  for (const h of ['R', 'L']) for (let i = 0; i < 5; i++) {
    if (b.dataset.pick === 'all' || (b.dataset.pick === 'hand' && h === editor.hand)) picked.add(h + i);
  }
  renderPicker();
});
$('#btn-copy-go').addEventListener('click', () => {
  const targets = [...picked].map((k) => ({ hand: k[0], finger: +k[1] }));
  closeSheets();
  editor.copyTo(targets);
  toast(`Copied to ${targets.length} nail${targets.length > 1 ? 's' : ''}`, 'Undo', () => editor.undo());
});

// shape sheet
let shapeScope = 'set';
function buildShapeSheet() {
  for (const s of SHAPES) {
    const b = document.createElement('button');
    b.dataset.shape = s.id;
    if (s.feature) b.classList.add('feature');
    const c = document.createElement('canvas');
    c.width = 108;
    c.height = 184;
    b.append(c, Object.assign(document.createElement('span'), { textContent: s.label }));
    (s.feature ? $('#shape-grid-feature') : $('#shape-grid')).append(b);
  }
  const pick = (e) => {
    const b = e.target.closest('[data-shape]');
    if (!b) return;
    editor.setShape(b.dataset.shape, shapeScope === 'nail');
    syncShapeSheet();
  };
  $('#shape-grid').addEventListener('click', pick);
  $('#shape-grid-feature').addEventListener('click', pick);
  $('#seg-shape-scope').addEventListener('click', (e) => {
    const b = e.target.closest('[data-scope]');
    if (!b) return;
    shapeScope = b.dataset.scope;
    syncShapeSheet();
  });
  $('#btn-shape-reset').addEventListener('click', () => {
    editor.setShape(null, true);
    editor.setNailLength(null);
    syncShapeSheet();
  });
  const seg = $('#seg-length');
  for (const l of LENGTHS) {
    const b = document.createElement('button');
    b.dataset.length = l.id;
    b.textContent = l.label;
    seg.append(b);
  }
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-length]');
    if (!b) return;
    if (shapeScope === 'nail') editor.setNailLength(b.dataset.length);
    else editor.setLength(b.dataset.length);
    syncShapeSheet();
  });
  const skins = $('#skin-row');
  for (const t of SKIN_TONES) {
    const b = document.createElement('button');
    b.dataset.skin = t.id;
    const dot = document.createElement('i');
    if (t.hex) dot.style.setProperty('--c', t.hex);
    else dot.className = 'none';
    b.append(dot, Object.assign(document.createElement('span'), { textContent: t.label }));
    skins.append(b);
  }
  skins.addEventListener('click', (e) => {
    const b = e.target.closest('[data-skin]');
    if (!b) return;
    editor.setSkin(b.dataset.skin);
    syncShapeSheet();
  });
}
function syncShapeSheet() {
  const nail = editor.currentNail;
  const active = shapeScope === 'nail' ? editor.shapeOf(nail) : editor.shape;
  $$('#seg-shape-scope [data-scope]').forEach((b) => b.classList.toggle('on', b.dataset.scope === shapeScope));
  $('#scope-nail-btn').textContent = (editor.hand === 'R' ? 'Right ' : 'Left ') + FINGERS[editor.finger].toLowerCase();
  $$('#shape-grid [data-shape], #shape-grid-feature [data-shape]').forEach((b) => {
    const on = b.dataset.shape === active;
    b.classList.toggle('on', on);
    const c = b.querySelector('canvas');
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const s = Math.min(c.width / NW, c.height / NH) * 0.98;
    g.setTransform(s, 0, 0, s, (c.width - NW * s) / 2, (c.height - NH * s) / 2);
    g.fillStyle = on ? '#8f4357' : '#d9cfcb';
    g.fill(nailPath(b.dataset.shape, editor.length));
  });
  const info = SHAPES.find((s) => s.id === active) || SHAPES[0];
  $('#shape-note-title').textContent = info.label + (info.feature ? ' · feature shape' : '');
  $('#shape-note-text').textContent = info.note;
  $('#btn-shape-reset').hidden = !(shapeScope === 'nail' && (nail.shape || nail.length));
  const activeLen = shapeScope === 'nail' ? editor.lengthOf(nail) : editor.length;
  $$('#seg-length [data-length]').forEach((b) => b.classList.toggle('on', b.dataset.length === activeLen));
  $$('#skin-row [data-skin]').forEach((b) => b.classList.toggle('on', b.dataset.skin === editor.skin));
}

// details sheet
function syncDetails() {
  $$('.f-brief').forEach((t) => (t.value = meta.brief || ''));
  $('#f-name').value = meta.name;
  $('#f-client').value = meta.client;
  $('#f-date').value = meta.date || '';
  $('#f-time').value = meta.time || '';
  $('#f-notes').value = meta.notes;
  $('#f-system').value = meta.system || 'gel';
  $$('#f-sizes input').forEach((inp) => (inp.value = meta.sizes[inp.dataset.h][+inp.dataset.f] || ''));
  syncCalendarLink();
}

/** A Google Calendar "new event" link for the appointment, prefilled with the set details. */
const ymd = (t) => `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`;
function calendarLink() {
  if (!meta.date) return null;
  const [y, mo, da] = meta.date.split('-').map(Number);
  let dates;
  if (meta.time) {
    let mins = 120; // default, or the recreate plan's estimate plus a little buffer
    try { const plan = buildPlan(editor, meta, gels); if (!plan.empty && plan.minutes) mins = Math.max(60, Math.ceil((plan.minutes + 15) / 15) * 15); } catch (err) { /* keep the default */ }
    const [h, m] = meta.time.split(':').map(Number);
    const start = new Date(y, mo - 1, da, h, m);
    const end = new Date(start.getTime() + mins * 60000);
    const hm = (t) => `T${String(t.getHours()).padStart(2, '0')}${String(t.getMinutes()).padStart(2, '0')}00`;
    dates = `${ymd(start)}${hm(start)}/${ymd(end)}${hm(end)}`;
  } else {
    dates = `${ymd(new Date(y, mo - 1, da))}/${ymd(new Date(y, mo - 1, da + 1))}`;
  }
  const title = ['Nails', meta.client, meta.name].filter(Boolean).join(' · ');
  const sizes = ['R', 'L'].filter((h) => meta.sizes[h].some(Boolean)).map((h) => `${h === 'R' ? 'Right' : 'Left'} sizes: ${meta.sizes[h].map((v) => v || '-').join(', ')}`);
  const details = [meta.name && `Design: ${meta.name}`, meta.system && `System: ${meta.system}`, ...sizes, meta.notes].filter(Boolean).join('\n');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, details });
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (meta.time && tz) q.set('ctz', tz);
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
function syncCalendarLink() {
  const a = $('#btn-gcal');
  const url = calendarLink();
  if (url) { a.href = url; a.removeAttribute('aria-disabled'); }
  else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
  $('#gcal-hint').textContent = !url ? 'Pick an appointment date first.'
    : meta.time ? 'Opens Google Calendar with the appointment filled in, timed from the recreate plan. Check it and tap Save.'
    : 'Opens Google Calendar with an all-day appointment. Add a time above for a timed one.';
}
$('#f-system').addEventListener('change', (e) => { meta.system = e.target.value; syncCalendarLink(); markDirty(); });
$('#f-sizes').addEventListener('input', (e) => {
  const inp = e.target.closest('input');
  if (!inp) return;
  inp.value = inp.value.replace(/[^0-9]/g, '');
  meta.sizes[inp.dataset.h][+inp.dataset.f] = inp.value;
  syncMeta();
  markDirty();
});
for (const [id, key] of [['#f-name', 'name'], ['#f-client', 'client'], ['#f-date', 'date'], ['#f-time', 'time'], ['#f-notes', 'notes']]) {
  $(id).addEventListener('input', (e) => {
    meta[key] = e.target.value;
    syncMeta();
    syncCalendarLink();
    markDirty();
  });
}

// ====================================================================== colour picker
let hsv = { h: 340, s: 0.4, v: 0.95 };
const svEl = $('#sv'), svCanvas = $('#sv canvas'), hueEl = $('#hue');

let colourTarget = 'main'; // 'gradient' while picking the second gradient colour
const curColour = () => (colourTarget === 'gradient' ? editor.colour2 : editor.colour);
function setColour(hex, fromPicker = false) {
  if (colourTarget === 'gradient') editor.colour2 = normaliseHex(hex);
  else editor.colour = normaliseHex(hex);
  if (!fromPicker) hsv = rgbToHsv(hexToRgb(curColour()));
  syncUI();
  syncPicker();
  savePrefs();
}

function drawSV() {
  const r = svCanvas.getBoundingClientRect();
  if (!r.width) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  svCanvas.width = r.width * dpr;
  svCanvas.height = r.height * dpr;
  const g = svCanvas.getContext('2d');
  const W = svCanvas.width, H = svCanvas.height;
  g.fillStyle = rgbToHex(hsvToRgb({ h: hsv.h, s: 1, v: 1 }));
  g.fillRect(0, 0, W, H);
  const wg = g.createLinearGradient(0, 0, W, 0);
  wg.addColorStop(0, '#fff');
  wg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, 'rgba(0,0,0,0)');
  bg.addColorStop(1, '#000');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
}

function syncPicker() {
  if ($('#sheet-colour').hidden) return;
  drawSV();
  const k = $('#sv-knob');
  k.style.left = hsv.s * 100 + '%';
  k.style.top = (1 - hsv.v) * 100 + '%';
  k.style.setProperty('--c', curColour());
  const hk = $('#hue-knob');
  hk.style.left = (hsv.h / 360) * 100 + '%';
  hk.style.setProperty('--c', rgbToHex(hsvToRgb({ h: hsv.h, s: 1, v: 1 })));
  $('#picker-preview').style.setProperty('--c', curColour());
  $('#gel-form-swatch').style.setProperty('--c', curColour());
  if (document.activeElement !== $('#hex')) $('#hex').value = curColour().toUpperCase();
  $$('#starter button').forEach((b) => b.classList.toggle('on', b.dataset.hex === curColour()));
}

function dragOn(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    fn(e);
    const move = (ev) => fn(ev);
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
}
dragOn(svEl, (e) => {
  const r = svEl.getBoundingClientRect();
  hsv.s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  hsv.v = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  setColour(rgbToHex(hsvToRgb(hsv)), true);
});
dragOn(hueEl, (e) => {
  const r = hueEl.getBoundingClientRect();
  hsv.h = Math.max(0, Math.min(359.9, ((e.clientX - r.left) / r.width) * 360));
  setColour(rgbToHex(hsvToRgb(hsv)), true);
});
$('#hex').addEventListener('input', (e) => {
  const v = e.target.value.trim();
  if (isHex(v) && v.replace('#', '').length === 6) setColour(v.startsWith('#') ? v : '#' + v);
});
$('#hex').addEventListener('blur', () => ($('#hex').value = editor.colour.toUpperCase()));

function buildStarter() {
  const wrap = $('#starter');
  for (const hex of STARTER_SWATCHES) {
    const b = document.createElement('button');
    b.dataset.hex = hex;
    b.style.setProperty('--c', hex);
    b.setAttribute('aria-label', hex);
    wrap.append(b);
  }
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hex]');
    if (b) setColour(b.dataset.hex);
  });
}

// Pick colour chips on the Brush and Fill rows: the only way (besides the colour sheet) to sample
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-pick]')) return;
  prevTool = editor.tool;
  editor.setTool('dropper');
});
$('#btn-pick-canvas').addEventListener('click', () => {
  closeSheets();
  prevTool = editor.tool;
  editor.setTool('dropper');
});

// gels palette
let editingGel = null;
function showGelForm(gel = null) {
  editingGel = gel;
  $('#gel-form').hidden = false;
  $('#gel-name').value = gel ? gel.name : '';
  if (gel) setColour(gel.hex);
  $('#gel-form button[type=submit]').textContent = gel ? 'Update' : 'Save';
  setTimeout(() => $('#gel-name').focus(), 50);
}
$('#btn-save-gel').addEventListener('click', () => showGelForm());
$('#gel-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#gel-name').value.trim() || editor.colour.toUpperCase();
  if (editingGel) {
    editingGel.name = name;
    editingGel.hex = editor.colour;
  } else {
    gels.unshift({ id: uid(), name, hex: editor.colour });
  }
  editingGel = null;
  $('#gel-form').hidden = true;
  $('#gel-name').blur();
  await db.put('kv', gels, 'gels');
  cloud.saveGels(gels);
  renderGels();
});
function renderGels() {
  const ul = $('#gels');
  ul.innerHTML = '';
  $('#gels-empty').hidden = gels.length > 0;
  for (const g of gels) {
    const li = document.createElement('li');
    li.innerHTML = `
      <button class="use"><span class="swatch"></span><span><span class="n"></span><small></small></span></button>
      <button class="icon-btn edit" aria-label="Edit"><svg><use href="#i-edit"/></svg></button>
      <button class="icon-btn del" aria-label="Delete"><svg><use href="#i-trash"/></svg></button>`;
    li.querySelector('.swatch').style.setProperty('--c', g.hex);
    li.querySelector('.n').textContent = g.name;
    li.querySelector('small').textContent = g.hex.toUpperCase();
    li.querySelector('.use').addEventListener('click', () => { setColour(g.hex); closeSheets(); toast(g.name); });
    li.querySelector('.edit').addEventListener('click', () => showGelForm(g));
    li.querySelector('.del').addEventListener('click', async () => {
      if (!(await askConfirm(`Remove "${g.name}" from your gel library?`, 'Remove'))) return;
      gels = gels.filter((x) => x !== g);
      await db.put('kv', gels, 'gels');
      cloud.saveGels(gels);
      renderGels();
    });
    ul.append(li);
  }
}

// ====================================================================== inspo board + viewer
const viewer = new PhotoViewer($('#viewer'));
let viewerRec = null;

async function renderBoard() {
  $$('.f-brief').forEach((t) => { if (document.activeElement !== t) t.value = meta.brief || ''; });
  const grid = $('#board-grid');
  grid.innerHTML = '';
  let recs = await Promise.all(meta.board.map((id) => getPhoto(id)));
  if (recs.some((r) => !r) && cloud.ready) {
    await Promise.all(meta.board.map((id, i) => (recs[i] ? null : cloud.ensurePhoto(id).catch(() => {}))));
    recs = await Promise.all(meta.board.map((id) => getPhoto(id)));
  }
  recs = recs.filter(Boolean);
  $('#board-empty').hidden = recs.length > 0;
  for (const rec of recs) {
    const b = document.createElement('button');
    const img = document.createElement('img');
    img.src = photoURL(rec);
    img.alt = 'Inspo photo';
    b.append(img);
    b.addEventListener('click', () => openViewer(rec));
    grid.append(b);
  }
}

async function addFiles(files) {
  if (!files || !files.length) return;
  toast('Adding photos…');
  let added = 0;
  for (const f of files) {
    try {
      const rec = await importPhoto(f);
      meta.board.push(rec.id);
      cloud.pushPhoto(rec).catch(() => {});
      added++;
    } catch (err) {
      console.warn(err);
    }
  }
  markDirty();
  renderBoard();
  toast(added ? `${added} photo${added > 1 ? 's' : ''} added` : 'That photo could not be read');
}
$('#file-library').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
$('#btn-paste').addEventListener('click', async () => {
  if (navigator.clipboard && navigator.clipboard.read) {
    try {
      const files = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) files.push(new File([await item.getType(type)], 'pasted-image', { type }));
      }
      if (files.length) return addFiles(files);
      return toast('No image on the clipboard. Copy an image first.');
    } catch (_) { /* denied or unsupported: fall through */ }
  }
  toast('Paste isn’t available here. Save the image to Photos, then tap Photos.');
});
document.addEventListener('paste', (e) => {
  if (e.target.closest && e.target.closest('input, textarea')) return;
  const files = [...(e.clipboardData ? e.clipboardData.files : [])].filter((f) => f.type.startsWith('image/'));
  if (!files.length) return;
  e.preventDefault();
  if ($('#sheet-board').hidden) openSheet('sheet-board');
  addFiles(files);
});
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'text/uri-list');
document.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; $('#drop-hint').hidden = false; });
document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop-hint').hidden = true; } });
document.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  $('#drop-hint').hidden = true;
  if ($('#sheet-board').hidden) openSheet('sheet-board');
  const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
  if (files.length) return addFiles(files);
  const url = (e.dataTransfer.getData('text/uri-list') || '').split('\n').find((l) => /^https?:/.test(l));
  if (!url) return;
  try {
    const blob = await (await fetch(url, { mode: 'cors' })).blob();
    if (!blob.type.startsWith('image/')) throw new Error('not an image');
    addFiles([new File([blob], 'dropped-image', { type: blob.type })]);
  } catch (_) {
    toast('That link can’t be imported directly. Save the image to Photos first.');
  }
});
$('#file-camera').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });

async function openViewer(rec, cardId = null) {
  viewerRec = rec;
  $('#v-cutout').checked = false;
  $('#v-picked').hidden = true;
  try {
    return await openViewerNow(rec);
  } catch (err) {
    console.warn('photo would not open, repairing', err);
  }
  // the saved copy on this phone can't be read: get a fresh copy and save it over the broken one
  const fixed = await repairPhoto(rec, cardId);
  if (fixed) {
    viewerRec = fixed;
    try { return await openViewerNow(fixed); } catch (err) { console.warn(err); }
  }
  viewer.close();
  toast(!rec.blob ? 'This photo is still downloading. Try again in a moment.' : 'That photo couldn\u2019t be opened. Try adding it to the Board again.', null, null, 5000);
  return false;
}
/**
 * A clean copy of a photo to send to Claude: decoded and saved again as an ordinary JPEG (PNG for stickers),
 * at most 1568px, the size Claude reads. A photo that can't be read is repaired first; null if it still can't.
 */
async function photoForClaude(rec, maxSide = 1280, quality = 0.85) {
  let img = null;
  try { img = await decodePhoto(rec); } catch (_) {
    const fixed = await repairPhoto(rec, rec.id);
    if (fixed) try { img = await decodePhoto(fixed); } catch (_) { img = null; }
  }
  if (!img) return null;
  // always a plain JPEG on white, about the size Claude reads anyway (it downsizes to ~1.2 megapixels)
  const lim = remixImg || {};
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  if (img.close) img.close();
  let blob = await canvasToBlob(c, 'image/jpeg', quality).catch(() => null);
  if (blob && lim.maxInputBytes && blob.size > lim.maxInputBytes) blob = await canvasToBlob(c, 'image/jpeg', 0.6).catch(() => null);
  c.width = c.height = 0;
  if (!blob || !blob.size) return null;
  // make sure the finished file really opens before it goes to Claude
  try { const t = await createImageBitmap(blob); if (t.close) t.close(); } catch (_) { return null; }
  return blob.type === 'image/jpeg' ? blob : new Blob([blob], { type: 'image/jpeg' });
}
/** A readable copy of a photo: first from your account, otherwise from the picture already showing on the Board. */
async function repairPhoto(rec, cardId) {
  let blob = null;
  const asset = rec.asset || ((cloud.cloudPhotos && cloud.cloudPhotos.get(rec.id)) || {}).asset;
  if (asset && cloud.ready) {
    try { const b = await cloud._blob(asset); if (b) { const t = await createImageBitmap(b); t.close && t.close(); blob = b; } } catch (_) { blob = null; }
  }
  if (!blob) {
    const shown = [...document.querySelectorAll('.mood-card img')].find((im) => im.closest('.mood-card').dataset.id === (cardId || rec.id));
    if (shown && shown.complete && shown.naturalWidth) {
      const c = document.createElement('canvas');
      c.width = shown.naturalWidth;
      c.height = shown.naturalHeight;
      try {
        c.getContext('2d').drawImage(shown, 0, 0);
        blob = await canvasToBlob(c, rec.sticker ? 'image/png' : 'image/jpeg', 0.92);
      } catch (_) { blob = null; }
      c.width = c.height = 0;
    }
  }
  if (!blob) return null;
  const fixed = { ...rec, blob };
  await db.put('photos', fixed).catch(() => {});
  return fixed;
}
function openViewerNow(rec) {
  return viewer.open(rec, {
    onPick: (hex) => {
      setColour(hex);
      $('#v-picked').hidden = false;
      $('#v-picked-swatch').style.setProperty('--c', hex);
      $('#v-picked-hex').textContent = hex.toUpperCase();
    },
  });
}
$('#v-close').addEventListener('click', () => viewer.close());
let photoPalette = [];
$('#v-palette-btn').addEventListener('click', () => {
  if (!viewer.src) return;
  photoPalette = extractPalette(viewer.src);
  const box = $('#v-palette');
  box.innerHTML = '';
  for (const hex of photoPalette) {
    const b = document.createElement('button');
    b.style.setProperty('--c', hex);
    b.setAttribute('aria-label', hex);
    const match = gels.find((g) => colourDistance(g.hex, hex) < 40);
    b.title = match ? `Close to ${match.name}` : hex;
    b.addEventListener('click', () => { setColour(hex); toast(match ? `Using ${hex.toUpperCase()} (close to ${match.name})` : `Using ${hex.toUpperCase()}`); });
    box.append(b);
  }
  $('#v-palette-save').hidden = !photoPalette.length;
});
$('#v-palette-save').addEventListener('click', async () => {
  photoPalette.forEach((hex, i) => { if (!gels.some((g) => g.hex === hex)) gels.push({ id: uid(), name: `Photo colour ${i + 1}`, hex }); });
  await db.put('kv', gels, 'gels');
  cloud.saveGels(gels);
  renderGels();
  toast('Saved to your gel library. Rename them to match your bottles.');
});
function colourDistance(a, b) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return Math.hypot(A.r - B.r, A.g - B.g, A.b - B.b);
}
$$('#viewer [data-vmode]').forEach((b) => b.addEventListener('click', () => viewer.setMode(b.dataset.vmode)));
$('#v-save-gel').addEventListener('click', () => {
  viewer.close();
  openSheet('sheet-colour');
  showGelForm();
});

// ---- credit the original artist of an inspo photo
let creditId = null;
const boardPhotoId = () => { const id = mood.selected; return (mood.mood.copies.find((c) => c.id === id) || {}).of || id; };
async function openCreditFor(id) {
  const rec = id && (await getPhoto(id));
  if (!rec) return;
  creditId = id;
  const cr = (meta.credits || {})[id] || {};
  $('#cr-img').src = photoURL(rec);
  $('#cr-who').value = cr.who || '';
  $('#cr-link').value = cr.link || '';
  $('#cr-via').value = cr.via || '';
  $('#cr-ok').checked = !!cr.ok;
  $('#cr-found').hidden = true;
  if (viewer.isOpen) viewer.close();
  openSheet('sheet-credit');
  await setupRemix();
  $('#cr-find').hidden = !remixApi;
}
$('#v-credit').addEventListener('click', () => viewerRec && openCreditFor(viewerRec.id));
$('#cr-save').addEventListener('click', () => {
  if (!creditId) return;
  meta.credits = meta.credits || {};
  const who = $('#cr-who').value.trim(), link = $('#cr-link').value.trim(), via = $('#cr-via').value.trim();
  if (who || link || via) meta.credits[creditId] = { who, link, via, ok: $('#cr-ok').checked };
  else delete meta.credits[creditId];
  markDirty();
  closeSheets();
  if (boardOn) mood.render();
  toast(who ? (meta.credits[creditId].ok ? `Credited to ${who} ✓` : `Credited to ${who}. Tick the box once you've checked they're the original artist.`) : 'Saved');
});
$('#cr-find').addEventListener('click', async () => {
  const rec = creditId && (await getPhoto(creditId));
  if (!rec || !remixApi) return;
  const out = $('#cr-found');
  out.hidden = false;
  out.textContent = 'Looking for watermarks, handles and captions…';
  $('#cr-find').disabled = true;
  try {
    const r = await remixApi.json(`This image is a nail art photo (often a phone screenshot from Pinterest, Instagram or TikTok) that a nail technician saved as inspiration. She wants to credit the ORIGINAL ARTIST who made the nails, not someone who reposted or pinned it.

Look carefully at everything visible: watermarks, signatures or @handles on the photo itself, caption text such as "by", "credit", "📸", "inspo from", "via", the account name shown on the screen, any website or shop name, and clues such as a repost account (mixes many artists, says "repost", "dm for credit", "not mine") versus an artist's own post.

Rules: only report names you can actually read in the image; never guess or invent a handle. A Pinterest pinner or board name is who POSTED it, usually not the artist. A watermark on the photo or a credit in the caption is strong evidence of the artist.

Reply with only this JSON:
{"artist": "@handle or name you can read that most likely MADE the nails, or empty", "artistEvidence": "what you saw that points to them, or empty", "postedBy": "account that posted or pinned it if visible, or empty", "platform": "pinterest | instagram | tiktok | website | unknown", "link": "a full URL only if one is written in the image, else empty", "verdict": "original | repost | unclear", "confidence": "high | medium | low", "tip": "one short, practical next step to confirm or find the original artist"}`, { images: [(await photoForClaude(rec)) || rec.blob], cache: false });
    const esc = (v) => String(v || '').slice(0, 200);
    out.innerHTML = '';
    const line = (label, text, cls) => { if (!text) return; const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = label; if (cls) b.className = cls; d.append(b, document.createTextNode(esc(text))); out.append(d); };
    const verdict = r.verdict === 'original' ? 'Looks like the original artist' : r.verdict === 'repost' ? 'Looks like a repost' : 'Not sure who made it';
    const v = document.createElement('div');
    v.className = 'verdict ' + (r.verdict === 'original' ? 'orig' : r.verdict === 'repost' ? 'repost' : '');
    v.textContent = `${verdict}${r.confidence ? ` (${esc(r.confidence)} confidence)` : ''}`;
    out.append(v);
    line('Likely artist: ', r.artist);
    line('Why: ', r.artistEvidence);
    line('Posted or pinned by: ', r.postedBy);
    line('Next step: ', r.tip);
    if (r.artist && !$('#cr-who').value) $('#cr-who').value = esc(r.artist);
    if (r.postedBy && !$('#cr-via').value && r.postedBy !== r.artist) $('#cr-via').value = esc(r.postedBy);
    if (r.link && /^https:\/\//.test(r.link) && !$('#cr-link').value) $('#cr-link').value = esc(r.link);
    // never tick "checked" for her: only she can confirm it's the original
  } catch (e) {
    out.textContent = e && e.code === 'rate_limited' ? 'Claude is busy right now. Try again in a little while.' : 'Couldn’t read this one. Try the tips below.';
  } finally {
    $('#cr-find').disabled = false;
  }
});
/** Copies a caption-ready credits line for every credited photo on this set. */
async function copyCredits() {
  const cr = Object.entries(meta.credits || {}).filter(([id, c]) => meta.board.includes(id) && (c.who || c.via));
  if (!cr.length) { toast('No credits yet: tap a photo, then © Credit'); return; }
  const names = [...new Set(cr.map(([, c]) => c.who || `via ${c.via}`))];
  const text = `Inspo: ${names.join(' · ')}`;
  const unsure = cr.filter(([, c]) => !c.ok).length;
  try { await navigator.clipboard.writeText(text); toast(unsure ? `Copied. ${unsure} credit${unsure === 1 ? ' isn’t' : 's aren’t'} confirmed as the original artist yet.` : 'Credits copied for your caption ✓', null, null, 5000); }
  catch (_) { toast(text, null, null, 8000); }
}
// ---- cut a piece (or a sticker) out of a board photo
let cutSource = null;
/**
 * A photo from this phone, checked: if its picture was lost (Safari can drop it), a fresh copy comes
 * down from your account, and an older-style saved photo is saved again the safer way.
 */
const migrated = new Set();
async function getPhoto(id) {
  let rec = await db.get('photos', id);
  if (rec && (await readable(rec.blob))) {
    if (!migrated.has(id)) { migrated.add(id); db.put('photos', rec).catch(() => {}); }
    return rec;
  }
  if (cloud.ready) rec = (await cloud.ensurePhoto(id).catch(() => null)) || rec;
  return rec;
}
async function cutFromBoard() {
  const id = mood.selected;
  const copyOf = (mood.mood.copies.find((c) => c.id === id) || {}).of || id;
  let rec = await getPhoto(copyOf);
  if (!rec) { toast('That photo isn\u2019t on this phone yet. Try again in a moment.'); return; }
  cutSource = id;
  if (await openViewer(rec, id)) viewer.setMode('crop');
}
$('#v-accept').addEventListener('click', () => $('#v-crop').click());
// ✓ Crop: trims the photo itself. The cropped version takes the original's place in the set, on the
// Board (same spot) and in the credits, so there's nothing left over to delete.
$('#v-crop').addEventListener('click', async () => {
  const oldId = viewerRec && viewerRec.id;
  if (!oldId) return;
  const sticker = $('#v-cutout').checked;
  const { blob, img: tmpImg } = await viewer.cropBlob(sticker);
  try { tmpImg.close(); } catch (_) {}
  viewer.close();
  const old = await getPhoto(oldId);
  const rec = await importPhoto(new File([blob], 'photo.png', { type: sticker ? 'image/png' : 'image/jpeg' }), sticker);
  rec.sticker = sticker;
  if (old && old.idea) rec.idea = true;
  await db.put('photos', rec);
  cloud.pushPhoto(rec).catch(() => {});
  meta.board = meta.board.map((id) => (id === oldId ? rec.id : id));
  const m = meta.mood;
  if (m) {
    if (m.items && m.items[oldId]) { m.items[rec.id] = { ...m.items[oldId], crop: null }; delete m.items[oldId]; }
    for (const c of m.copies || []) if (c.of === oldId) c.of = rec.id;
  }
  if (meta.credits && meta.credits[oldId]) { meta.credits[rec.id] = meta.credits[oldId]; delete meta.credits[oldId]; }
  if (mood.selected === oldId) mood.selected = rec.id;
  markDirty();
  renderBoard();
  if (boardOn) await mood.render();
  cutSource = null;
  toast(sticker ? 'Cropped into a sticker' : 'Photo cropped', 'Undo', async () => {
    meta.board = meta.board.map((id) => (id === rec.id ? oldId : id));
    if (m && m.items && m.items[rec.id]) { m.items[oldId] = m.items[rec.id]; delete m.items[rec.id]; }
    for (const c of (m && m.copies) || []) if (c.of === rec.id) c.of = oldId;
    if (meta.credits && meta.credits[rec.id]) { meta.credits[oldId] = meta.credits[rec.id]; delete meta.credits[rec.id]; }
    markDirty();
    renderBoard();
    if (boardOn) await mood.render();
  }, 6000);
});
$('#v-board').addEventListener('click', async () => {
  const sticker = $('#v-cutout').checked;
  const { blob, img: tmpImg } = await viewer.cropBlob(sticker);
  try { tmpImg.close(); } catch (_) {}
  viewer.close();
  const rec = await importPhoto(new File([blob], sticker ? 'sticker.png' : 'piece.png', { type: 'image/png' }), true);
  rec.sticker = sticker;
  rec.piece = true;
  await db.put('photos', rec);
  meta.board.push(rec.id);
  cloud.pushPhoto(rec).catch(() => {});
  markDirty();
  renderBoard();
  if (!boardOn) showBoard(true);
  await mood.placeNear(rec.id, cutSource || meta.board[0]);
  cutSource = null;
  toast(sticker ? 'Sticker added; the original photo is still there too' : 'Piece added; the original photo is still there too');
});
$('#v-place').addEventListener('click', async () => {
  const { blob, img } = await viewer.cropBlob($('#v-cutout').checked);
  viewer.close();
  closeSheets();
  editor.addPhotoItem(blob, img);
  toast(`Placed on ${FINGERS[editor.finger].toLowerCase()} — drag to move, corner handle to scale/rotate`);
});
$('#v-delete').addEventListener('click', async () => {
  if (!viewerRec || !(await askConfirm('Remove this photo from the set’s references?', 'Remove'))) return;
  meta.board = meta.board.filter((id) => id !== viewerRec.id);
  viewer.close();
  markDirty();
  renderBoard();
});

// ====================================================================== balance check + guide
const TOPIC_LABEL = { focal: 'Focal point', balance: 'Balance', rhythm: 'Rhythm', colour: 'Colour', unity: 'Unity', scale: 'Scale', shape: 'Shapes', wear: 'Wear' };
const LEVEL_LABEL = { consider: 'Consider', tip: 'Tip', good: 'Good', info: 'Info' };

function miniNail(nail, finger) {
  const c = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  c.width = 40 * dpr;
  c.height = 80 * dpr;
  const g = c.getContext('2d');
  const s = Math.min((40 * dpr) / NW, (80 * dpr) / (NH - 40));
  g.setTransform(s, 0, 0, s, (40 * dpr - NW * s) / 2, 80 * dpr - (NH - 5) * s);
  drawNail(g, nail, editor.shape, editor.length, { px: 1 / s, finger, skin: skinHex(editor.skin) });
  return c;
}

function runBalance() {
  openSheet('sheet-balance');
  const res = analyse(editor, gels);
  $('#bal-empty').hidden = !res.empty;
  $('#bal-body').hidden = res.empty;
  if (res.empty) return;

  const hands = $('#bal-hands');
  hands.innerHTML = '';
  for (const h of ['R', 'L']) {
    const w = res.hands[h];
    if (!res[h].some((m) => m.painted > 0)) continue;
    const median = [...w].sort((a, b) => a - b)[2];
    const box = document.createElement('div');
    box.className = 'bal-hand';
    box.innerHTML = `<span>${h === 'R' ? 'Right' : 'Left'} hand</span><div class="bal-row"></div>`;
    const row = box.querySelector('.bal-row');
    editor.hands[h].forEach((nail, i) => {
      const cell = document.createElement('div');
      cell.className = 'bal-nail' + (w[i] > median + 0.16 ? ' hero' : '');
      cell.append(miniNail(nail, i));
      const meter = document.createElement('div');
      meter.className = 'meter';
      meter.innerHTML = `<i style="width:${Math.round(Math.max(0.04, w[i]) * 100)}%"></i>`;
      meter.title = `Visual weight ${Math.round(w[i] * 100)}`;
      cell.append(meter, Object.assign(document.createElement('small'), { textContent: FINGERS[i] }));
      row.append(cell);
    });
    hands.append(box);
  }

  const ratio = $('#bal-ratio');
  ratio.innerHTML = '';
  const pal = $('#bal-palette');
  pal.innerHTML = '';
  for (const p of res.palette) {
    const seg = document.createElement('span');
    seg.style.flex = String(p.share);
    seg.style.background = p.hex;
    ratio.append(seg);
    const li = document.createElement('li');
    li.innerHTML = `<span class="swatch"></span><b></b><span></span>`;
    li.querySelector('.swatch').style.setProperty('--c', p.hex);
    li.querySelector('b').textContent = Math.round(p.share * 100) + '%';
    li.querySelector('span:last-child').textContent = p.name || p.hex.toUpperCase();
    pal.append(li);
  }
  $('#bal-harmony').textContent = res.harmony ? `Colour scheme: ${res.harmony.name} (${res.harmony.note}).` : '';

  const list = $('#bal-findings');
  list.innerHTML = '';
  for (const f of res.findings) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="lvl ${f.level}"></span><span><span class="t"></span> <a href="#"></a></span>`;
    li.querySelector('.lvl').textContent = LEVEL_LABEL[f.level];
    li.querySelector('.t').textContent = f.text;
    const a = li.querySelector('a');
    a.textContent = `${TOPIC_LABEL[f.topic] || 'Guide'} →`;
    a.addEventListener('click', (e) => { e.preventDefault(); openGuide(f.topic); });
    list.append(li);
  }
}
$('#btn-balance').addEventListener('click', runBalance);
$('#btn-open-guide').addEventListener('click', () => openGuide());

function openGuide(topic) {
  closeSheets();
  const frame = $('#guide-frame');
  frame.src = 'guide.html?app' + (topic ? '#' + topic : '');
  $('#guide-view').hidden = false;
}
$('#guide-close').addEventListener('click', () => { $('#guide-view').hidden = true; });

// ====================================================================== layers
function layerThumb(drawFn, nail) {
  const c = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  c.width = 34 * dpr;
  c.height = 56 * dpr;
  const g = c.getContext('2d');
  const top = 545 - ({ short: 255, medium: 330, long: 420, xlong: 510 })[editor.length];
  const s = Math.min((34 * dpr) / 190, (56 * dpr) / (545 - top + 10));
  g.setTransform(s, 0, 0, s, (34 * dpr - 240 * s) / 2, -top * s + 2);
  g.save();
  g.clip(nailPath(editor.shapeOf(nail), editor.length, 1));
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 240, 560);
  drawFn(g);
  g.restore();
  g.strokeStyle = 'rgba(98,88,85,.6)';
  g.lineWidth = 2;
  g.stroke(nailPath(editor.shapeOf(nail), editor.length, 1));
  return c;
}
const ART_LABEL = { ...Object.fromEntries([...STAMPS, ...PATTERNS, ...GEL3D, ...GEMS].map((s) => [s.id, s.label])), ...BASICS };
function iconBtn(icon, label, fn) {
  const b = document.createElement('button');
  b.className = 'icon-btn';
  b.setAttribute('aria-label', label);
  b.innerHTML = `<svg><use href="#${icon}"/></svg>`;
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  return b;
}
function renderLayers() {
  if ($('#sheet-layers').hidden) return;
  const nail = editor.currentNail;
  $('#layers-title').textContent = `Layers · ${editor.hand === 'R' ? 'right' : 'left'} ${FINGERS[editor.finger].toLowerCase()}`;
  // paint layers and designs in one list, top of the nail first
  const ul = $('#layer-stack');
  ul.innerHTML = '';
  const st = nail.stack();
  for (let k = st.length - 1; k >= 0; k--) {
    const e = st[k];
    const li = document.createElement('li');
    const up = iconBtn('i-up', 'Bring forward', () => editor.moveInStack(e, 1));
    const down = iconBtn('i-down', 'Send backward', () => editor.moveInStack(e, -1));
    up.disabled = k === st.length - 1;
    down.disabled = k === 0;
    if (e.item) {
      const it = e.item;
      li.className = 'piece' + (editor.selected && editor.selected.item === it ? ' on' : '') + (it.hidden ? ' off' : '');
      li.append(layerThumb((g) => drawItem(g, { ...it, hidden: false, opacity: 1 }), nail));
      const main = document.createElement('button');
      main.className = 'lmain';
      main.innerHTML = '<span class="lname"></span><span class="lsub"></span>';
      main.querySelector('.lname').textContent = itemName(it);
      main.querySelector('.lsub').textContent = it.type === 'art' ? (it.colour ? it.colour.toUpperCase() : 'clear') + (it.clip ? '' : ' · unclipped') : `${Math.round(it.opacity * 100)}% opacity`;
      main.addEventListener('click', () => { closeSheets(); editor.selectItem(it); });
      li.append(main,
        iconBtn(it.hidden ? 'i-eye-off' : 'i-eye', it.hidden ? 'Show' : 'Hide', () => editor.updateItem(it, { hidden: !it.hidden })),
        up, down,
        iconBtn('i-trash', 'Remove', () => editor.removeItem(it)));
    } else {
      const l = e.layer, i = nail.layers.indexOf(l);
      li.className = 'paint' + (i === nail.active ? ' on' : '') + (l.visible ? '' : ' off');
      li.append(layerThumb((g) => g.drawImage(l.canvas, 0, 0, 240, 560), nail));
      const main = document.createElement('div');
      main.className = 'lmain';
      main.innerHTML = '<span class="lname"></span><span class="lsub"></span><input type="range" min="0.05" max="1" step="0.05" aria-label="Layer opacity">';
      main.querySelector('.lname').textContent = '🖌 ' + l.name;
      main.querySelector('.lsub').textContent = i === nail.active ? 'Painting on this one' : 'Paint · tap to paint on it';
      const range = main.querySelector('input');
      range.value = l.opacity;
      let pushed = false;
      range.addEventListener('input', () => { editor.updateLayer(i, { opacity: +range.value }, !pushed); pushed = true; });
      range.addEventListener('change', () => { pushed = false; });
      main.addEventListener('click', (ev) => { if (ev.target !== range) { editor.setActiveLayer(i); renderLayers(); } });
      li.append(main,
        iconBtn(l.visible ? 'i-eye' : 'i-eye-off', l.visible ? 'Hide' : 'Show', () => editor.updateLayer(i, { visible: !l.visible })),
        up, down);
      if (i > 0) li.append(iconBtn('i-flatten', 'Merge into the paint layer below', () => editor.mergeLayerDown(i)));
      li.append(iconBtn('i-trash', 'Delete layer', async () => {
        if (await askConfirm(`Delete "${l.name}"? You can undo this.`, 'Delete')) editor.deleteLayer(i);
      }));
    }
    ul.append(li);
  }
}
editor.addEventListener('layers', () => { renderLayers(); syncLayerChip(); });
function syncLayerChip() {
  const n = editor.currentNail;
  $('#layer-label').textContent = n.layers.length > 1 || n.items.length ? `${n.layer.name}${n.items.length ? ` +${n.items.length}` : ''}` : 'Layers';
}
$('#btn-layers').addEventListener('click', () => openSheet('sheet-layers'));

// ====================================================================== quick looks
let lookPal = PALETTES[0];
let lookScope = 'nail';
let lookCat = 'all';
let thumbJob = 0;
function openLooks() {
  openSheet('sheet-looks');
  renderLookPalettes();
  renderLookCats();
  renderLookThumbs();
  setupRemix();
}

// ---- inspo remix: Claude reads the set's reference photos and designs a version
let remixApi = null, remixCtl = null, remixHistory = [], remixLast = null;
// Claude's photo limits, kept here: the `sample` function Claude gives the page can't be written to
let remixImg = null, remixMax = 0;
const REMIX_ERR = {
  rate_limited: 'Claude is busy or you have hit a usage limit. Try again in a little while.',
  image_rejected: 'Claude couldn\u2019t take the photos, even as smaller copies. Add what the client wants in the box above and tap again for an idea from that, or remove the newest photo with its \u2715 and try again.',
  refused: 'Claude could not design from these photos. Try different ones.',
  invalid_json: 'That answer came back muddled. Tap Remix again.',
  session_expired: 'Please sign in to Claude again, then try again.',
  upstream_error: 'Something went wrong reaching Claude. Tap Remix to try again.',
};
let remixPhotoCount = 0;
let remixSent = [], remixRejectNote = ''; // what was last sent to Claude, shown if it's refused
function syncRemixButton() {
  const n = Math.min(remixPhotoCount, remixApi ? remixMax : 5);
  const brief = (meta.brief || '').trim();
  $('#remix-hint').textContent = n || brief
    ? `Claude reads ${[brief ? 'the description' : '', n ? `${n} reference photo${n === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')} and sketches an idea for you to take inspiration from. Your nails aren't changed.`
    : 'Describe what the client wants, add inspo photos, or both, and Claude will sketch an idea for you to take inspiration from.';
  $('#btn-remix').disabled = !(n || brief);
}
// the client's brief: one per set, editable from the photos sheet or the idea panel
document.addEventListener('input', (e) => {
  const t = e.target.closest && e.target.closest('.f-brief');
  if (!t) return;
  meta.brief = t.value.slice(0, 500);
  $$('.f-brief').forEach((x) => { if (x !== t) x.value = meta.brief; });
  markDirty();
  if (remixApi) syncRemixButton();
});
async function setupRemix() {
  if (remixApi === null && window.claude && claude.use) {
    remixApi = (await claude.use('sample').catch(() => null)) || false;
    if (remixApi) {
      // no photo support here: ideas still work from what the client wants
      const lim = await remixApi.limits().catch(() => null);
      remixImg = (lim && lim.images) || null;
      remixMax = remixImg ? remixImg.maxCount || 5 : 0;
    }
  }
  $('#remix').hidden = !remixApi;
  if (!remixApi) return;
  $$('.f-brief').forEach((t) => (t.value = meta.brief || ''));
  const recs = (await Promise.all(meta.board.map((id) => getPhoto(id)))).filter((r) => r && !r.idea);
  const row = $('#remix-photos');
  row.innerHTML = '';
  for (const r of remixMax ? recs.slice(-remixMax) : []) {
    // each thumbnail has a x to take that photo out of the set's inspo
    const cell = document.createElement('div');
    cell.className = 'remix-ph';
    const img = Object.assign(document.createElement('img'), { src: photoURL(r), alt: '' });
    const x = Object.assign(document.createElement('button'), { textContent: '\u00d7', className: 'remix-ph-x' });
    x.setAttribute('aria-label', 'Remove this photo');
    x.addEventListener('click', async () => {
      if (!(await askConfirm('Remove this photo from the set\u2019s inspo?', 'Remove'))) return;
      meta.board = meta.board.filter((id) => id !== r.id);
      markDirty();
      renderBoard();
      if (boardOn) mood.render();
      setupRemix();
    });
    cell.append(img, x);
    row.append(cell);
  }
  remixPhotoCount = recs.length;
  syncRemixButton();
}
$('#btn-remix-add').addEventListener('click', () => $('#remix-files').click());
$('#remix-files').addEventListener('change', async (e) => {
  await addFiles(e.target.files);
  e.target.value = '';
  setupRemix();
});
$('#btn-remix').addEventListener('click', () => runRemix(false));
$('#btn-remix-again').addEventListener('click', () => runRemix(true));
$('#btn-remix-stop').addEventListener('click', () => remixCtl && remixCtl.abort());
// keep an idea: the preview goes onto this set's reference photos to design from
/** Saves the current idea as a card (the five nails, its name, the colours and the thinking) in the set's photos. */
async function saveIdeaCard() {
  if (!remixLast) return null;
  const cv = $('#remix-preview');
  const plan = remixLast;
  const out = document.createElement('canvas');
  const W = cv.width;
  const g = out.getContext('2d');
  // wrap the idea sentence first so the card is the right height
  g.font = '18px system-ui, sans-serif';
  const words = (plan.idea || '').split(/\s+/), lines = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > W - 48 && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  out.width = W; out.height = cv.height + 120 + lines.length * 24;
  g.fillStyle = '#fbf8f6'; g.fillRect(0, 0, out.width, out.height);
  g.drawImage(cv, 0, 0);
  let y = cv.height + 34;
  g.fillStyle = '#2b2626'; g.font = '600 24px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText(`✨ ${plan.name}`, W / 2, y);
  y += 22;
  const hexes = [...new Set(['base', 'light', 'dark', 'aura', 'metal', 'outline'].map((k) => plan.pal[k]))];
  hexes.forEach((hex, k) => {
    const x = W / 2 + (k - (hexes.length - 1) / 2) * 36;
    g.beginPath(); g.arc(x, y + 14, 13, 0, Math.PI * 2); g.fillStyle = hex; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
  });
  y += 52;
  g.fillStyle = '#7d7370'; g.font = '18px system-ui, sans-serif';
  for (const l of lines) { g.fillText(l, W / 2, y); y += 24; }
  const blob = await canvasToBlob(out, 'image/png');
  const rec = await importPhoto(new File([blob], 'idea.png', { type: 'image/png' }));
  rec.idea = true; // a Claude idea, not inspo: never sent back to Claude as a reference
  await db.put('photos', rec);
  meta.board.push(rec.id);
  cloud.pushPhoto(rec).catch(() => {});
  markDirty();
  renderBoard();
  return rec;
}
$('#btn-remix-save').addEventListener('click', async () => {
  if (!(await saveIdeaCard())) return;
  $('#btn-remix-save').hidden = true;
  setupRemix();
  toast('Saved to this set’s reference photos and the Board');
});
// ---- ✨ Idea on the Board: Claude sketches an idea from the board's inspo and pins it right there
async function boardIdea() {
  await setupRemix();
  if (!remixApi) { toast('Ideas need the app opened as your Claude artifact'); return; }
  const recs = (await Promise.all(meta.board.map((id) => getPhoto(id)))).filter((r) => r && !r.idea);
  if (!recs.length && !(meta.brief || '').trim()) { toast('Add some inspo photos (or what the client wants) first'); return; }
  const btn = $('#mood-idea');
  btn.disabled = true;
  btn.textContent = '✨ Thinking…';
  toast('Claude is looking at your inspo. This can take up to a minute.', null, null, 6000);
  const before = remixLast;
  try {
    await runRemix(remixHistory.length > 0);
    if (remixLast && remixLast !== before) {
      const rec = await saveIdeaCard();
      if (rec && boardOn) await mood.placeNear(rec.id, 'nails');
      toast(`Idea added: ${remixLast.name}. Tap ✨ Idea again for another.`);
    } else toast($('#remix-idea').textContent || 'No idea this time. Try again in a moment.');
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Idea';
  }
}
$('#mood-idea').addEventListener('click', boardIdea);
$('#mood-draw').addEventListener('click', () => mood.setDraw(mood.drawMode ? null : 'pen'));
async function runRemix(again) {
  if (!remixApi) return;
  const recs = (await Promise.all(meta.board.map((id) => getPhoto(id)))).filter((r) => r && !r.idea).slice(remixMax ? -remixMax : Infinity); // none when photos can't be sent
  const brief = (meta.brief || '').trim();
  if (!recs.length && !brief) return;
  if (!again) remixHistory = [];
  remixCtl = new AbortController();
  const btns = ['#btn-remix', '#btn-remix-again'];
  btns.forEach((b) => ($(b).disabled = true));
  $('#btn-remix-stop').hidden = false;
  $('#remix-out').hidden = false;
  $('#remix-name').textContent = recs.length ? 'Looking at your inspo…' : 'Thinking about the brief…';
  $('#remix-preview').hidden = true;
  $('#remix-swatches').innerHTML = '';
  $('#btn-remix-save').hidden = true;
  $('#remix-idea').textContent = 'This can take up to a minute.';
  $('#remix-nails').innerHTML = '';
  try {
    // every photo is tidied first; one that can't be read at all is left out instead of stopping the idea
    let images = (await Promise.all(recs.map((r) => photoForClaude(r)))).filter(Boolean);
    const skipped = recs.length - images.length;
    if (skipped) toast(`${skipped} photo${skipped > 1 ? 's' : ''} couldn\u2019t be read, so Claude is using the other${images.length === 1 ? '' : 's'}.`, null, null, 5000);
    if (!images.length && !brief) throw Object.assign(new Error('no readable photos'), { code: 'image_rejected' });
    remixSent = images.map((b) => `${b.type.replace('image/', '')} ${Math.round(b.size / 1024)}KB`);
    const ask = (imgs) => remixApi.json(remixPrompt({ shape: editor.shape, length: editor.length, avoid: remixHistory, brief, photos: imgs.length }), {
      images: imgs.length ? imgs : undefined, signal: remixCtl.signal, cache: again ? false : undefined,
    });
    let raw;
    try { raw = await ask(images); } catch (e) {
      if (!e || e.code !== 'image_rejected' || !images.length) throw e;
      // Claude wouldn't take the photos: try once more with smaller, simpler copies...
      console.warn('photos rejected, retrying smaller', remixSent, e.message);
      remixRejectNote = e.message || '';
      images = (await Promise.all(recs.map((r) => photoForClaude(r, 800, 0.75)))).filter(Boolean);
      try { raw = await ask(images); } catch (e2) {
        if (!e2 || e2.code !== 'image_rejected' || !brief) throw e2;
        // ...and if they still won't go, an idea from the written brief alone, saying so
        raw = await ask([]);
        toast('Claude couldn\u2019t look at the photos this time, so this idea comes from what the client wants.', null, null, 6000);
      }
    }
    const plan = normaliseRemix(raw);
    remixHistory.push(`${plan.name} (${plan.nails.map((n) => n.look).join(', ')})`);
    // an idea to look at, never painted onto her nails: a preview of the five nails
    const seed = Math.floor(Math.random() * 1e6);
    const cv = $('#remix-preview');
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    const top = 545 - ({ short: 255, medium: 330, long: 420, xlong: 510 })[editor.length];
    const sc = Math.min((cv.height - 16) / (545 + 30 - top), (cv.width / 5) / (HALF * 2 + 40));
    plan.nails.forEach((n, finger) => {
      const nail = new NailState();
      paintLook(nail, finger, n.look, plan.pal, { shape: editor.shape, length: editor.length, seed: seed + finger, texture: n.texture, finish: n.finish, gems: n.gems });
      const cx = (cv.width / 5) * (finger + 0.5);
      g.setTransform(sc, 0, 0, sc, cx - 120 * sc, 8 - top * sc);
      drawNail(g, nail, editor.shape, editor.length, { finger, skin: PRESSON, px: 1 / sc });
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    cv.hidden = false;
    remixLast = plan;
    $('#remix-name').textContent = plan.name;
    $('#remix-idea').textContent = plan.idea;
    const sw = $('#remix-swatches');
    sw.innerHTML = '';
    for (const hex of [...new Set(['base', 'light', 'dark', 'aura', 'metal', 'outline'].map((k) => plan.pal[k]))]) {
      const b = document.createElement('button');
      b.className = 'remix-sw';
      b.style.background = hex;
      b.setAttribute('aria-label', `Paint with ${hex}`);
      b.addEventListener('click', () => { setColour(hex); toast(`Colour ${hex.toUpperCase()} ready to paint with`); });
      sw.append(b);
    }
    const ol = $('#remix-nails');
    ol.innerHTML = '';
    plan.nails.forEach((n, i) => {
      const look = LOOKS.find((l) => l.id === n.look).label;
      const extra = [n.texture ? (EFFECTS.find((e) => e.id === n.texture.effect) || {}).label : '', n.finish === 'matte' ? 'matte' : ''].filter(Boolean).join(', ');
      ol.append(Object.assign(document.createElement('li'), { textContent: `${FINGERS[i]}: ${look}${extra ? ` (${extra})` : ''}${n.note ? ` — ${n.note}` : ''}` }));
    });
    $('#btn-remix-save').hidden = false;
  } catch (e) {
    const code = e && e.code;
    if (code === 'cancelled') { $('#remix-out').hidden = !remixHistory.length; }
    else if (code === 'images_unavailable') {
      // photos can't go to Claude in this view: keep ideas from the written brief
      remixImg = null; remixMax = 0;
      $('#remix-name').textContent = 'Photos can\u2019t be sent from here';
      $('#remix-idea').textContent = 'Write what the client wants in the box above and tap again for an idea from that.';
    } else if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) { remixApi = false; $('#remix').hidden = true; $('#mood-idea').hidden = true; }
    else {
      $('#remix-name').textContent = 'No remix this time';
      $('#remix-idea').textContent = REMIX_ERR[code] || REMIX_ERR.upstream_error;
      if (code === 'image_rejected') {
        // details to screenshot, so the cause can be found
        const lim = remixImg || {};
        $('#remix-idea').append(Object.assign(document.createElement('small'), { className: 'remix-why',
          textContent: `Details: sent ${remixSent.join(', ') || 'no photos'}; allowed ${lim.maxCount ?? '?'} photos, ${lim.mediaTypes ? lim.mediaTypes.join('/') : '?'}, up to ${lim.maxInputBytes ? Math.round(lim.maxInputBytes / 1048576) + 'MB' : '?'}. ${remixRejectNote || (e && e.message) || ''}` }));
      }
    }
  } finally {
    btns.forEach((b) => ($(b).disabled = false));
    $('#btn-remix-stop').hidden = true;
    remixCtl = null;
  }
}
$('#btn-looks').addEventListener('click', openLooks);
$('#looks-scope').addEventListener('click', (e) => {
  const b = e.target.closest('[data-scope]');
  if (!b) return;
  lookScope = b.dataset.scope;
  $$('#looks-scope [data-scope]').forEach((x) => x.classList.toggle('on', x === b));
});
function renderLookPalettes() {
  const row = $('#looks-pal');
  row.innerHTML = '';
  for (const p of PALETTES) {
    const b = document.createElement('button');
    b.className = p === lookPal ? 'on' : '';
    const sw = document.createElement('span');
    sw.className = 'sw';
    for (const c of [p.base, p.dark, p.aura, p.metal]) { const i = document.createElement('i'); i.style.background = c; sw.append(i); }
    b.append(sw, document.createTextNode(p.label));
    b.addEventListener('click', () => { lookPal = p; renderLookPalettes(); renderLookThumbs(); });
    row.append(b);
  }
}
function renderLookCats() {
  const row = $('#looks-cats');
  row.innerHTML = '';
  if (lookCat === 'fav' && !favs.looks.length) lookCat = 'all';
  const cats = favs.looks.length ? [CATS[0], { id: 'fav', label: '♥ Favourites' }, ...CATS.slice(1)] : CATS;
  for (const c of cats) {
    const b = Object.assign(document.createElement('button'), { textContent: c.label, className: c.id === lookCat ? 'on' : '' });
    b.addEventListener('click', () => { lookCat = c.id; renderLookCats(); renderLookThumbs(); });
    row.append(b);
  }
}
function renderLookThumbs() {
  const grid = $('#looks-grid');
  grid.innerHTML = '';
  const job = ++thumbJob;
  const shape = editor.shape, length = editor.length;
  const cards = favFirst('looks', LOOKS.filter((l) => lookCat === 'all' || (lookCat === 'fav' ? isFav('looks', l.id) : l.cat === lookCat))).map((look) => {
    const b = document.createElement('button');
    const cv = document.createElement('canvas');
    cv.width = 112; cv.height = 224;
    b.append(cv, document.createTextNode(look.label));
    if (look.hero) b.append(Object.assign(document.createElement('small'), { textContent: 'statement' }));
    b.append(heart('looks', look.id));
    b.addEventListener('click', (e) => {
      if (e.target.closest('[data-fav]')) { toggleFav('looks', look.id); renderLookCats(); renderLookThumbs(); return; }
      applyLook(look.id);
    });
    grid.append(b);
    return { look, cv };
  });
  // draw the previews a few at a time so the sheet opens instantly
  let i = 0;
  const step = () => {
    if (job !== thumbJob || i >= cards.length) return;
    const { look, cv } = cards[i++];
    const n = new NailState();
    paintLook(n, 2, look.id, lookPal, { shape, length, seed: 7 });
    const g = cv.getContext('2d');
    const top = 545 - ({ short: 255, medium: 330, long: 420, xlong: 510 })[length];
    const sc = Math.min(224 / (545 + 40 - top), 112 / (HALF * 2 + 30));
    g.setTransform(sc, 0, 0, sc, 56 - 120 * sc, 8 - top * sc);
    drawNail(g, n, shape, length, { finger: 2, skin: PRESSON, px: 1 / sc });
    setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
function paintNails(assign) {
  const snaps = assign.map((a) => editor._snapshot(editor.hands[a.hand][a.finger]));
  for (const a of assign) {
    const n = editor.hands[a.hand][a.finger];
    paintLook(n, a.finger, a.look, lookPal, { shape: editor.shapeOf(n), length: editor.lengthOf(n), seed: a.seed, flip: a.flip });
    n.changed();
  }
  editor._pushSnap(snaps);
  editor.emit('change');
  editor.requestRender();
  syncUI();
}
function applyLook(id) {
  closeSheets();
  const seed = Math.floor(Math.random() * 1e6);
  if (lookScope === 'nail') {
    paintNails([{ hand: editor.hand, finger: editor.finger, look: id, seed, flip: editor.hand === 'L' }]);
    const label = LOOKS.find((l) => l.id === id).label;
    toast(`${label} on the ${FINGERS[editor.finger].toLowerCase()}`, 'Undo', () => editor.undo());
  } else {
    buildSet(LOOKS.find((l) => l.id === id).hero ? id : null, seed, id);
  }
}
function buildSet(heroId, seed, calmId = null) {
  let plan = planSet(heroId, seed);
  if (!heroId && calmId) plan = plan.map((l, i) => (i === 1 || i === 4 ? calmId : l));
  const assign = [];
  for (const hand of ['R', 'L']) plan.forEach((look, finger) => assign.push({ hand, finger, look, seed: seed + finger, flip: hand === 'L' }));
  paintNails(assign);
  toast('Whole set built (left hand mirrored). Tap a nail to change it.', 'Undo', () => editor.undo(), 4200);
}
$('#btn-looks-mix').addEventListener('click', () => {
  closeSheets();
  const seed = Math.floor(Math.random() * 1e6);
  const looks = mixMatch(seed);
  const assign = looks.map((look, i) => ({ hand: i < 5 ? 'R' : 'L', finger: i % 5, look, seed: seed + i, flip: i >= 5 }));
  paintNails(assign);
  toast('Mix & match set built: every nail is different. Tap again for a new mix.', 'Undo', () => editor.undo(), 4200);
});
$('#btn-looks-surprise').addEventListener('click', () => {
  closeSheets();
  buildSet(null, Math.floor(Math.random() * 1e6));
});
$('#btn-add-layer').addEventListener('click', () => editor.addLayer());

// ====================================================================== saved designs
async function renderSaved() {
  const list = (await db.get('kv', 'saved')) || [];
  const grid = $('#saved-grid');
  grid.innerHTML = '';
  $('#saved-empty').hidden = list.length > 0;
  for (const s of list) {
    const card = document.createElement('div');
    card.className = 'sv-card';
    const img = document.createElement('img');
    img.src = URL.createObjectURL(s.thumb);
    img.alt = '';
    const name = Object.assign(document.createElement('span'), { textContent: s.name });
    const del = iconBtn('i-close', 'Delete saved design', async () => {
      if (!(await askConfirm(`Delete "${s.name}" from saved designs?`, 'Delete'))) return;
      await db.put('kv', list.filter((x) => x.id !== s.id), 'saved');
      renderSaved();
    });
    del.classList.add('sv-del');
    card.append(del, img, name);
    card.addEventListener('click', async () => {
      closeSheets();
      await editor.importNail(s.data);
      toast(`"${s.name}" added to the ${FINGERS[editor.finger].toLowerCase()}`, 'Undo', () => editor.undo());
    });
    grid.append(card);
  }
}
$('#saved-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!editor.currentNail.hasContent()) { toast('Design this nail first, then save it'); return; }
  const name = $('#saved-name').value.trim() || `Design ${new Date().toLocaleDateString()}`;
  const data = await editor.exportNail();
  const c = document.createElement('canvas');
  c.width = 108; c.height = 192;
  const g = c.getContext('2d');
  const s = 0.32;
  const top = 545 - ({ short: 255, medium: 330, long: 420, xlong: 510 })[editor.lengthOf(editor.currentNail)];
  g.setTransform(s, 0, 0, s, (108 - 240 * s) / 2, (192 - (545 - top) * s) / 2 - top * s);
  drawNail(g, editor.currentNail, editor.shape, editor.length, { px: 1 / s, finger: editor.finger, skin: skinHex(editor.skin) });
  const thumb = await canvasToBlob(c, 'image/png');
  const list = (await db.get('kv', 'saved')) || [];
  list.unshift({ id: uid(), name, thumb, data });
  await db.put('kv', list.slice(0, 60), 'saved');
  $('#saved-name').value = '';
  $('#saved-name').blur();
  toast('Saved. Find it in Saved designs.');
  renderSaved();
});

// ====================================================================== quick tour
const TOUR = [
  ['i-hand', 'Welcome!', 'Tap a nail to pick it. Pinch with two fingers to zoom in, and drag with two fingers to move around.'],
  ['i-brush', 'Paint', 'Pick Brush, Fill or Effects at the bottom, then paint on the nail. To copy a colour from the nail, tap Pick colour.'],
  ['i-shapes', 'Add art', 'Art has French tips, designs, gems, 3D gel and patterns. Drag a piece with one finger to move it; put two fingers on it to pinch bigger or smaller and twist to turn it.'],
  ['i-layers', 'In front or behind', 'Tap a piece, then Bring forward, Send backward or Paint on top, for example to draw lines over a French tip.'],
  ['i-undo', 'Oops? Undo', 'Tap the undo arrow at the top, or tap the screen with two fingers. Three fingers brings it back.'],
  ['i-heart-outline', 'Short on time?', 'Tap Quick looks for ready-made designs, a whole set in one tap, or an idea from your inspo photos.'],
  ['i-board', 'Your board', 'Board shows your nails next to your inspo. Add photos, notes and words, drag them around, then tap Make a post.'],
  ['i-help', 'Not sure what a button does?', 'Tap the ? at the top of any screen. It shows each button and what it does.'],
  ['i-list', 'Make it for real', 'When you\u2019re happy, open \u22ef then How to recreate for the quickest step-by-step way to do the set.'],
];
let tourStep = 0;
function startTour() {
  tourStep = 0;
  $('#tour').hidden = false;
  showTour();
}
function showTour() {
  const [icon, title, text] = TOUR[tourStep];
  $('#tour-art').innerHTML = `<svg><use href="#${icon}"/></svg>`;
  $('#tour-title').textContent = title;
  $('#tour-text').textContent = text;
  $('#tour-dots').innerHTML = TOUR.map((_, i) => `<i class="${i === tourStep ? 'on' : ''}"></i>`).join('');
  $('#tour-next').textContent = tourStep === TOUR.length - 1 ? 'Let\u2019s go' : 'Next';
}
function endTour() {
  $('#tour').hidden = true;
  db.put('kv', true, 'toured').catch(() => {});
}
$('#tour-next').addEventListener('click', () => { if (++tourStep >= TOUR.length) endTour(); else showTour(); });
$('#tour-skip').addEventListener('click', endTour);

// ====================================================================== "What can I do here?" help
// Each screen lists its buttons: a copy of the real button, then what it does. [selector or emoji, name, what it does]
const HELP = {
  top: ['Top of the screen', [
    ['#btn-gallery', 'Sets', 'All your saved sets. Everything saves by itself.'],
    ['#btn-details', 'Set name', 'Client, appointment, press-on sizes and notes.'],
    ['#btn-undo', 'Undo', 'Takes back your last change and tells you what came back. Or tap the screen with two fingers.'],
    ['#btn-redo', 'Redo', 'Puts it back again. Or tap with three fingers.'],
    ['#btn-more', 'More', 'How to recreate, Start a new set, Export, Mirror, Saved designs and more.'],
    ['#seg-mode [data-mode="hand"]', 'Hand', 'See all five nails at once.'],
    ['#seg-mode [data-mode="single"]', 'Detail', 'One nail, big, for fine work. ‹ › moves to the next nail.'],
    ['#seg-mode [data-mode="board"]', 'Board', 'Your nails next to your inspo photos, notes and colours.'],
    ['#seg-hand', 'Left / Right', 'Switch hands.'],
  ]],
  stage: ['On the nails', [
    ['#btn-shape', 'Shape', 'Nail shape, length and skin tone.'],
    ['#btn-layers', 'Layers', 'Every design piece and paint layer on this nail.'],
    ['#btn-fit', 'Fit', 'Zooms back so you can see everything.'],
    ['#btn-guides', 'Guides', 'Lines that help you place things in the middle.'],
    ['#btn-balance', 'Check', 'Looks at colours and balance across the set.'],
    ['#btn-looks', 'Quick looks', 'Ready-made designs and whole sets in one tap.'],
  ]],
  tools: ['Bottom tools', [
    ['#toolbar [data-tool="brush"]', 'Brush', 'Paint freehand: round, liner, airbrush, blooming gel and more.'],
    ['#toolbar [data-tool="eraser"]', 'Eraser', 'Rub out paint.'],
    ['#toolbar [data-tool="fill"]', 'Fill', 'Colour a whole nail, gradients, aura and edge glow.'],
    ['#toolbar [data-tool="shape"]', 'Art', 'French tips, dots, designs, gems, 3D gel, patterns and words.'],
    ['#toolbar [data-tool="effect"]', 'Effects', 'Chrome, cat eye, glitter and finish (glossy or matte).'],
    ['#toolbar [data-tool="photo"]', 'Select', 'Tap a piece you placed to move, size, turn or recolour it.'],
    ['#btn-colour', 'Colour', 'Pick a colour or one of your saved gels.'],
  ]],
  brush: ['Brush options', [
    ['#row-brushes [data-brush="round"]', 'Brush types', 'Round for general painting, Liner for thin lines, Airbrush for soft fades.'],
    ['#row-brushes [data-brush="bloom"]', 'Blooming gel', 'Drop colour and watch it spread, then tap Cure to freeze it.'],
    ['#row-brushes [data-brush="blend"]', 'Blend', 'Smudges colours together softly.'],
    ['#row-brushes [data-pick]', 'Pick colour', 'Touch the nail to copy a colour from it.'],
    ['#btn-mirror-draw', 'Mirror', 'Paint one side and the other side copies it.'],
    ['#row-size', 'Size', 'How big the brush is.'],
  ]],
  eraser: ['Eraser options', [['#row-size', 'Size', 'How big the eraser is.']]],
  fill: ['Fill options', [
    ['#seg-fill', 'Fill types', 'Solid, Gradient, Aura (smoky centre), Edge glow and Outline.'],
    ['#seg-fill + .pick-chip', 'Pick from nail', 'Copy a colour that is already on a nail.'],
  ]],
  shape: ['Art options', [
    ['#art-tabs', 'Art tabs', 'Basics, Designs, Gems, 3D gel, Patterns and Text.'],
    ['#row-shapes [data-shape="french"]', 'French tip', 'Pick a style, then tap a nail. Drag up or down for the depth.'],
    ['♡', 'Heart', 'Tap the heart on a French style to make it a favourite. Favourites show first.'],
    ['#item-done', 'Done', 'When you are moving a piece, Done puts it down.'],
    ['#item-fwd', 'Bring forward / Send backward', 'Moves the selected piece in front of or behind paint and other pieces.'],
    ['#item-paint', 'Paint on top', 'Adds a paint layer on top of the selected piece, so you can draw over a French tip.'],
    ['✌️', 'Two fingers on a piece', 'Pinch to resize, twist to rotate, drag to move. Two fingers anywhere else zoom the whole view.'],
  ]],
  effect: ['Effects options', [
    ['#row-effects', 'Effects', 'Chrome, cat eye and more. Tap a nail for the whole nail, or drag to paint.'],
    ['#strength', 'Strength', 'How strong the effect is.'],
    ['#seg-finish', 'Finish', 'Glossy or matte top coat. All nails sets every nail.'],
  ]],
  photo: ['Select options', [
    ['#btn-lasso', 'Lasso paint', 'Draw around paint to turn it into a piece you can move.'],
    ['#btn-open-board', 'Add a photo', 'Add inspo photos to this set.'],
    ['#item-dup', 'Duplicate', 'Makes a copy of the selected piece.'],
    ['#item-flip', 'Flip', 'Mirror the piece left to right.'],
    ['#item-delete', 'Remove', 'Take the piece off the nail.'],
  ]],
  board: ['The Board', [
    ['#mood-photo', 'Photo', 'Add inspo photos to the Board.'],
    ['#mood-note', 'Note', 'A sticky note for ideas.'],
    ['#mood-text', 'Words', 'A big title or label.'],
    ['#mood-swatch', 'Colour', 'Add a colour swatch.'],
    ['#mood-draw', 'Draw', 'Pen, arrows and eraser right on the Board.'],
    ['#mood-idea', '✨ Idea', 'Claude sketches an idea from your inspo. Just for inspiration.'],
    ['↶', 'Undo / Redo', 'Take back or bring back a Board change.'],
    ['📮', 'Make a post', 'Turn the Board into a picture for a post or story.'],
    ['▾', 'More', 'Layout, Background and © Credits. When something is selected: Copy, Bring forward, Send back and Lock.'],
    ['🗑', 'Take off board', 'Tap a photo or note, then Take off board (or Delete) right next to it.'],
    ['✂', 'Crop and © Credit', 'Tap a photo to trim it or credit the artist who made the nails.'],
  ]],
  'sheet-looks': ['Quick looks', [
    ['#btn-remix', 'Get an idea', 'Claude looks at your inspo and sketches an idea. Your nails don’t change.'],
    ['#looks-scope', 'This nail / Whole set', 'Choose where the look goes.'],
    ['#looks-pal', 'Colours', 'The colours every look uses.'],
    ['#btn-looks-surprise', 'Surprise me', 'Builds a whole themed set.'],
    ['#btn-looks-mix', 'Mix & match', 'Every nail gets its own design.'],
    ['♡', 'Heart', 'Tap the heart on a look to make it a favourite. Favourites show first and get their own ♥ tab.'],
  ]],
  'sheet-plan': ['How to recreate', [
    ['#pv-next', 'Next / Back', 'Step through, one lamp round at a time.'],
    ['#pv-list', 'See all steps', 'Every step as a list.'],
    ['#btn-copy-plan', 'Copy plan', 'Copy the steps to paste into your notes.'],
  ]],
  'sheet-colour': ['Colour', [
    ['#sv', 'Colour box', 'Drag to choose how light and bright.'],
    ['#hue', 'Rainbow bar', 'Drag to choose the colour.'],
    ['#btn-pick-canvas', 'Pick from nail', 'Copy a colour from a nail.'],
    ['#btn-save-gel', 'Add current', 'Save this colour as one of your gels, with its brand and shade.'],
  ]],
  'sheet-board': ['Reference photos', [
    ['#sheet-board .opt-row.three', 'Photos, Camera, Paste', 'Three ways to add inspo.'],
    ['#board-grid', 'Photos', 'Tap a photo to pick colours, crop it or credit the artist.'],
  ]],
  'sheet-credit': ['Credit the artist', [
    ['#cr-who', 'Original artist', 'The person who made the nails, not who reposted them.'],
    ['#cr-ok', 'Checked', 'Tick once you are sure it’s the original artist.'],
    ['#cr-find', '✨ Look for credit', 'Claude reads watermarks and @handles in the photo.'],
  ]],
  'sheet-shape': ['Shape & hand', [
    ['#seg-shape-scope', 'Whole set / Selected nail', 'Change every nail, or just one for a feature nail.'],
    ['#seg-length', 'Length', 'Short to extra long.'],
    ['#skin-row', 'Skin tone', 'Preview on a skin tone like your client’s.'],
  ]],
  'sheet-layers': ['Layers', [
    ['#layer-stack', 'On this nail', 'Everything on the nail, top first. The arrows move a piece or paint layer in front or behind.'],
    ['#btn-add-layer', 'Add layer', 'A new paint layer on top, so you can paint without touching what’s below.'],
  ]],
  'sheet-export': ['Export', [
    ['#seg-export', 'Picture types', 'Design sheet, post, story, Board or time-lapse video.'],
    ['#btn-share', 'Share', 'Send it to another app.'],
    ['#btn-download', 'Save image', 'Save it to your phone.'],
  ]],
  'sheet-saved': ['Saved designs', [
    ['#saved-form', 'Save this nail', 'Keep a nail you love to use again in any set.'],
  ]],
  viewer: ['Photo screen', [
    ['#viewer [data-vmode="pick"]', 'Sample', 'Drag over the photo to copy a colour.'],
    ['#viewer [data-vmode="crop"]', 'Crop', 'Drag a box, then Crop, Keep both or Place on nail.'],
    ['#v-palette-btn', 'Get palette', 'All the main colours in the photo.'],
    ['#v-credit', '© Credit', 'Write down who made the nails.'],
  ]],
  gallery: ['Saved sets', [
    ['#g-new', 'New', 'Start a new set, step by step.'],
    ['#g-search', 'Search', 'Find a set by design, client or notes.'],
    ['✏️', 'Edit, copy, delete', 'The buttons under each set.'],
  ]],
};
function helpIcon(ref) {
  const el = ref && /^[#.]/.test(ref) ? $(ref) : null;
  const box = Object.assign(document.createElement('div'), { className: 'help-ico' });
  if (!el) { box.textContent = ref || '•'; box.classList.add('emoji'); return box; }
  const c = el.cloneNode(true);
  c.removeAttribute('id');
  c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  c.hidden = false;
  c.classList.remove('on');
  c.setAttribute('aria-hidden', 'true');
  c.inert = true;
  box.append(c);
  return box;
}
function openHelp(keys) {
  const list = $('#help-list');
  list.innerHTML = '';
  for (const key of keys) {
    const sec = HELP[key];
    if (!sec) continue;
    list.append(Object.assign(document.createElement('h3'), { textContent: sec[0] }));
    for (const [ref, name, text] of sec[1]) {
      if (ref === '#mood-idea' && $('#mood-idea').hidden) continue;
      const row = Object.assign(document.createElement('div'), { className: 'help-row' });
      const words = document.createElement('div');
      words.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: text }));
      row.append(helpIcon(ref), words);
      list.append(row);
    }
  }
  $('#help').hidden = false;
  list.scrollTop = 0;
}
const closeHelp = () => { $('#help').hidden = true; };
$('#help-close').addEventListener('click', closeHelp);
$('#help-ok').addEventListener('click', closeHelp);
$('#help').addEventListener('click', (e) => { if (e.target.id === 'help') closeHelp(); });
$('#btn-help').addEventListener('click', () => openHelp(boardOn ? ['board', 'top'] : [editor.tool, 'tools', 'stage', 'top']));
// a ? in every sheet that has help, next to its close button
for (const id of Object.keys(HELP).filter((k) => k.startsWith('sheet-'))) {
  const head = $(`#${id} .sheet-head`);
  if (!head) continue;
  const b = Object.assign(document.createElement('button'), { className: 'icon-btn help-btn', textContent: '?' });
  b.dataset.help = id;
  b.setAttribute('aria-label', 'What do these buttons do?');
  head.querySelector('[data-close]').before(b);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-help]');
  if (b) openHelp([b.dataset.help]);
});

// ====================================================================== start a new set, step by step
let wizStep = 0;
const WIZ_STEPS = 4;
function openWizard() {
  wizStep = 0;
  $('#wiz-client').value = meta.client || '';
  $('#wiz-name').value = meta.name || '';
  $$('#wiz .f-brief').forEach((t) => (t.value = meta.brief || ''));
  const grid = $('#wiz-shapes');
  if (!grid.childElementCount) {
    for (const s of SHAPES.filter((x) => !x.feature)) {
      const b = document.createElement('button');
      b.dataset.shape = s.id;
      const c = document.createElement('canvas');
      c.width = 108; c.height = 184;
      b.append(c, Object.assign(document.createElement('span'), { textContent: s.label }));
      grid.append(b);
    }
    for (const l of LENGTHS) {
      const b = Object.assign(document.createElement('button'), { textContent: l.label });
      b.dataset.length = l.id;
      $('#wiz-length').append(b);
    }
  }
  $('#wiz').hidden = false;
  showWizStep();
  setTimeout(() => $('#wiz-client').focus(), 50);
}
function syncWizShapes() {
  $$('#wiz-shapes [data-shape]').forEach((b) => {
    const on = b.dataset.shape === editor.shape;
    b.classList.toggle('on', on);
    const c = b.querySelector('canvas'), g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const s = Math.min(c.width / NW, c.height / NH) * 0.98;
    g.setTransform(s, 0, 0, s, (c.width - NW * s) / 2, (c.height - NH * s) / 2);
    g.fillStyle = on ? '#8f4357' : '#d9cfcb';
    g.fill(nailPath(b.dataset.shape, editor.length));
  });
  $$('#wiz-length [data-length]').forEach((b) => b.classList.toggle('on', b.dataset.length === editor.length));
}
async function syncWizPhotos() {
  const box = $('#wiz-photos');
  const recs = (await Promise.all(meta.board.map((id) => getPhoto(id)))).filter(Boolean);
  box.innerHTML = '';
  for (const r of recs) box.append(Object.assign(document.createElement('img'), { src: await thumbURL(r), alt: 'Inspo photo' }));
  if (!recs.length) box.append(Object.assign(document.createElement('span'), { className: 'wiz-sub', textContent: 'No photos yet. You can add them later too.' }));
}
function showWizStep() {
  $$('#wiz [data-wiz]').forEach((el) => (el.hidden = +el.dataset.wiz !== wizStep));
  $('#wiz-dots').innerHTML = Array.from({ length: WIZ_STEPS }, (_, i) => `<i class="${i === wizStep ? 'on' : ''}"></i>`).join('');
  $('#wiz-back').textContent = wizStep === 0 ? 'Skip' : '‹ Back';
  $('#wiz-next').textContent = wizStep === WIZ_STEPS - 1 ? 'Open the Board' : 'Next ›';
  if (wizStep === 1) syncWizShapes();
  if (wizStep === 2) syncWizPhotos();
  if (wizStep === 3) {
    const shape = SHAPES.find((s) => s.id === editor.shape), len = LENGTHS.find((l) => l.id === editor.length);
    const n = meta.board.length;
    $('#wiz-summary').textContent = `${meta.client ? meta.client + ': ' : ''}${len.label.toLowerCase()} ${shape.label.toLowerCase()}, ${n} inspo photo${n === 1 ? '' : 's'}.`;
  }
}
function saveWizText() {
  meta.client = $('#wiz-client').value.trim();
  meta.name = $('#wiz-name').value.trim();
  markDirty();
  syncMeta();
}
$('#wiz-shapes').addEventListener('click', (e) => { const b = e.target.closest('[data-shape]'); if (b) { editor.setShape(b.dataset.shape, false); syncWizShapes(); syncUI(); } });
$('#wiz-length').addEventListener('click', (e) => { const b = e.target.closest('[data-length]'); if (b) { editor.setLength(b.dataset.length); syncWizShapes(); syncUI(); } });
for (const id of ['#wiz-files', '#wiz-camera']) {
  $(id).addEventListener('change', async (e) => { await addFiles([...e.target.files]); e.target.value = ''; syncWizPhotos(); });
}
$('#wiz-paste').addEventListener('click', async () => { $('#btn-paste').click(); setTimeout(syncWizPhotos, 1500); });
$('#wiz-next').addEventListener('click', () => {
  if (wizStep === 0) saveWizText();
  if (wizStep < WIZ_STEPS - 1) { wizStep++; showWizStep(); return; }
  $('#wiz').hidden = true;
  closeSheets();
  showBoard(true);
  syncUI();
});
$('#wiz-back').addEventListener('click', () => {
  if (wizStep === 0) { saveWizText(); $('#wiz').hidden = true; return; }
  wizStep--;
  showWizStep();
});

// ====================================================================== how to recreate
let lastPlan = null;
function openPlan() {
  openSheet('sheet-plan');
  const plan = buildPlan(editor, meta, gels);
  lastPlan = plan;
  const ol = $('#plan-steps');
  ol.innerHTML = '';
  $('#plan-tips').innerHTML = '';
  if (plan.empty) {
    $('#plan-visual').hidden = true;
    $('#plan-summary').textContent = 'Design some nails first, then come back for a step-by-step plan.';
    return;
  }
  $('#plan-summary').innerHTML = '';
  const sum = document.createElement('span');
  sum.innerHTML = `<b></b> steps · about <b></b> · <b></b> nails` + (SYS_LAMP() ? ` · <b>${plan.cures}</b> lamp rounds` : '');
  const bs = sum.querySelectorAll('b');
  bs[0].textContent = plan.steps.length;
  bs[1].textContent = plan.minutes >= 60 ? `${Math.floor(plan.minutes / 60)} h ${plan.minutes % 60} min` : `${plan.minutes} min`;
  bs[2].textContent = plan.nails;
  $('#plan-summary').append(sum);
  for (const s of plan.steps) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="pt"></span><span class="pn"></span><span class="pd"></span>';

    if (s.colour) {
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.setProperty('--c', s.colour);
      li.querySelector('.pt').append(sw);
    }
    li.querySelector('.pt').append(document.createTextNode(s.title));
    li.querySelector('.pn').textContent = s.nails;
    li.querySelector('.pd').textContent = s.detail || '';
    ol.append(li);
  }
  for (const t of plan.tips) $('#plan-tips').append(Object.assign(document.createElement('li'), { textContent: t }));
  showPlanStep(plan, 0);
}
// ---- picture-book view: one step at a time, the set as it looks after it, its nails bright, the rest faded
let pvStep = 0;
// one page per lamp round: every step on the page goes on before the same cure
function showPlanStep(plan, i) {
  const rounds = plan.rounds;
  pvStep = Math.max(0, Math.min(rounds.length - 1, i));
  const rd = rounds[pvStep];
  const lampNo = rounds.slice(0, pvStep + 1).filter((r) => r.lamp).length;
  $('#plan-visual').hidden = false;
  const lampRounds = rounds.filter((r) => r.lamp).length;
  $('#pv-num').textContent = rd.lamp && lampRounds > 1 ? `Round ${lampNo} of ${lampRounds}` : `Page ${pvStep + 1} of ${rounds.length}`;
  const box = $('#pv-title');
  box.innerHTML = '';
  $('#pv-sw').hidden = true;
  const list = document.createElement('div');
  list.className = 'pv-list';
  for (const k of rd.steps) {
    const s = plan.steps[k];
    const row = document.createElement('div');
    row.className = 'pv-row';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    if (s.colour) sw.style.setProperty('--c', s.colour); else sw.classList.add('none');
    const t = document.createElement('div');
    t.innerHTML = '<b></b><small></small>';
    t.querySelector('b').textContent = s.title;
    t.querySelector('small').textContent = s.nails;
    row.append(sw, t);
    list.append(row);
  }
  box.append(list);
  $('#pv-nails').textContent = rd.lamp ? (SYS_LAMP() ? (rd.twice ? '💡 Then cure all these nails together. Do this round twice for two coats.' : '💡 Then cure all these nails together') : (rd.twice ? 'Then let them dry. Do this round twice for two coats.' : 'Then let them dry')) : '';
  $('#pv-detail').innerHTML = '';
  for (const k of rd.steps) {
    const s = plan.steps[k];
    if (!s.detail) continue;
    const p = document.createElement('p');
    p.innerHTML = '<b></b> ';
    p.querySelector('b').textContent = s.title + ':';
    p.append(document.createTextNode(s.detail));
    $('#pv-detail').append(p);
  }
  $('.pv-how').open = false;
  $('.pv-how').hidden = !$('#pv-detail').childElementCount;
  const pic = $('#pv-pic');
  pic.innerHTML = '';
  const cv = renderStage(plan, pvStep, rd.on ? new Set(rd.on) : null);
  cv.setAttribute('aria-label', `How the set looks after page ${pvStep + 1}`);
  pic.append(cv);
  $('#pv-back').disabled = pvStep === 0;
  $('#pv-next').textContent = pvStep === rounds.length - 1 ? 'Done ✓' : 'Next ›';
  const dots = $('#pv-dots');
  dots.innerHTML = '';
  rounds.forEach((_, k) => {
    const d = document.createElement('button');
    d.className = k === pvStep ? 'on' : k < pvStep ? 'done' : '';
    d.setAttribute('aria-label', `Go to page ${k + 1}`);
    d.addEventListener('click', () => showPlanStep(plan, k));
    dots.append(d);
  });
}
const SYS_LAMP = () => !['dip', 'polish'].includes(meta.system);
$('#pv-back').addEventListener('click', () => lastPlan && showPlanStep(lastPlan, pvStep - 1));
$('#pv-next').addEventListener('click', () => {
  if (!lastPlan) return;
  if (pvStep === lastPlan.rounds.length - 1) { closeSheets(); toast('All done! 💅'); return; }
  showPlanStep(lastPlan, pvStep + 1);
});
// swipe left/right on the picture to change step
{
  let sx = null;
  $('#pv-pic').addEventListener('pointerdown', (e) => { sx = e.clientX; });
  $('#pv-pic').addEventListener('pointerup', (e) => {
    if (sx === null || !lastPlan) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) showPlanStep(lastPlan, pvStep + (dx < 0 ? 1 : -1));
  });
}
$('#pv-list').addEventListener('click', () => {
  const list = $('#plan-steps');
  list.hidden = !list.hidden;
  $('#pv-list').textContent = list.hidden ? 'See all steps as a list' : 'Hide the list';
});
/** The set with only the layers and pieces that are done by this step. */
function renderStage(plan, upTo, focus = null) {
  const saved = [];
  for (const h of ['R', 'L']) for (const n of editor.hands[h]) {
    for (const l of n.layers) { saved.push([l, 'visible', l.visible]); if (!(plan.reveal.get(l) <= upTo)) l.visible = false; }
    for (const it of n.items) { saved.push([it, 'hidden', it.hidden]); if (!(plan.reveal.get(it) <= upTo)) it.hidden = true; }
  }
  try { return renderHands(editor, focus); }
  finally { for (const [o, k, v] of saved) o[k] = v; }
}
$('#btn-layers-plan').addEventListener('click', () => openPlan());
$('#btn-copy-plan').addEventListener('click', async () => {
  if (!lastPlan || lastPlan.empty) return;
  const text = planText(lastPlan, meta);
  try { await navigator.clipboard.writeText(text); toast('Plan copied'); }
  catch (_) { toast('Copy isn’t available here'); }
});

// ====================================================================== export
let exportBlob = null;
let exportFormat = 'sheet';
/** The most common distinct colours in the painted nails (for mood board cards when no gels were picked). */
function nailColours() {
  const counts = new Map();
  for (const h of ['R', 'L']) for (const n of editor.hands[h]) for (const l of n.layers) for (const op of l.ops) if (op.colour) counts.set(op.colour, (counts.get(op.colour) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex).filter((hex) => /^#[0-9a-f]{6}$/i.test(hex)).slice(0, 4);
}
async function exportImage(format = exportFormat) {
  exportFormat = format;
  if ($('#sheet-export').hidden) closeSheets();
  $$('#seg-export [data-format]').forEach((b) => b.classList.toggle('on', b.dataset.format === format));
  $('#export-video').hidden = true;
  $('#export-img').hidden = false;
  if (format === 'video') return exportVideo();
  toast('Preparing image…');
  const colours = meta.colours.map((hex) => {
    const g = gels.find((x) => x.hex === hex);
    return { hex, name: g ? g.name : '' };
  });
  let c;
  if (format === 'sheet') c = renderExport(editor, meta, colours);
  else if (format === 'boardpost' || format === 'boardstory') {
    if (!boardOn) { showBoard(true); await new Promise((r) => setTimeout(r, 400)); }
    c = await mood.renderPost(format === 'boardstory' ? 'story' : 'post');
  } else if (format === 'mood') {
    const recs = (await Promise.all(meta.board.map((id) => getPhoto(id)))).filter(Boolean);
    const imgs = (await Promise.all(recs.slice(-6).map((r) => createImageBitmap(r.blob).catch(() => null)))).filter(Boolean);
    // colour cards: the set's colours, most used first; fall back to colours sampled from the nails
    const painted = nailColours().map((hex) => { const g = gels.find((x) => x.hex.toLowerCase() === hex.toLowerCase()); return { hex, name: g ? g.name : '' }; });
    const cards = painted.length ? painted : colours;
    c = renderMood(editor, meta, imgs, cards);
  } else c = renderSocial(editor, meta, format);
  exportBlob = await canvasToBlob(c, 'image/png');
  const url = URL.createObjectURL(exportBlob);
  const img = $('#export-img');
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  img.src = url;
  const a = $('#btn-download');
  a.href = url;
  a.download = fileName();
  const canShare = navigator.canShare && navigator.canShare({ files: [new File([exportBlob], fileName(), { type: 'image/png' })] });
  $('#btn-share').hidden = !canShare;
  hideToast();
  openSheet('sheet-export');
}
$('#seg-export').addEventListener('click', (e) => {
  const b = e.target.closest('[data-format]');
  if (b) exportImage(b.dataset.format);
});

// time-lapse: a small frame is kept each time the set saves, then played back as a video
async function recordFrame() {
  try {
    const key = 'frames:' + meta.id;
    const frames = (await db.get('kv', key)) || [];
    frames.push(await canvasToBlob(renderThumb(editor), 'image/jpeg', 0.8));
    while (frames.length > 150) frames.splice(1, 1); // keep the first frame, thin the middle
    await db.put('kv', frames, key);
  } catch (_) {}
}
async function exportVideo() {
  const frames = (await db.get('kv', 'frames:' + meta.id)) || [];
  if (frames.length < 2 || typeof MediaRecorder === 'undefined') {
    toast(frames.length < 2 ? 'Keep designing: the time-lapse builds up as you work.' : 'Video isn’t supported in this browser');
    exportFormat = 'sheet';
    return exportImage('sheet');
  }
  toast('Making your time-lapse…');
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 720;
  const g = c.getContext('2d');
  const type = ['video/mp4', 'video/webm'].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(c.captureStream(30), type ? { mimeType: type } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  rec.start();
  const bmps = [];
  for (const f of frames) { try { bmps.push(await createImageBitmap(f)); } catch (_) {} }
  const draw = (bmp) => {
    g.fillStyle = '#f7f4f2';
    g.fillRect(0, 0, 720, 720);
    const s = Math.min(680 / bmp.width, 680 / bmp.height);
    g.drawImage(bmp, (720 - bmp.width * s) / 2, (720 - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
  };
  for (let i = 0; i < bmps.length; i++) {
    draw(bmps[i]);
    await new Promise((r) => setTimeout(r, i === bmps.length - 1 ? 1500 : 160));
  }
  rec.stop();
  await done;
  exportBlob = new Blob(chunks, { type: type || 'video/webm' });
  const url = URL.createObjectURL(exportBlob);
  const v = $('#export-video');
  v.src = url;
  v.hidden = false;
  $('#export-img').hidden = true;
  v.play().catch(() => {});
  const a = $('#btn-download');
  a.href = url;
  a.download = fileName().replace(/\.png$/, type.includes('mp4') ? '.mp4' : '.webm');
  hideToast();
}

function fileName() {
  const base = [meta.name || 'nail-set', meta.client].filter(Boolean).join('-');
  return base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
}
$('#btn-download').addEventListener('click', async (e) => {
  if (!cloud.downloads || !exportBlob) return; // a normal browser download
  e.preventDefault();
  if (await cloud.save(exportFormat === 'video' ? $('#btn-download').download : fileName(), exportBlob)) toast('Saved');
});
$('#btn-share').addEventListener('click', async () => {
  if (!exportBlob) return;
  try {
    const vid = exportFormat === 'video';
    await navigator.share({ files: [new File([exportBlob], vid ? $('#btn-download').download : fileName(), { type: exportBlob.type || 'image/png' })], title: meta.name || 'Nail set' });
  } catch (err) {
    if (!err || err.name !== 'AbortError') toast('Sharing isn’t available here. Press and hold the image to save it.');
  }
});

// ====================================================================== saving
let saveTimer = 0;
let saveChain = Promise.resolve();
let dirty = false;
const status = $('#save-status');

function markDirty() {
  dirty = true;
  status.textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flush(), 900);
}

function flush() {
  clearTimeout(saveTimer);
  if (!dirty) return saveChain;
  dirty = false;
  const snapshotMeta = { ...meta, board: [...meta.board], colours: [...meta.colours], sizes: { R: [...meta.sizes.R], L: [...meta.sizes.L] } };
  saveChain = saveChain.then(async () => {
    try {
      const design = await editor.serialise();
      const thumb = await canvasToBlob(renderThumb(editor), 'image/jpeg', 0.85);
      await db.put('sets', { ...snapshotMeta, design, thumb, updated: Date.now() });
      await db.put('kv', snapshotMeta.id, 'currentSet');
      status.textContent = 'Saved';
      cloud.schedulePush(snapshotMeta.id);
      recordFrame();
    } catch (err) {
      console.error(err);
      status.textContent = 'Not saved — storage full?';
    }
  });
  return saveChain;
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
window.addEventListener('pagehide', () => flush());

let prefsTimer = 0;
function savePrefs() {
  clearTimeout(prefsTimer);
  prefsTimer = setTimeout(() => {
    db.put('kv', {
      colour: editor.colour, size: editor.size, tool: editor.tool === 'dropper' ? 'brush' : editor.tool,
      shapeKind: editor.shapeKind, effect: editor.effect, effectStyle: editor.effectStyle, strength: editor.strength, frenchStyle: editor.frenchStyle, frenchDouble: editor.frenchDouble, bloomThick: editor.bloomThick, bloomDrop: editor.bloomDrop, bloomPigment: editor.bloomPigment,
    }, 'prefs');
  }, 400);
}

async function openSet(rec) {
  await flush();
  meta = { id: rec.id, name: rec.name || '', client: rec.client || '', date: rec.date || '', time: rec.time || '', notes: rec.notes || '', brief: rec.brief || '', mood: rec.mood || null, credits: rec.credits || {}, board: rec.board || [], colours: rec.colours || [], sizes: rec.sizes || emptySizes(), system: rec.system || 'gel', created: rec.created || Date.now() };
  await editor.load(rec.design);
  dirty = false;
  status.textContent = '';
  syncMeta();
  syncUI();
  await db.put('kv', meta.id, 'currentSet');
}

async function newSet() {
  await flush();
  meta = newMeta();
  const keepShape = { shape: editor.shape, length: editor.length };
  await editor.load(keepShape);
  editor.setMode('hand');
  dirty = false;
  status.textContent = '';
  syncMeta();
  syncUI();
  closeSheets();
  openWizard();
}

async function duplicateSet(id) {
  await flush();
  const rec = await db.get('sets', id);
  if (!rec) { toast('Make a change first, then duplicate'); return; }
  const copy = { ...rec, id: uid(), name: (rec.name || 'Untitled set') + ' (copy)', created: Date.now(), updated: Date.now(), board: [...(rec.board || [])] };
  await db.put('sets', copy);
  cloud.schedulePush(copy.id);
  await openSet(copy);
  toast('Duplicated. Now editing the copy.');
}

async function deleteSet(id, sync = true) {
  const all = await db.all('sets');
  const rec = all.find((r) => r.id === id);
  if (!rec) return;
  await db.del('sets', id);
  // remove inspo photos no other set uses
  const stillUsed = new Set(all.filter((r) => r.id !== id).flatMap((r) => r.board || []));
  const gone = (rec.board || []).filter((pid) => !stillUsed.has(pid));
  for (const pid of gone) await db.del('photos', pid);
  if (sync) cloud.deleteSet(id, gone);
  if (id === meta.id) {
    dirty = false;
    meta = newMeta();
    await editor.load({ shape: editor.shape, length: editor.length });
    syncMeta();
  }
}

// ====================================================================== account sync
const cloud = new Cloud({
  status: (text) => { status.textContent = text; },
  remoteSet: async (rec) => {
    // another device changed a set: show it if it's open and has no unsaved local edits
    if (rec.id === meta.id && !dirty) {
      meta = { id: rec.id, name: rec.name || '', client: rec.client || '', date: rec.date || '', time: rec.time || '', notes: rec.notes || '', brief: rec.brief || '', mood: rec.mood || null, credits: rec.credits || {}, board: rec.board || [], colours: rec.colours || [], sizes: rec.sizes || emptySizes(), system: rec.system || 'gel', created: rec.created || Date.now() };
      await editor.load(rec.design);
      syncMeta();
      syncUI();
    }
    if (!$('#gallery').hidden) renderGallery();
  },
  remoteDelete: async (id) => {
    await deleteSet(id, false);
    if (!$('#gallery').hidden) renderGallery();
  },
  gels: (list) => {
    gels = list;
    renderGels();
  },
});

// ====================================================================== gallery
const thumbURLs = [];
async function renderGallery() {
  await flush();
  thumbURLs.splice(0).forEach((u) => URL.revokeObjectURL(u));
  const q = $('#g-search').value.trim().toLowerCase();
  const all = (await db.all('sets')).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  $('#g-count').textContent = `${all.length} saved set${all.length === 1 ? '' : 's'}`;
  const list = q ? all.filter((r) => [r.name, r.client, r.notes].join(' ').toLowerCase().includes(q)) : all;
  const grid = $('#g-grid');
  grid.innerHTML = '';
  $('#g-empty').hidden = list.length > 0;
  $('#g-empty').textContent = all.length ? 'No sets match your search.' : 'No saved sets yet. Designs are saved here automatically as you work.';
  for (const rec of list) {
    const card = document.createElement('div');
    card.className = 'card' + (rec.id === meta.id ? ' current' : '');
    const url = rec.thumb ? URL.createObjectURL(rec.thumb) : '';
    if (url) thumbURLs.push(url);
    card.innerHTML = `
      <button class="thumb"><img alt=""></button>
      <div class="meta"><b></b><span class="c"></span></div>
      <div class="card-actions">
        <button class="icon-btn open" aria-label="Edit"><svg><use href="#i-edit"/></svg></button>
        <button class="icon-btn dup" aria-label="Duplicate"><svg><use href="#i-dup"/></svg></button>
        <button class="icon-btn del" aria-label="Delete"><svg><use href="#i-trash"/></svg></button>
      </div>`;
    if (url) card.querySelector('img').src = url;
    card.querySelector('b').textContent = rec.name || 'Untitled set';
    card.querySelector('.c').textContent = [rec.client, rec.date ? formatDate(rec.date) : ''].filter(Boolean).join(' · ') || ' ';
    const open = async () => { await openSet(rec); closeGallery(); };
    card.querySelector('.thumb').addEventListener('click', open);
    card.querySelector('.open').addEventListener('click', open);
    card.querySelector('.dup').addEventListener('click', async () => { await duplicateSet(rec.id); closeGallery(); });
    card.querySelector('.del').addEventListener('click', async () => {
      if (!(await askConfirm(`Delete "${rec.name || 'Untitled set'}"? This can't be undone.`, 'Delete'))) return;
      await deleteSet(rec.id);
      renderGallery();
    });
    grid.append(card);
  }
}
function openGallery() {
  $('#gallery').hidden = false;
  renderGallery();
}
function closeGallery() {
  $('#gallery').hidden = true;
}
$('#btn-gallery').addEventListener('click', openGallery);
$('#g-close').addEventListener('click', closeGallery);
$('#g-new').addEventListener('click', async () => { closeGallery(); await newSet(); });
$('#g-search').addEventListener('input', () => renderGallery());

// ====================================================================== confirmation
function askConfirm(message, okLabel = 'Delete') {
  return new Promise((resolve) => {
    const box = $('#confirm');
    $('#confirm-msg').textContent = message;
    $('#confirm-ok').textContent = okLabel;
    box.hidden = false;
    const done = (v) => {
      box.hidden = true;
      $('#confirm-ok').onclick = $('#confirm-cancel').onclick = box.onclick = null;
      resolve(v);
    };
    $('#confirm-ok').onclick = () => done(true);
    $('#confirm-cancel').onclick = () => done(false);
    box.onclick = (e) => { if (e.target === box) done(false); };
    $('#confirm-cancel').focus();
  });
}

// ====================================================================== toast
let toastTimer = 0;
function toast(msg, actionLabel, action, ms = 3200) {
  const t = $('#toast');
  t.innerHTML = '';
  t.append(Object.assign(document.createElement('span'), { textContent: msg }));
  if (actionLabel) {
    const b = document.createElement('button');
    b.textContent = actionLabel;
    b.addEventListener('click', () => { hideToast(); action(); });
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, actionLabel ? ms + 1500 : ms);
}
function hideToast() { $('#toast').hidden = true; }

// ====================================================================== start
async function start() {
  buildShapeSheet();
  buildStarter();
  requestPersistence();
  try {
    const [prefs, savedGels, currentId, savedFavs] = await Promise.all([db.get('kv', 'prefs'), db.get('kv', 'gels'), db.get('kv', 'currentSet'), db.get('kv', 'favs')]);
    if (savedFavs) { favs = { looks: savedFavs.looks || [], french: savedFavs.french || [] }; buildFrenchRows(); }
    if (prefs) {
      Object.assign(editor, {
        colour: prefs.colour || editor.colour, size: prefs.size || editor.size, shapeKind: prefs.shapeKind || editor.shapeKind,
        effect: EFFECTS.some((x) => x.id === prefs.effect) ? prefs.effect : editor.effect, effectStyle: prefs.effectStyle || editor.effectStyle, strength: prefs.strength || editor.strength,
      });
      editor.tool = prefs.tool || 'brush';
      for (const k of ['bloomThick', 'bloomDrop', 'bloomPigment']) if (typeof prefs[k] === 'number') editor[k] = prefs[k];
      if (prefs.frenchStyle !== 'natural' && FRENCH_STYLES.some((x) => x.id === prefs.frenchStyle)) editor.frenchStyle = prefs.frenchStyle;
      if (prefs.frenchStyle === 'double') { editor.frenchStyle = 'deepround'; editor.frenchDouble = true; }
      if (typeof prefs.frenchDouble === 'boolean') editor.frenchDouble = prefs.frenchDouble;
    }
    gels = savedGels || [];
    const rec = currentId ? await db.get('sets', currentId) : null;
    if (rec) await openSet(rec);
  } catch (err) {
    console.error(err);
    toast("Saving isn't available in this browser mode");
  }
  hsv = rgbToHsv(hexToRgb(editor.colour));
  renderGels();
  syncMeta();
  syncUI();
  syncHistory();
  if (!(await db.get('kv', 'toured').catch(() => true))) startTour();
  cloud.init().then((on) => {
    if (on && cloud.downloads) $('#btn-share').hidden = true;
    if (on && boardOn) { lostWarned = false; mood.render(); } // photos lost on this phone come back from the account copy
  });
}
start();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
