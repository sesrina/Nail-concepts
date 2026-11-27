import { Editor } from './editor.js';
import { SHAPES, LENGTHS, FINGERS, SKIN_TONES, skinHex, nailPath, NW, NH, HALF } from './nails.js';
import { db, uid, requestPersistence, canvasToBlob } from './store.js';
import { renderExport, renderThumb } from './exporter.js';
import { importPhoto, photoURL, PhotoViewer } from './photos.js';
import { analyse } from './balance.js';
import { Cloud } from './cloud.js';
import { buildPlan, planText } from './plan.js';
import { drawNail } from './render.js';
import { EFFECTS, CAT_STYLES } from './effects.js';
import { STAMPS, PATTERNS, GEL3D, isStamp, isPattern, is3D } from './art.js';
import { drawItem } from './render.js';
import { hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, isHex, normaliseHex, STARTER_SWATCHES } from './colour.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const editor = new Editor($('#canvas'));
window.nailEditor = editor; // handy for debugging

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const newMeta = () => ({ id: uid(), name: '', client: '', date: today(), notes: '', board: [], colours: [], sizes: emptySizes(), created: Date.now() });
function emptySizes() { return { R: ['', '', '', '', ''], L: ['', '', '', '', ''] }; }

let meta = newMeta();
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
  if (t === 'shape') {
    const k = editor.shapeKind;
    const editing = !!editor.selected && !editor.selected.fresh; // tap a placed design to edit it
    // while a design is selected the panel shows its controls instead of the palette
    $('#row-shapes').hidden = editing;
    $('#photo-edit').hidden = !editing;
    $('#row-size').hidden = editing || k === 'french' || k === 'halfmoon' || isPattern(k);
    $('#shape-hint').hidden = editing;
    $('#shape-hint').textContent = is3D(k)
      ? 'Clear raised gel: tap to place, or drag to size and angle it. Placed pieces stay editable. Use current colour tints it like jelly 3D.'
      : isStamp(k)
      ? 'Tap a nail to place it, or drag to set its size and angle. Tap a placed design any time to move, resize, rotate or recolour it.'
      : isPattern(k)
        ? 'Tap a nail to add the pattern, then drag it, scale or rotate it with the corner handle, or change its colour.'
        : {
          dot: 'Tap to place a dot; drag to position it before releasing.',
          line: 'Drag to draw a straight line.',
          french: 'Tap or drag on the nail to set the smile line.',
          halfmoon: 'Tap or drag on the nail to set the moon height.',
        }[k] || '';
  }
  $$('#row-shapes [data-shape]').forEach((b) => b.classList.toggle('on', b.dataset.shape === editor.shapeKind));
  $$('#row-effects [data-effect]').forEach((b) => b.classList.toggle('on', b.dataset.effect === editor.effect));
  $$('#row-cat-styles [data-style]').forEach((b) => b.classList.toggle('on', b.dataset.style === editor.effectStyle));
  if (t === 'effect') $('#row-cat-styles').hidden = editor.effect !== 'cateye';
  $$('#seg-finish [data-finish]').forEach((b) => b.classList.toggle('on', b.dataset.finish === editor.currentNail.finish));
  $$('#seg-mode [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === editor.mode));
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
  if (editor.tool === 'photo' || editor.tool === 'shape') syncUI();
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

for (const [row, list] of [['#row-stamps', STAMPS], ['#row-gel3d', GEL3D], ['#row-patterns', PATTERNS]]) {
  for (const s of list) {
    const b = document.createElement('button');
    b.dataset.shape = s.id;
    b.textContent = s.label;
    $(row).append(b);
  }
}
$('#item-recolour').addEventListener('click', () => editor.recolourItem(editor.colour));
$('#item-dup').addEventListener('click', () => editor.duplicateItem());
$('#item-clear').addEventListener('click', () => editor.recolourItem(null));
$('#row-shapes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shape]');
  if (!b) return;
  editor.shapeKind = b.dataset.shape;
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
$('#row-effects').addEventListener('click', (e) => {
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

$('#seg-mode').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) editor.setMode(b.dataset.mode);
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
  editor.setTool(prevTool === 'dropper' ? 'brush' : prevTool);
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
  $('#item-clear').hidden = !(it.type === 'art' && is3D(it.art) && it.colour);
  $('#item-recolour-swatch').style.setProperty('--c', editor.colour);
}
$('#item-scale').addEventListener('input', (e) => {
  const it = editor.selected && editor.selected.item;
  if (it) editor.setItemProp('scale', baseScale(it) * 2 ** +e.target.value);
});
$('#item-rot').addEventListener('input', (e) => editor.setItemProp('rot', (+e.target.value * Math.PI) / 180));
$('#item-opacity').addEventListener('input', (e) => editor.setItemProp('opacity', +e.target.value));
for (const id of ['#item-scale', '#item-rot', '#item-opacity']) $(id).addEventListener('change', () => editor.commitItemProp());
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
  if (id === 'sheet-colour') syncPicker();
  if (id === 'sheet-shape') syncShapeSheet();
  if (id === 'sheet-details') syncDetails();
  if (id === 'sheet-board') renderBoard();
  if (id === 'sheet-layers') renderLayers();
}
function closeSheets() {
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
    case 'copy': openSheet('sheet-copy'); break;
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
$('#sheet-copy').addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  closeSheets();
  editor.copyToAll(b.dataset.copy === 'both');
  toast(b.dataset.copy === 'both' ? 'Applied to all 10 nails' : 'Applied to all nails on this hand', 'Undo', () => editor.undo());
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
    editor.setLength(b.dataset.length);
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
  $('#btn-shape-reset').hidden = !(shapeScope === 'nail' && nail.shape);
  $$('#seg-length [data-length]').forEach((b) => b.classList.toggle('on', b.dataset.length === editor.length));
  $$('#skin-row [data-skin]').forEach((b) => b.classList.toggle('on', b.dataset.skin === editor.skin));
}

