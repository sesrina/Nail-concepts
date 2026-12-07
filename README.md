# 💅 Nail Hub

A small, mobile-friendly web app for running a home nail studio. It's a companion to My Planner (same looks, same style), kept separate so business and personal life stay apart. Plain HTML, CSS and JavaScript, no build step.

## Version 1
- **Home:** current phase and its goals, this week's income against the phase target, 25% set aside for tax and ACC, regulars, rebooking rate, average simple set time, set photos, infills due soon, and a button to move to the next phase.
- **Bookings:** book a client with a service, date, time and deposit. It warns about overlaps and your weekly appointment cap. One tap adds the appointment to Google Calendar.
- **Mark done:** enter the start and finish times and the amount paid. That logs the income, records the set time, updates her last visit and next infill (3 weeks later), then asks you to book her next infill and add a photo (photos go into the content queue).
- **Clients:** contact details, nail notes, "would she keep coming at full price?", photos, past sets, a Regular badge (2+ visits in 3 months) and the next infill due date.
- **Messages:** ready-written confirmations, reminders and "your infill is due" texts, sent by text message or copied into Instagram.
- **Settings:** the six looks from My Planner (🤍 Clean girl is the default), services and prices, weekly appointment cap, phase, and a password-locked backup.

Coming later, one at a time: Services & pricing (profit per set), Supplies, Money, Speed tracker, Content planner, Course progress, and reading busy times from Google Calendar.

## Data
Everything stays on the phone. Nothing goes to a server.
- `localStorage` key `nail-hub-v1` holds clients, bookings, income, set times and photo details.
- IndexedDB database `nail-hub` holds the photos (shrunk to small JPEGs).
- My Planner lives on the same web address (`sesrina.github.io`), so every key here starts with `nail-hub` to keep the two apart.
- Backups (⚙️ → Backup) are encrypted with AES-GCM using a password, the same method as My Planner, and include photos.

## Publishing (GitHub Pages)
1. The repository must be public (Settings → General → Danger Zone → Change visibility).
2. Settings → Pages → Deploy from a branch → choose the branch → `/ (root)` → Save.
3. Open `https://sesrina.github.io/Nail-concepts/` on the iPhone, then Share → Add to Home Screen.

**On every change:** bump the `?v=` numbers in `index.html` so the iPhone loads the new version:
`V=$(date +%Y%m%d%H%M); sed -i -E "s/(style\.css|app\.js)\?v=[0-9]+/\1?v=$V/g" index.html`

## Tests
`node tests/flow.js` runs the main flow on an iPhone-sized screen with a fake date (Playwright). Screenshots go to `tests/out/`.
