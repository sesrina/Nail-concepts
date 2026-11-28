// Quick looks: one tap paints a complete design (base, glow, 3D chrome, gems) onto a nail,
// or builds a balanced full set. Everything lands in normal layers and items, so it stays editable.
import { NW, NH, RES, CX, HALF, BASE_Y, STRESS_Y, widthOf, nailPath, nailTop, frenchPath, frenchLinePath, FRENCH_DEPTH, frenchDefaultY } from './nails.js';
import { chromeLines, renderGlow, effectTexture, EFFECTS, CAT_STYLES } from './effects.js';
import { makeArt, makeText, drawArtContent } from './art.js';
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
  { id: 'web', label: 'Chrome web', hero: true, cat: 'chrome' },
  { id: 'spine', label: 'Chrome spine', hero: true, cat: 'chrome' },
  { id: 'spiral', label: 'Chrome spiral', hero: true, cat: 'chrome' },
  { id: 'flames', label: 'Chrome flames', hero: true, cat: 'chrome' },
  { id: 'waves', label: 'Chrome waves', hero: true, cat: 'chrome' },
  { id: 'stars', label: 'Starry', hero: true, cat: 'glow' },
  { id: 'aura', label: 'Aura + studs', hero: true, cat: 'glow' },
  { id: 'bubbles', label: 'Bubbles', hero: true, cat: 'chrome' },
  { id: 'edge', label: 'Edge glow', cat: 'glow' },
  { id: 'rim', label: 'Chrome rim', cat: 'chrome' },
  { id: 'french', label: 'Chrome French', cat: 'french' },
  { id: 'glow', label: 'Soft aura', cat: 'glow' },
];

