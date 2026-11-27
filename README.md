# Nail Concepts

A browser-based design tool for planning nail sets before appointments. It is built mobile-first for touch, and scales up to tablets with a stylus (Apple Pencil pressure and palm rejection supported).

## Features

- **Nail chart**: a full hand (thumb to pinky) or a large single nail for detail work. Left and right hands are both supported.
- **Shapes and lengths**: almond, coffin, square, squoval, oval and stiletto, in short, medium, long and extra long.
- **Tools**: brush (pressure-sensitive with a stylus), eraser, fill (stays inside the nail outline), undo and redo.
- **Shapes**: dots, lines, French tip, half moon, hearts and stars.
- **Effects**: realistic cat eye (classic, vertical, French, velvet, double and aura styles), mirror chrome, glazed pearl, holographic, glitter, shimmer and jelly, applied to the whole nail or painted on. Glossy or matte finish for each nail.
- **Press-on view**: free-standing press-on tips (the default), with press-on sizes per finger shown under each tip and on the design sheet.
- **Apply to all nails**: copy one nail to the rest of the hand or all 10 nails, and mirror a hand onto the other.
- **Reference photos**: each set has its own photos from the camera roll or camera. You can sample colours from them, or crop part of a photo and place it on a nail, then move, scale, rotate, change its opacity and clip it to the nail shape.
- **Gel library**: name colours after your actual gel shades (brand · shade · code).
- **Saved sets**: each set has a design name, client, appointment date and notes. Browse, search, duplicate and edit them. Work saves automatically to the device.
- **Brushes**: round, liner (tapers with speed), airbrush, flat, sponge and blend, with **mirror drawing** that paints both halves of a nail at once.
- **Fill**: solid or two-colour gradient.
- **Gems and charms** (rhinestones, pearls, studs, gem lines, heart/bow/star charms, foil) and **text**, as editable pieces.
- **Select tool**: tap any piece to edit it, or lasso part of the paint to move, resize or rotate it.
- **Copy to chosen nails** (any combination, mirrored on the other hand), **saved designs** you can reuse in any set, **per-nail shape and length**, **placement guides**.
- **Gestures**: two-finger tap to undo, three-finger tap to redo, hold still with the brush or fill to pick up a colour. A short tour runs on first launch (⋯ → Quick tour to replay).
- **Photos**: get a 5-colour palette from a photo (matched to your gel library) and cut out stickers with background removal.
- **Exports**: design sheet, square post, story, and a time-lapse video of the set being designed.
- **Layers**: each nail has paint layers (add, choose which one you paint into, hide, fade, reorder, merge, delete) with every design, photo and 3D gel piece listed above them, each one editable on its own.
- **How to recreate**: turns a set into an efficient step-by-step application plan for gel polish, BIAB, acrylic, dip powder or regular polish (chosen in Set details) in the right technical order (prep, base, colours batched by bottle, effects with magnet directions, art grouped by colour, top coats, full or isolated chrome, 3D gel), with time estimates and tips.
- **Editable art**: designs (flowers, daisies, swirls, waves, leaves, sparkles, butterflies, bows, hearts, stars), clear 3D gel pieces and patterns (marble, leopard, tortoise and more) stay movable, resizable, rotatable and recolourable until merged.
- **Balance check**: measures the visual weight of each nail and the colour proportions across the set, then gives feedback on balance, focal point, rhythm, colour and unity.
- **Design guide**: an illustrated guide to balancing a set (`guide.html`), linked from each balance note.
- **Pinterest and other inspiration**: import from Photos (several at once), paste a copied image, or drag images in on iPad.
- **Design sheet export**: a client-ready image with both hands, details, the colours used and your notes, ready to share or save.

Pinch to zoom, drag with two fingers to pan, and use the reset button to fit the view again. With a stylus, one finger also pans.

## Running it

It is a static site with no build step. It needs to be served over HTTP(S), not opened as a local file:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

To use it on a phone or iPad, host it on any static host. With GitHub Pages: open the repository **Settings → Pages**, choose "Deploy from a branch", then pick the branch and `/ (root)`. Open the site in Safari and use **Share → Add to Home Screen**, and it runs full-screen and works offline.

Designs are stored on the device in the browser (IndexedDB). When the app is opened as a Claude artifact, sets, gels and reference photos also sync to your Claude account (`js/cloud.js`), so they follow you between phone and iPad. Hosted elsewhere, everything stays on the device.