// details sheet
function syncDetails() {
  $('#f-name').value = meta.name;
  $('#f-client').value = meta.client;
  $('#f-date').value = meta.date || '';
  $('#f-notes').value = meta.notes;
  $$('#f-sizes input').forEach((inp) => (inp.value = meta.sizes[inp.dataset.h][+inp.dataset.f] || ''));
}
$('#f-sizes').addEventListener('input', (e) => {
  const inp = e.target.closest('input');
  if (!inp) return;
  inp.value = inp.value.replace(/[^0-9]/g, '');
  meta.sizes[inp.dataset.h][+inp.dataset.f] = inp.value;
  syncMeta();
  markDirty();
});
for (const [id, key] of [['#f-name', 'name'], ['#f-client', 'client'], ['#f-date', 'date'], ['#f-notes', 'notes']]) {
  $(id).addEventListener('input', (e) => {
    meta[key] = e.target.value;
    syncMeta();
    markDirty();
  });
}

// ====================================================================== colour picker
let hsv = { h: 340, s: 0.4, v: 0.95 };
const svEl = $('#sv'), svCanvas = $('#sv canvas'), hueEl = $('#hue');

function setColour(hex, fromPicker = false) {
  editor.colour = normaliseHex(hex);
  if (!fromPicker) hsv = rgbToHsv(hexToRgb(editor.colour));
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
  k.style.setProperty('--c', editor.colour);
  const hk = $('#hue-knob');
  hk.style.left = (hsv.h / 360) * 100 + '%';
  hk.style.setProperty('--c', rgbToHex(hsvToRgb({ h: hsv.h, s: 1, v: 1 })));
  $('#picker-preview').style.setProperty('--c', editor.colour);
  $('#gel-form-swatch').style.setProperty('--c', editor.colour);
  if (document.activeElement !== $('#hex')) $('#hex').value = editor.colour.toUpperCase();
  $$('#starter button').forEach((b) => b.classList.toggle('on', b.dataset.hex === editor.colour));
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
  const grid = $('#board-grid');
  grid.innerHTML = '';
  let recs = await Promise.all(meta.board.map((id) => db.get('photos', id)));
  if (recs.some((r) => !r) && cloud.ready) {
    await Promise.all(meta.board.map((id, i) => (recs[i] ? null : cloud.ensurePhoto(id).catch(() => {}))));
    recs = await Promise.all(meta.board.map((id) => db.get('photos', id)));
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

async function openViewer(rec) {
  viewerRec = rec;
  $('#v-picked').hidden = true;
  await viewer.open(rec, {
    onPick: (hex) => {
      setColour(hex);
      $('#v-picked').hidden = false;
      $('#v-picked-swatch').style.setProperty('--c', hex);
      $('#v-picked-hex').textContent = hex.toUpperCase();
    },
  });
}
$('#v-close').addEventListener('click', () => viewer.close());
$$('#viewer [data-vmode]').forEach((b) => b.addEventListener('click', () => viewer.setMode(b.dataset.vmode)));
$('#v-save-gel').addEventListener('click', () => {
  viewer.close();
  openSheet('sheet-colour');
  showGelForm();
});
$('#v-place').addEventListener('click', async () => {
  const { blob, img } = await viewer.cropBlob();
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
const ART_LABEL = Object.fromEntries([...STAMPS, ...PATTERNS, ...GEL3D].map((s) => [s.id, s.label]));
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
  // designs, top first
  const ul = $('#layer-items');
  ul.innerHTML = '';
  $('#layer-items-empty').hidden = nail.items.length > 0;
  [...nail.items].reverse().forEach((it) => {
    const li = document.createElement('li');
    li.className = (editor.selected && editor.selected.item === it ? 'on' : '') + (it.hidden ? ' off' : '');
    li.append(layerThumb((g) => drawItem(g, { ...it, hidden: false, opacity: 1 }), nail));
    const main = document.createElement('button');
    main.className = 'lmain';
    const nm = it.type === 'art' ? (ART_LABEL[it.art] || 'Design') + (is3D(it.art) ? '' : '') : 'Photo';
    main.innerHTML = '<span class="lname"></span><span class="lsub"></span>';
    main.querySelector('.lname').textContent = nm;
    main.querySelector('.lsub').textContent = it.type === 'art' ? (it.colour ? it.colour.toUpperCase() : 'clear') + (it.clip ? '' : ' · unclipped') : `${Math.round(it.opacity * 100)}% opacity`;
    main.addEventListener('click', () => { closeSheets(); editor.selectItem(it); });
    li.append(main,
      iconBtn(it.hidden ? 'i-eye-off' : 'i-eye', it.hidden ? 'Show' : 'Hide', () => editor.updateItem(it, { hidden: !it.hidden })),
      iconBtn('i-up', 'Move up', () => editor.moveItem(it, 1)),
      iconBtn('i-down', 'Move down', () => editor.moveItem(it, -1)),
      iconBtn('i-trash', 'Remove', () => editor.removeItem(it)));
    ul.append(li);
  });
  // paint layers, top first
  const pl = $('#layer-paint');
  pl.innerHTML = '';
  for (let i = nail.layers.length - 1; i >= 0; i--) {
    const l = nail.layers[i];
    const li = document.createElement('li');
    li.className = (i === nail.active ? 'on' : '') + (l.visible ? '' : ' off');
    li.append(layerThumb((g) => g.drawImage(l.canvas, 0, 0, 240, 560), nail));
    const main = document.createElement('div');
    main.className = 'lmain';
    main.innerHTML = '<span class="lname"></span><input type="range" min="0.05" max="1" step="0.05" aria-label="Layer opacity">';
    main.querySelector('.lname').textContent = l.name;
    if (i === nail.active) main.title = 'Painting into this layer';
    const range = main.querySelector('input');
    range.value = l.opacity;
    let pushed = false;
    range.addEventListener('input', () => { editor.updateLayer(i, { opacity: +range.value }, !pushed); pushed = true; });
    range.addEventListener('change', () => { pushed = false; });
    main.addEventListener('click', (e) => { if (e.target !== range) { editor.setActiveLayer(i); renderLayers(); } });
    li.append(main,
      iconBtn(l.visible ? 'i-eye' : 'i-eye-off', l.visible ? 'Hide' : 'Show', () => editor.updateLayer(i, { visible: !l.visible })),
      iconBtn('i-up', 'Move up', () => editor.moveLayer(i, 1)),
      iconBtn('i-down', 'Move down', () => editor.moveLayer(i, -1)));
    if (i > 0) li.append(iconBtn('i-flatten', 'Merge down', () => editor.mergeLayerDown(i)));
    li.append(iconBtn('i-trash', 'Delete layer', async () => {
      if (await askConfirm(`Delete "${l.name}"? You can undo this.`, 'Delete')) editor.deleteLayer(i);
    }));
    pl.append(li);
  }
}
editor.addEventListener('layers', () => { renderLayers(); syncLayerChip(); });
function syncLayerChip() {
  const n = editor.currentNail;
  $('#layer-label').textContent = n.layers.length > 1 || n.items.length ? `${n.layer.name}${n.items.length ? ` +${n.items.length}` : ''}` : 'Layers';
}
$('#btn-layers').addEventListener('click', () => openSheet('sheet-layers'));
$('#btn-add-layer').addEventListener('click', () => editor.addLayer());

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
    $('#plan-summary').textContent = 'Design some nails first, then come back for a step-by-step plan.';
    return;
  }
  $('#plan-summary').innerHTML = '';
  const sum = document.createElement('span');
  sum.innerHTML = `<b></b> steps · about <b></b> · <b></b> nails`;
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
async function exportImage() {
  closeSheets();
  toast('Preparing design sheet…');
  const colours = meta.colours.map((hex) => {
    const g = gels.find((x) => x.hex === hex);
    return { hex, name: g ? g.name : '' };
  });
  const c = renderExport(editor, meta, colours);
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
function fileName() {
  const base = [meta.name || 'nail-set', meta.client].filter(Boolean).join('-');
  return base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
}
$('#btn-download').addEventListener('click', async (e) => {
  if (!cloud.downloads || !exportBlob) return; // a normal browser download
  e.preventDefault();
  if (await cloud.save(fileName(), exportBlob)) toast('Image saved');
});
$('#btn-share').addEventListener('click', async () => {
  if (!exportBlob) return;
  try {
    await navigator.share({ files: [new File([exportBlob], fileName(), { type: 'image/png' })], title: meta.name || 'Nail set' });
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
      shapeKind: editor.shapeKind, effect: editor.effect, effectStyle: editor.effectStyle, strength: editor.strength,
    }, 'prefs');
  }, 400);
}

async function openSet(rec) {
  await flush();
  meta = { id: rec.id, name: rec.name || '', client: rec.client || '', date: rec.date || '', notes: rec.notes || '', board: rec.board || [], colours: rec.colours || [], sizes: rec.sizes || emptySizes(), created: rec.created || Date.now() };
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
  openSheet('sheet-details');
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
      meta = { id: rec.id, name: rec.name || '', client: rec.client || '', date: rec.date || '', notes: rec.notes || '', board: rec.board || [], colours: rec.colours || [], sizes: rec.sizes || emptySizes(), created: rec.created || Date.now() };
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
    const [prefs, savedGels, currentId] = await Promise.all([db.get('kv', 'prefs'), db.get('kv', 'gels'), db.get('kv', 'currentSet')]);
    if (prefs) {
      Object.assign(editor, {
        colour: prefs.colour || editor.colour, size: prefs.size || editor.size, shapeKind: prefs.shapeKind || editor.shapeKind,
        effect: EFFECTS.some((x) => x.id === prefs.effect) ? prefs.effect : editor.effect, effectStyle: prefs.effectStyle || editor.effectStyle, strength: prefs.strength || editor.strength,
      });
      editor.tool = prefs.tool || 'brush';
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
  cloud.init().then((on) => {
    if (on && cloud.downloads) $('#btn-share').hidden = true;
  });
}
start();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