// ---------------------------------------------------------------- the wider repertoire (mix & match press-on boards)
// Each look is a short recipe of steps. Colours are palette keys (base, light, dark, aura, metal,
// outline) or fixed names below, so fruit stays fruit-coloured while the rest follows the palette.
export const CATS = [
  { id: 'all', label: 'All' }, { id: 'french', label: 'French' }, { id: 'fruit', label: 'Fruit' }, { id: 'flowers', label: 'Flowers' },
  { id: 'animal', label: 'Animal print' }, { id: 'pattern', label: 'Patterns' }, { id: 'cute', label: 'Cute' }, { id: 'y2k', label: 'Y2K' },
  { id: 'chrome', label: 'Chrome & 3D' }, { id: 'glow', label: 'Glow' },
];
const SW = 0.3; // default spread for scattered motifs
const MOTIF = 1.6; // recipe sizes are in nail units across; stamps read best at this scale
export const RECIPES = {
  // French
  f_classic: { label: 'Classic French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'classic']] },
  f_colour: { label: 'Colour French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'deepround']] },
  f_v: { label: 'V French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'v']] },
  f_deep: { label: 'Y2K French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'dark', 'y2k']] },
  f_deepround: { label: 'Deep round French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'deepround']] },
  f_almond: { label: 'Deep almond French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'deepalmond']] },
  f_thinalmond: { label: 'Deep thin almond', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'thinalmond']] },
  f_thin: { label: 'Thin classic French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'thin']] },
  f_modern: { label: 'Modern French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'modern']] },
  f_shallow: { label: 'Shallow French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'shallow']] },
  f_oldschool: { label: 'Old school French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'oldschool']] },
  f_deepv: { label: 'Deep V French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'deepv']] },
  f_figure8: { label: 'Figure 8 French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'figure8']] },
  f_gradient: { label: 'Gradient French', cat: 'french', steps: [['fill', 'nude'], ['fadetip', 'white']] },
  f_micro: { label: 'Micro French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'micro']] },
  f_double: { label: 'Double French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'deepround'], ['smile', 'nude', 0.5, 5]] },
  f_side: { label: 'Side French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'side']] },
  f_glitter: { label: 'Glitter French', cat: 'french', steps: [['fill', 'nude'], ['tipfx', 'glitter', 'metal', 'deepround']] },
  f_goldline: { label: 'Gold line French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'deepround'], ['chrome', 'smile', 4, 'gold']] },
  f_leopard: { label: 'Leopard French', cat: 'french', steps: [['fill', 'nude'], ['tip', '#e2b27a', 'deepround'], ['tippat', 'leopard', '#9a5a2a', 'deepround']] },
  f_zebra: { label: 'Zebra French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'deepround'], ['tippat', 'zebra', 'black', 'deepround']] },
  f_polka: { label: 'Polka French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'deepround'], ['tippat', 'polka', 'white', 'deepround']] },
  f_heart: { label: 'Heart French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'v'], ['stamp', 'heart', 'base', 0, 0.62, 9]] },
  f_pearl: { label: 'Pearl French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'base', 'deepround'], ['row', 'pearl', 'white', 'smile', 5, 5]] },
  // Fruit
  cherry: { label: 'Cherries', cat: 'fruit', hero: true, steps: [['fill', 'nude'], ['stamp', 'cherries', 'red', 0, 0.5, 30, -0.15]] },
  cherry_fr: { label: 'Cherry French', cat: 'fruit', steps: [['fill', 'nude'], ['tip', 'red', 'micro'], ['stamp', 'cherries', 'red', 0.1, 0.55, 26, -0.2]] },
  strawberry: { label: 'Strawberry', cat: 'fruit', hero: true, steps: [['fill', 'nude'], ['stamp', 'strawberry', 'red', 0, 0.5, 26, 0.15]] },
  lemon: { label: 'Lemon slice', cat: 'fruit', steps: [['fill', 'nude'], ['stamp', 'lemon', '#f2d34a', 0.1, 0.45, 28], ['stamp', 'leaf', 'leafgreen', -0.35, 0.72, 10, 2.4]] },
  orange: { label: 'Orange slice', cat: 'fruit', steps: [['fill', 'nude'], ['stamp', 'orange', '#f08a24', 0, 0.48, 30]] },
  blueberry: { label: 'Blueberries', cat: 'fruit', steps: [['fill', 'nude'], ['stamp', 'blueberries', '#2e4fae', 0, 0.5, 30]] },
  fruit_fr: { label: 'Fruit French', cat: 'fruit', steps: [['fill', 'nude'], ['tip', '#fff3c4', 'deepround'], ['stamp', 'strawberry', 'red', 0.05, 0.6, 18, 0.2]] },
  fruit_mix: { label: 'Fruit salad', cat: 'fruit', hero: true, steps: [['fill', 'nude'], ['stamp', 'cherries', 'red', -0.25, 0.3, 19, -0.2], ['stamp', 'lemon', '#f2d34a', 0.3, 0.55, 16], ['stamp', 'strawberry', 'red', -0.2, 0.78, 16, 0.3]] },
  // Flowers
  hibiscus: { label: 'Big flower', cat: 'flowers', hero: true, steps: [['fill', 'nude'], ['stamp', 'flower', 'base', 0, 0.5, 30, 0.3], ['stamp', 'flower', 'base', 0.55, 0.2, 10, 1]] },
  daisies: { label: 'Daisies', cat: 'flowers', steps: [['fill', 'nude'], ['scatter', 'daisy', 'white', 4, 12]] },
  daisy_big: { label: 'Big daisy', cat: 'flowers', hero: true, steps: [['fill', 'base'], ['stamp', 'daisy', 'white', 0, 0.5, 32]] },
  tulip: { label: 'Tulip', cat: 'flowers', steps: [['fill', 'nude'], ['stamp', 'tulip', 'base', 0, 0.55, 28, 0.1]] },
  rose: { label: 'Rose', cat: 'flowers', hero: true, steps: [['fill', 'nude'], ['stamp', 'rose', 'red', 0, 0.48, 24]] },
  blossom: { label: 'Blossom branch', cat: 'flowers', steps: [['fill', 'light'], ['line', '#4a3326', [[-1.1, 0.85], [-0.4, 0.62], [0.1, 0.48], [0.6, 0.25]], 2.5], ['stamp', 'flower', 'base', -0.35, 0.6, 9], ['stamp', 'flower', 'base', 0.15, 0.44, 8, 1], ['stamp', 'flower', 'base', 0.5, 0.27, 7, 2]] },
  vine: { label: 'Leafy vine', cat: 'flowers', steps: [['fill', 'nude'], ['line', 'leafgreen', [[0.1, 0.92], [-0.15, 0.7], [0.15, 0.45], [-0.05, 0.18]], 2], ['stamp', 'leaf', 'leafgreen', -0.3, 0.76, 9, 4], ['stamp', 'leaf', 'leafgreen', 0.3, 0.58, 9, 0.9], ['stamp', 'leaf', 'leafgreen', -0.3, 0.36, 8, 4.2], ['stamp', 'leaf', 'leafgreen', 0.2, 0.2, 7, 0.6]] },
  flower3d: { label: '3D flower', cat: 'flowers', hero: true, steps: [['fill', 'light'], ['stamp', 'g3flower', 'base', 0, 0.5, 22]] },
  delft: { label: 'Blue & white', cat: 'flowers', steps: [['fill', 'white'], ['stamp', 'flower', '#1f3f9a', 0, 0.42, 16], ['stamp', 'leaf', '#1f3f9a', -0.4, 0.66, 9, 3.8], ['stamp', 'leaf', '#1f3f9a', 0.4, 0.68, 9, 0.9], ['stamp', 'swirl', '#1f3f9a', 0, 0.82, 9]] },
  flower_fr: { label: 'Flower French', cat: 'flowers', steps: [['fill', 'nude'], ['tip', 'base', 'deepround'], ['stamp', 'daisy', 'white', -0.3, 0.2, 8], ['stamp', 'daisy', 'white', 0.35, 0.28, 7]] },
  // Animal print
  leopard: { label: 'Leopard', cat: 'animal', steps: [['fill', '#e6b77a'], ['pattern', 'leopard', '#b07035']] },
  zebra: { label: 'Zebra', cat: 'animal', steps: [['fill', 'white'], ['pattern', 'zebra', 'black']] },
  zebra_col: { label: 'Colour zebra', cat: 'animal', steps: [['fill', 'base'], ['pattern', 'zebra', 'dark']] },
  cow: { label: 'Cow', cat: 'animal', steps: [['fill', 'white'], ['pattern', 'cow', 'black']] },
  tiger: { label: 'Tiger', cat: 'animal', steps: [['fill', '#f2a53a'], ['pattern', 'tiger', 'black']] },
  tortoise: { label: 'Tortoiseshell', cat: 'animal', steps: [['pattern', 'tortoise', '#b06a2a']] },
  leopard_col: { label: 'Colour leopard', cat: 'animal', steps: [['fill', 'light'], ['pattern', 'leopard', 'base']] },
  cheetah: { label: 'Cheetah', cat: 'animal', steps: [['fill', '#e9c08a'], ['pattern', 'cheetah', '#2a1a10']] },
  dalmatian: { label: 'Dalmatian', cat: 'animal', steps: [['fill', 'white'], ['pattern', 'dalmatian', 'black']] },
  snake: { label: 'Snakeskin', cat: 'animal', steps: [['pattern', 'snake', '#7a7a3a']] },
  croc: { label: 'Croc', cat: 'animal', hero: true, steps: [['pattern', 'croc', '#1f6b3a']] },
  croc_col: { label: 'Colour croc', cat: 'animal', steps: [['pattern', 'croc', 'base']] },
  giraffe: { label: 'Giraffe', cat: 'animal', steps: [['fill', '#f3e2c0'], ['pattern', 'giraffe', '#b0632a']] },
  snowleo: { label: 'Snow leopard', cat: 'animal', steps: [['fill', '#eef0f2'], ['pattern', 'leopard', '#b9c0c8']] },
  zebra_grey: { label: 'Grey zebra', cat: 'animal', steps: [['fill', '#8d9096'], ['pattern', 'zebra', 'white']] },
  giraffe_red: { label: 'Red giraffe', cat: 'animal', steps: [['fill', '#f7c6cc'], ['pattern', 'giraffe', '#d8283a']] },
  beestripe: { label: 'Bee stripes', cat: 'animal', steps: [['fill', '#f5c430'], ['pattern', 'bands', 'black']] },
  beestripe_v: { label: 'Vertical bee stripes', cat: 'animal', steps: [['fill', '#f5c430'], ['pattern', 'vbands', 'black']] },
  ladybird_full: { label: 'Ladybird nail', cat: 'animal', steps: [['fill', 'red'], ['pattern', 'dalmatian', 'black'], ['line', 'black', [[0, 0.02], [0, 0.5], [0, 1]], 2.5]] },
  f_cow: { label: 'Cow French', cat: 'french', steps: [['fill', 'nude'], ['tip', 'white', 'deepround'], ['tippat', 'cow', 'black', 'deepround']] },
  // Patterns
  polka: { label: 'Polka dots', cat: 'pattern', steps: [['fill', 'light'], ['pattern', 'polka', 'dark']] },
  polka_col: { label: 'Colour polka', cat: 'pattern', steps: [['fill', 'base'], ['pattern', 'polka', 'white']] },
  checks: { label: 'Checkerboard', cat: 'pattern', steps: [['fill', 'white'], ['pattern', 'checks', 'base']] },
  gingham: { label: 'Gingham', cat: 'pattern', steps: [['fill', 'white'], ['pattern', 'gingham', 'base']] },
  stripes: { label: 'Candy stripes', cat: 'pattern', steps: [['fill', 'white'], ['pattern', 'stripes', 'base']] },
  swirls: { label: 'Retro swirl', cat: 'pattern', steps: [['fill', 'light'], ['pattern', 'swirls', 'base']] },
  rwaves: { label: 'Retro waves', cat: 'pattern', steps: [['fill', 'light'], ['pattern', 'waves', 'base']] },
  marble: { label: 'Gold marble', cat: 'pattern', hero: true, steps: [['pattern', 'marble', 'base'], ['chrome', 'veins', 3, 'gold']] },
  hearts: { label: 'Little hearts', cat: 'pattern', steps: [['fill', 'light'], ['scatter', 'heart', 'base', 5, 8]] },
  stars: { label: 'Little stars', cat: 'pattern', steps: [['fill', 'dark'], ['scatter', 'star', 'gold', 5, 8]] },
  sparkles: { label: 'Gold sparkles', cat: 'pattern', steps: [['fill', 'light'], ['scatter', 'sparkle4', 'gold', 4, 10]] },
  ombre: { label: 'Ombré', cat: 'pattern', steps: [['fill', 'light'], ['pattern', 'ombre', 'base']] },
  // Cute
  evileye: { label: 'Evil eye', cat: 'cute', hero: true, steps: [['fill', 'nude'], ['stamp', 'evileye', '#1d4fb0', 0, 0.5, 24]] },
  moon: { label: 'Moon & stars', cat: 'cute', steps: [['fill', 'dark'], ['stamp', 'moon', 'gold', 0, 0.45, 26], ['scatter', 'star', 'gold', 3, 5]] },
  bolt: { label: 'Lightning', cat: 'y2k', steps: [['fill', 'nude'], ['stamp', 'bolt', '#f2c230', 0, 0.5, 26, 0.15]] },
  sun: { label: 'Sunshine', cat: 'cute', steps: [['fill', '#bfe0f2'], ['stamp', 'sun', '#f0a83a', 0, 0.42, 26]] },
  lips: { label: 'Kiss', cat: 'y2k', steps: [['fill', 'nude'], ['stamp', 'lips', '#c71f3a', 0, 0.5, 24, -0.2]] },
  sakura: { label: 'Cherry blossom', cat: 'flowers', hero: true, steps: [['fill', 'light'], ['line', '#4a3326', [[-1.1, 0.8], [-0.4, 0.6], [0.2, 0.42], [0.7, 0.2]], 2.5], ['stamp', 'sakura', '#f5b8c8', -0.3, 0.58, 13], ['stamp', 'sakura', '#f5b8c8', 0.25, 0.4, 11, 1], ['stamp', 'sakura', '#f5b8c8', 0.62, 0.22, 8, 2]] },
  sunflower: { label: 'Sunflower', cat: 'flowers', steps: [['fill', 'nude'], ['stamp', 'sunflower', '#f2c230', 0, 0.5, 28]] },
  snowflake: { label: 'Snowflakes', cat: 'cute', steps: [['fill', '#bcd3ea'], ['stamp', 'snowflake', 'white', 0, 0.45, 22], ['scatter', 'snowflake', 'white', 3, 7]] },
  fawn: { label: 'Deer print', cat: 'animal', steps: [['fill', '#b07445'], ['pattern', 'fawn', '#f6ead8']] },
  fawn_fr: { label: 'Deer French', cat: 'french', steps: [['fill', 'nude'], ['tip', '#a8693a', 'deepround'], ['tippat', 'fawn', '#f4e6cf', 'deepround']] },
  smiley: { label: 'Smiley', cat: 'cute', hero: true, steps: [['fill', 'nude'], ['stamp', 'smiley', '#f7d33a', 0, 0.5, 26]] },
  smileys: { label: 'Smileys', cat: 'cute', steps: [['fill', 'base'], ['scatter', 'smiley', '#f7d33a', 3, 11]] },
  starfish: { label: 'Starfish', cat: 'cute', hero: true, steps: [['fill', 'nude'], ['stamp', 'starfish', '#f0a35e', 0, 0.45, 28, 0.2], ['stamp', 'pearl', 'white', 0.4, 0.78, 6]] },
  shell: { label: 'Seashell', cat: 'cute', steps: [['fill', 'light'], ['stamp', 'shell', '#f3c9c0', 0, 0.48, 32], ['stamp', 'pearl', 'white', 0, 0.75, 7]] },
  flame: { label: 'Flames', cat: 'cute', hero: true, steps: [['fill', 'nude'], ['stamp', 'flame', 'red', -0.2, 0.62, 30, -0.1], ['stamp', 'flame', 'red', 0.35, 0.72, 20, 0.15]] },
  cloud: { label: 'Clouds', cat: 'cute', steps: [['fill', '#a9d4f2'], ['scatter', 'cloud', 'white', 2, 18]] },
  ladybug: { label: 'Ladybird', cat: 'cute', steps: [['fill', 'nude'], ['stamp', 'ladybug', 'red', 0.1, 0.48, 27, 0.4]] },
  bee: { label: 'Bee', cat: 'cute', steps: [['fill', '#fbeec4'], ['stamp', 'bee', '#f5c430', 0, 0.45, 28, -0.2], ['stamp', 'heart', 'red', 0.4, 0.75, 8]] },
  eightball: { label: '8-ball', cat: 'cute', steps: [['fill', 'nude'], ['stamp', 'eightball', '#1c1c1c', 0, 0.5, 28]] },
  bow: { label: 'Bow', cat: 'cute', steps: [['fill', 'nude'], ['stamp', 'bow', 'red', 0, 0.4, 26]] },
  butterfly: { label: 'Butterfly', cat: 'cute', steps: [['fill', 'light'], ['stamp', 'butterfly', 'base', 0, 0.48, 26, 0.2]] },
  heart: { label: 'Big heart', cat: 'cute', steps: [['fill', 'nude'], ['stamp', 'heart', 'base', 0, 0.5, 24]] },
  // Y2K
  xoxo: { label: 'xoxo', cat: 'y2k', steps: [['fill', 'white'], ['text', 'xoxo', 'sans', 'black', 0.5, 1, -1.5708]] },
  angel: { label: 'Angel script', cat: 'y2k', steps: [['fill', 'nude'], ['text', 'Angel', 'script', 'base', 0.5, 1.1, -1.5708]] },
  iheart: { label: 'I ♥ U', cat: 'y2k', steps: [['fill', 'white'], ['text', 'I', 'serif', 'black', 0.32, 1], ['stamp', 'heart', 'red', 0, 0.5, 12], ['text', 'U', 'serif', 'black', 0.7, 1]] },
  cross: { label: 'Cross charm', cat: 'y2k', hero: true, steps: [['fill', 'black'], ['stamp', 'charmcross', 'gold', 0, 0.5, 30]] },
  ystar: { label: 'Star outline', cat: 'y2k', steps: [['fill', 'black'], ['stamp', 'staroutline', '#f2a0c4', 0, 0.5, 26], ['stamp', 'star', '#f2a0c4', 0.45, 0.2, 7]] },
  bling: { label: 'Bling French', cat: 'y2k', hero: true, steps: [['fill', 'nude'], ['tip', 'white', 'deepround'], ['row', 'rhinestone', '#f4f4fa', 'smile', 6, 5], ['stamp', 'stud', 'metal', 0, 0.68, 7]] },
  kaomoji: { label: ':3', cat: 'y2k', steps: [['fill', 'white'], ['text', ':3', 'sans', 'black', 0.5, 1.2, -1.5708]] },
  studs: { label: 'Studs', cat: 'y2k', steps: [['fill', 'black'], ['row', 'stud', 'metal', 0.5, 4, 7, true]] },
  // Chrome & 3D additions
  goldswirl: { label: 'Gold swirls', cat: 'chrome', hero: true, steps: [['fill', 'nude'], ['tip', 'white', 'micro'], ['chrome', 'goldswirl', 4.5, 'gold']] },
  goldring: { label: 'Gold ring', cat: 'chrome', steps: [['fill', 'light'], ['chrome', 'ring', 5, 'gold']] },
  pearlline: { label: 'Pearl line', cat: 'chrome', steps: [['fill', 'light'], ['chrome', 'centre', 2.5, 'gold'], ['row', 'pearl', 'white', 0.6, 3, 6, true]] },
  // Glow additions
  cateye: { label: 'Velvet cat eye', cat: 'glow', steps: [['fill', 'dark'], ['fx', 'cateye', 'base', 'velvet']] },
  glazed: { label: 'Glazed', cat: 'glow', steps: [['fill', 'light'], ['fx', 'glazed', 'white']] },
  jelly: { label: 'Jelly', cat: 'glow', steps: [['fill', 'base'], ['fx', 'jelly', 'base']] },
};
for (const [id, r] of Object.entries(RECIPES)) LOOKS.push({ id, label: r.label, cat: r.cat, hero: !!r.hero });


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
  veins(r) {
    const lines = [];
    for (let k = 0; k < 3; k++) {
      let u = -0.9 + k * 0.7 + r() * 0.3, v = 0.05 + r() * 0.1;
      const pts = [[u, v]];
      while (v < 0.95) { u += (r() - 0.45) * 0.5; v += 0.12 + r() * 0.1; pts.push([u, Math.min(0.97, v)]); }
      lines.push(pts);
    }
    return lines;
  },
  goldswirl(r) {
    const ph = r() * 2;
    return [
      Array.from({ length: 9 }, (_, i) => { const v = 0.18 + i * 0.09; return [-0.35 + Math.sin(i * 0.9 + ph) * 0.35, v]; }),
      Array.from({ length: 6 }, (_, i) => { const v = 0.4 + i * 0.09; return [0.45 + Math.sin(i * 1.1 + ph + 2) * 0.22, v]; }),
    ];
  },
  ring(r, ar) {
    const pts = [];
    for (let k = 0; k <= 9; k++) { const a = (k % 9) / 9 * Math.PI * 2; const j = 0.85 + ((k * 37) % 9) / 40; pts.push([Math.cos(a) * 0.5 * j, 0.5 + Math.sin(a) * 0.5 * ar * 2.4 * j]); }
    return [pts];
  },
  centre() { return [[[0, 0.12], [0, 0.5], [0, 0.9]]]; },
  smile() { return [Array.from({ length: 13 }, (_, i) => { const u = -1.05 + (i / 12) * 2.1; return [u, 0.38 + 0.12 * u * u]; })]; },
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
  let base = new PaintLayer('Base');
  nail.layers = [base];
  nail.active = 0;
  nail.items = [];
  nail.finish = 'glossy';
  let g = base.ctx;
  g.setTransform(RES, 0, 0, RES, 0, 0);
  // every step after the base colour goes on its own layer (under any chrome), so each part stays
  // editable and How to recreate can picture the set building up step by step
  let painted = false;
  const step = (name) => {
    if (!painted) { painted = true; return; }
    const layer = new PaintLayer(name);
    const ci = nail.layers.findIndex((l) => l.name === 'Chrome');
    if (ci < 0) nail.layers.push(layer); else nail.layers.splice(ci, 0, layer);
    base = layer;
    g = layer.ctx;
    g.setTransform(RES, 0, 0, RES, 0, 0);
  };
  const fill = (c) => { step('Colour'); g.save(); g.fillStyle = c; g.fill(path); g.restore(); base.record({ op: 'fill', colour: c }); };
  const glow = (mode, c, opts = {}) => {
    step({ aura: 'Aura', edge: 'Edge glow', outline: 'Outline' }[mode] || 'Glow');
    const at = P(opts.u || 0, opts.v == null ? 0.5 : opts.v);
    renderGlow(g, path, mode, c, { x: at.x, y: at.y, d: opts.d || 0, hw, L, size: opts.size || 8 });
    base.record({ op: mode, colour: c });
  };
  const chrome = (lines, width = 7, metalColour = pal.metal) => {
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
    const { metal, shadow } = chromeLines(mask, metalColour, width * RES * 0.45);
    layer.ctx.drawImage(shadow, RES * 1.5, RES * 2.5);
    layer.ctx.drawImage(metal, 0, 0);
    layer.record({ op: 'brush', colour: metalColour, brush: 'chrome' });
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
    const it = makeArt(art, colour, at.x, at.y, size, rot, top);
    if (colour && art.startsWith('g3')) it.colour = colour; // tinted jelly 3D
    nail.items.push(it);
  };

  const K = { nude: '#f3d5c8', white: '#fbf8f4', black: '#161616', gold: '#e3c37a', silver: '#d0d4dc', red: '#c71f2d', leafgreen: '#4f8f34' };
  const col = (v) => (typeof v === 'string' && v[0] === '#' ? v : pal[v] || K[v] || pal.base);
  const tipPath = (kind) => {
    const style = kind === 'deep' ? 'y2k' : kind;
    return frenchPath(frenchDefaultY(style, top, L), style, wf);
  };
  // the deep round smile line in u/v: its top at v0, a rounded arch of half-width wa (in u) and height wr (in v)
  const wa = 0.8, wr = (0.8 * hw * 1.05) / L, v0 = FRENCH_DEPTH.deepround;
  const smileV = (u) => { const q = Math.min(0.999, Math.abs(u) / wa); return v0 + wr * (1 - Math.sqrt(1 - q * q)); };
  const smileLine = () => { const pts = [[-wa, v0 + wr + 0.3]]; for (let k = 0; k <= 14; k++) { const t = Math.PI + (k / 14) * Math.PI; pts.push([Math.cos(t) * wa, v0 + wr + Math.sin(t) * wr]); } pts.push([wa, v0 + wr + 0.3]); return pts.map(([u, v]) => [u * 1.08, v - 0.012]); };
  const inClip = (clip, fn) => { g.save(); g.clip(path); g.clip(clip); fn(); g.restore(); };
  const runRecipe = (steps) => {
    for (const [op, ...a] of steps) {
      switch (op) {
        case 'fill': fill(col(a[0])); break;
        case 'tip': step('French tip'); inClip(tipPath(a[1]), () => { g.fillStyle = col(a[0]); g.fillRect(0, 0, NW, NH); }); base.record({ op: 'shape', kind: 'french', colour: col(a[0]) }); break;
        case 'smile': {
          step('Line');
          // the thin bare line inside a deep round tip (double French)
          g.save(); g.clip(path); g.strokeStyle = col(a[0]); g.lineWidth = a[2] || 3; g.lineCap = 'round';
          g.stroke(frenchLinePath(top + L * FRENCH_DEPTH.deepround, wf)); g.restore();
          base.record({ op: 'shape', kind: 'line', colour: col(a[0]) });
          break;
        }
        case 'fadetip': {
          step('French fade');
          const gr = g.createLinearGradient(0, top, 0, top + L * FRENCH_DEPTH.gradient);
          gr.addColorStop(0, col(a[0])); gr.addColorStop(0.3, col(a[0])); gr.addColorStop(1, col(a[0]) + '00');
          g.save(); g.clip(path); g.fillStyle = gr; g.fillRect(0, 0, NW, NH); g.restore();
          base.record({ op: 'gradient', colour: col(a[0]), colour2: K.nude });
          break;
        }
        case 'tipfx': {
          step('Tip effect');
          const tex = effectTexture(a[0], col(a[1]), { top });
          inClip(tipPath(a[2]), () => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(tex, 0, 0); });
          base.record({ op: 'effect', effect: a[0], style: null, colour: col(a[1]) });
          break;
        }
        case 'tippat': {
          step('Tip pattern');
          const it = makeArt(a[0], col(a[1]), 0, 0, 0, 0, top);
          inClip(tipPath(a[2]), () => { g.translate(it.x, it.y); drawArtContent(g, it); });
          base.record({ op: 'merged', art: `${a[0]} tips`, colour: col(a[1]) });
          break;
        }
        case 'glow': glow(a[0], col(a[1]), a[2] || {}); break;
        case 'pattern': nail.items.push(makeArt(a[0], col(a[1]), 0, 0, 0, 0, top)); break;
        case 'stamp': gem(a[0], a[2], a[3], a[4] * MOTIF, col(a[1]), a[5] || 0); break;
        case 'scatter': {
          const [id, c0, n, size] = a;
          for (let k = 0; k < n; k++) {
            const u = -0.5 + ((k * 0.618 + r() * 0.3) % 1) * 1.0, v = 0.2 + ((k + 0.5) / n) * 0.66 + (r() - 0.5) * 0.06;
            gem(id, u * (flip ? -1 : 1), v, size * MOTIF * (0.8 + r() * 0.4), col(c0), (r() - 0.5) * (1 + SW));
          }
          break;
        }
        case 'row': {
          // a line of gems: across the nail at v (or down the middle when vertical)
          const [id, c0, v, n, size, vertical] = a;
          for (let k = 0; k < n; k++) {
            const t = n === 1 ? 0.5 : k / (n - 1);
            if (vertical) gem(id, 0, 0.22 + t * 0.6, size * 1.2, col(c0));
            else { const u = -0.62 + t * 1.24; gem(id, u, v === 'smile' ? smileV(u) + 0.03 : v + 0.09 * u * u, size * 1.2, col(c0)); }
          }
          break;
        }
        case 'chrome': chrome(a[0] === 'smile' ? [smileLine()] : DESIGNS[a[0]](r, ar), a[1] || 6, a[2] ? col(a[2]) : pal.metal); break;
        case 'fx': {
          step('Effect');
          const tex = effectTexture(a[0], col(a[1]), { style: a[2] || 'classic', top });
          g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a[0] === 'jelly' || a[0] === 'glazed' ? 0.85 : 1; g.drawImage(tex, 0, 0); g.restore();
          base.record({ op: 'effect', effect: a[0], style: a[0] === 'cateye' ? (a[2] || 'classic') : null, colour: col(a[1]), whole: true });
          break;
        }
        case 'text': {
          const [str, font, c0, v = 0.5, sc = 1, rot = 0] = a;
          const at = P(0, v);
          const it = makeText(str, font, col(c0), at.x, at.y);
          const room = (rot ? L * 0.6 : hw * 1.5) / it.w;
          it.scale = Math.min(sc * 1.6, room);
          it.rot = rot;
          nail.items.push(it);
          break;
        }
        case 'line': {
          step('Line');
          const pts = a[1].map(([u, v]) => P(u, v));
          g.save(); g.clip(path); g.strokeStyle = col(a[0]); g.lineWidth = a[2] || 2; g.lineCap = g.lineJoin = 'round';
          g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
          g.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); g.stroke(); g.restore();
          base.record({ op: 'brush', colour: col(a[0]), brush: 'liner' });
          break;
        }
        case 'finish': nail.finish = a[0]; break;
        default: break;
      }
    }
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
    default: if (RECIPES[look]) runRecipe(RECIPES[look].steps); break;
  }
  // a texture over the base (chrome, glazed, holo, glitter, shimmer, cat eye, jelly), under any 3D chrome
  if (texture && EFFECTS.some((e) => e.id === texture.effect)) {
    step('Texture');
    const tex = effectTexture(texture.effect, texture.colour || pal.metal, { style: texture.style || 'classic', top });
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = texture.effect === 'jelly' || texture.effect === 'glazed' ? 0.85 : 1;
    g.drawImage(tex, 0, 0);
    g.restore();
    base.record({ op: 'effect', effect: texture.effect, style: texture.effect === 'cateye' ? (texture.style || 'classic') : null, colour: texture.colour || pal.metal, whole: true });
  }
  if (finish === 'matte' || finish === 'glossy') nail.finish = finish;
  const SIZE = { small: 16, medium: 26, large: 38 };
  for (const x of gems || []) gem(x.art, x.u, x.v, SIZE[x.size] || 12, x.colour || pal.metal, x.rot || 0);
  for (const l of nail.layers) l.changed();
  nail.active = 0;
  nail._content = undefined;
}

/** Which looks go on which fingers for a balanced set: two statement designs, calm nails between. */
export function planSet(heroId, seed = Date.now()) {
  const r = rng(seed);
  const heroes = LOOKS.filter((l) => l.hero).map((l) => l.id);
  const calm = ['edge', 'rim', 'glow', 'french', 'f_classic', 'f_micro', 'f_colour', 'f_v', 'polka', 'hearts', 'sparkles'];
  const a = heroId || heroes[Math.floor(r() * heroes.length)];
  const fam = LOOKS.filter((l) => l.hero && l.id !== a && l.cat === (LOOKS.find((x) => x.id === a) || {}).cat).map((l) => l.id);
  let b = fam.length ? fam[Math.floor(r() * fam.length)] : heroes[Math.floor(r() * heroes.length)];
  if (b === a) b = heroes[(heroes.indexOf(a) + 3) % heroes.length];
  const c1 = calm[Math.floor(r() * calm.length)];
  const c2 = r() < 0.5 ? c1 : calm[Math.floor(r() * calm.length)];
  // thumb and ring carry the main look, middle the second, index and pinky stay calm
  return [a, c1, b, a, c2];
}


// ---------------------------------------------------------------- inspo remix (asks Claude about the photos)
const GEM_IDS = ['stud', 'pearl', 'rhinestone', 'sparkle4', 'starburst', 'charmheart', 'charmstar', 'charmbow', 'heart', 'star', 'flower', 'daisy', 'leaf', 'swirl', 'wave', 'sparkle', 'butterfly', 'bow', 'evileye', 'moon', 'bolt', 'sun', 'lips', 'sakura', 'sunflower', 'snowflake', 'cherries', 'strawberry', 'g3drop', 'g3drip', 'g3swoosh'];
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
- Optional extra pieces per nail (0 to 4): art one of "stud", "pearl", "rhinestone", "sparkle4" (4-point chrome sparkle), "starburst", "charmheart", "charmstar", "charmbow" (gems and charms), "heart", "star", "flower", "daisy", "leaf", "swirl", "wave", "sparkle", "butterfly", "bow", "evileye", "moon", "bolt", "sun", "lips", "sakura", "sunflower", "snowflake", "cherries", "strawberry" (painted motifs, give them a colour) or "g3drop", "g3drip" (clear 3D gel droplet or drip; a drip suits honey or melting looks); u from -1 (left edge) to 1 (right edge), v from 0 (tip) to 1 (cuticle); size "small", "medium" or "large"; optional colour hex.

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

/**
 * Mix & match, like a press-on display board: every one of the ten nails is different, drawn
 * from several families, but they share one palette and mostly a sheer nude base so they still
 * read as one collection.
 */
export function mixMatch(seed = Date.now()) {
  const r = rng(seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const families = ['french', 'fruit', 'flowers', 'animal', 'pattern', 'cute', 'y2k', 'chrome', 'glow'];
  const used = new Set();
  const out = [];
  for (let i = 0; i < 10; i++) {
    let look = null;
    for (let tries = 0; tries < 30 && !look; tries++) {
      const fam = families[(i + Math.floor(r() * families.length)) % families.length];
      const opts = LOOKS.filter((l) => l.cat === fam && !used.has(l.id) && !(fam === 'chrome' && out.filter((x) => (LOOKS.find((y) => y.id === x) || {}).cat === 'chrome').length >= 2));
      if (opts.length) look = pick(opts).id;
    }
    look = look || pick(LOOKS).id;
    used.add(look);
    out.push(look);
  }
  return out; // R thumb..pinky, then L thumb..pinky
}
