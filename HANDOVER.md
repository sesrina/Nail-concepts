# Handover — Nail Concepts

Notes for picking this project up in a fresh chat. Read this first instead of re-exploring the code.

## What it is
A mobile-first press-on nail design app for a nail tech in training: sketch designs on five nails,
blooming gel, aura/glow, chrome, 3D gel, French tips (16 styles, deep round default),
Quick looks, a Board (mood board), "How to recreate" picture-book steps grouped into
the fewest lamp rounds, inspo credits, and ✨ Claude ideas.

- **Published app:** https://claude.ai/artifact/XgVFXtaA8pDAzhzEPYMzLs
- **Published guide:** https://claude.ai/artifact/7ZcBdzbSGvXKehYRPgBCF5 (from `guide.html`)
- **Branch:** `claude/clever-babbage-4yef1v` (earlier work: `claude/hopeful-knuth-u0ecbx`)

## Code map
Static PWA, plain ES modules, no build step. IndexedDB stores: `sets`, `photos`, `kv`.

| File | What's in it |
|---|---|
| `js/main.js` | All UI wiring: sheets, Board toolbar, Quick looks, ideas, credits, crop, tour, How to recreate |
| `js/editor.js` | Drawing tools, blooming gel (`addBloom`, `cure`), airbrush, editable items, snapping |
| `js/render.js` | Draws nails + finger, `drawItem` with stretch/bend/taper (`drawFlexed`) |
| `js/nails.js` | Nail geometry (`NW=240 NH=560 HALF=72`), finger outline, French styles and paths |
| `js/art.js` | Stamps, animal prints and patterns, gems, 3D gel, basic items (dot/line/french/halfmoon/outline) |
| `js/effects.js` | Chrome, aura glow, 3D chrome lines |
| `js/looks.js` | Quick looks, palettes, recipes, Mix & match, idea prompt (`remixPrompt`) |
| `js/plan.js` | How to recreate: steps, lamp rounds, colour names |
| `js/mood.js` | Board: cards, snapping, undo, drawing/arrows, post export, credit captions |
| `js/photos.js` | Photo import and the cropper (`PhotoViewer`) |
| `js/cloud.js` | Syncs sets and photos to the artifact's database |
| `sw.js` | Service worker. **Bump `CACHE` (now `nail-concepts-v72`) on every release.** |

Gotchas:
- **Never write to what `claude.use(...)` returns** (it's frozen; writing throws and silently hid ✨ Idea). Claude's photo limits live in `remixImg`/`remixMax` in main.js.
- **Layer order:** paint layers and pieces share one stack. A piece's `z` = how many paint layers are under it (no `z` = on top). Use `nail.stack()` / `nail.setStack()` and `editor.moveInStack()`; `render.js` draws pieces between layers. `paintAbove(item)` adds a paint layer over a piece.
- **Touch:** one finger on a piece moves it; two fingers on or near the selected piece = pinch/twist that piece (`_gItem`, `_itemGesture`); two fingers elsewhere zoom the view. Corner and stretch handles only show on pieces more than 56 screen px across.
- Tests on localhost can reach the editor as `window.__editor`.
- **Safari loses Blobs saved in IndexedDB** (worst inside the artifact frame): the record stays, its picture can't be read. `store.js` now saves every Blob as bytes (`pack`/`unpack`), and `getPhoto` (main.js) re-downloads a lost photo from the account (`cloud.ensurePhoto`). Always read photos with `getPhoto`, never `db.get('photos')`.
- Photo docs only sync `asset, w, h, created`, so photo credits live on the set (`meta.credits`).
- The cropper (`PhotoViewer.open`) loads the photo *before* hiding the app (`viewer-open`), with an `<img>` fallback (load event, not `decode()`, which Safari rejects for good pictures). If the saved copy still can't be read, `repairPhoto` gets a fresh copy from the account or from the picture showing on the Board and saves it over the broken one.
- Photos downloaded from the account can arrive with no picture type: `withImageType` (cloud.js) fixes it. Everything sent to Claude goes through `photoForClaude` (plain JPEG on white, ≤1280px, checked it opens; repaired or skipped if unreadable). If Claude still answers `image_rejected`, `runRemix` retries once at 800px, then falls back to the written brief, and shows a "Details:" line to screenshot.
- iOS kills the page if canvases pile up: free them (`width = height = 0`) and `.close()` bitmaps.
  `freeCanvas`/`freeBitmap` in `photos.js` do this.
- The artifact host wraps the page in extra divs, so never hide with `body > :not(...)` rules;
  while the cropper is open only `#app` is hidden (`body.viewer-open`).

## Publish
1. Bump `CACHE` in `sw.js`.
2. `python3 tools/bundle.py /home/user/Nail-concepts <scratchpad>/artifact`
3. Artifact tool publish: `file_path` = `<scratchpad>/artifact/index.html`, `root` = `<scratchpad>/artifact`,
   `files` = the changed `css/…`/`js/…` files, `url` = the app link above.
   (In a new chat, read the artifact first, then publish to that `url`.)
4. If `guide.html` changed, publish it to the guide link.
5. Commit and push to the branch.

## Test
- `python3 -m http.server 8123` from the project folder (run in background), then
  `node tools/tests/stress.js <dir-with-inspo-folder>` (20 crops, memory should stay flat).
- `tools/tests/blank.js` checks the cropper inside a host-style wrapper; pass the URL as the 2nd argument.
- Tests use Playwright with the iPhone 13 device and skip the tour (`#tour-skip`).
  They need an `inspo/` folder of sample photos (not in the repo).

## Done in v64
- **?** help: `HELP` in `main.js` lists each screen's buttons (`[selector or emoji, name, text]`); the help sheet shows a copy of the real button. `?` buttons are added to every sheet that has a `HELP` entry.
- Start a new set: `openWizard()` (client → shape & length → inspo → Board). `newSet()` opens it.
- Favourites: `favs` in kv `favs` (local only, not synced); hearts on Quick looks and French styles.
- Undo messages: `Editor._describe()` emits `undone` with what changed; `main.js` turns it into "Undone: French tip on right ring".
- Board toolbar: Undo, Redo, Make a post, More (Layout, Background, Credits); for a selected thing, the main actions plus More (Copy, order, Lock, Delete).

## Ideas not done yet
1. Use the quick model (`modelTier: 'quick'`) for ✨ Look for credit, and add a "quick idea" option, to save usage.
2. Sync favourites to the account like gels.
3. Later: a "Send to social app" export of the Board and credits, for a separate social media app.

## How the owner likes to work
- Visual learner: show pictures/steps rather than text.
- Must be easy for a 15-year-old, but still detailed.
- Ideas from Claude are inspiration only — never paint them onto their nails ("I still want it to be me").
- Always credit the original artist of inspo photos.
- French tips follow the nail's natural curve, never straight across.
- Usage is limited: batch changes, keep replies short.
