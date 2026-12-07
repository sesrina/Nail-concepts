// End-to-end check of the main flow on an iPhone-sized screen.
// Run: node tests/flow.js   (screenshots go to tests/out/)
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(p, (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(data); });
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  const shot = (page, n) => page.screenshot({ path: path.join(__dirname, 'out', `${n}.png`), fullPage: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.clock.install({ time: new Date(2026, 11, 10, 9, 0) }); // Thu 10 Dec 2026, 9am
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  const ok = (cond, msg) => { if (!cond) { errors.push('FAIL: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

  await page.goto(url);
  await shot(page, '01-home-empty');

  // Add a client from the welcome card
  await page.click('text=Add my first client');
  await page.fill('#client-form [name=name]', 'Amy Chen');
  await page.fill('#client-form [name=phone]', '021 123 4567');
  await page.fill('#client-form [name=insta]', '@amy.nails');
  await page.fill('#client-form [name=shape]', 'Almond');
  await page.fill('#client-form [name=sensitive]', 'Sensitive skin oil');
  await page.click('#client-form button[type=submit]');
  await page.waitForTimeout(300);
  await shot(page, '02-client');
  ok(await page.isVisible('text=@amy.nails'), 'client saved with Instagram handle cleaned');

  // Book her from the client sheet: Tue 8 Dec (in the past) so we can mark it done
  await page.click('#sheet-content [data-act=book-client]');
  await page.fill('#book-form [name=date]', '2026-12-08');
  await page.fill('#book-form [name=time]', '18:00');
  await page.check('#book-form [name=deposit]');
  await shot(page, '03-booking');
  await page.click('#book-form button[type=submit]');
  await page.waitForTimeout(300);
  const href = await page.getAttribute('#sheet-content a[data-act=gcal]', 'href');
  ok(href.includes('dates=20261208T180000%2F20261208T194500') && href.includes('ctz=Pacific%2FAuckland'), 'Google Calendar link has the right times');
  await shot(page, '04-booked');
  await page.click('#sheet-content button:has-text("Done")');

  // Home shows it under "Finish these sets"
  await page.waitForTimeout(300);
  ok(await page.isVisible('text=Finish these sets'), 'past booking shows as to finish');
  await page.click('#view-home .card.warn .row-card');
  await page.fill('#done-form [name=start]', '18:00');
  await page.fill('#done-form [name=finish]', '19:25');
  ok((await page.textContent('#done-mins')).includes('1 hr 25 min'), 'set time calculated');
  await page.click('#fp-chips [data-fp=yes]');
  await shot(page, '05-done-form');
  await page.click('#done-form button[type=submit]');
  await page.waitForTimeout(300);
  ok(await page.isVisible('text=Under your 90-minute goal'), 'speed compared with goal');
  ok(await page.isVisible('text=Suggested: Tuesday, 29 December'), 'next infill suggested 3 weeks later');
  await shot(page, '06-after-done');

  // Automation results
  const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__nailHub.state)));
  ok(st.income.length === 1 && st.income[0].amount === 50, 'income logged');
  ok(st.speed.length === 1 && st.speed[0].mins === 85 && st.speed[0].kind === 'simple', 'set time recorded');
  ok(st.clients[0].fullPrice === 'yes', 'full-price answer saved');

  // Rebook
  await page.click('[data-act=rebook]');
  ok((await page.inputValue('#book-form [name=date]')) === '2026-12-29', 'rebook form prefilled');
  await page.click('#book-form button[type=submit]');
  await page.waitForTimeout(300);
  await page.click('#sheet-content button:has-text("Done")');
  await page.waitForTimeout(300);
  ok((await page.textContent('#view-home')).includes('100%'), 'rebooking rate 100%');
  await shot(page, '07-home');

  // Add a photo to the done set from Bookings → past sets
  await page.click('.tab[data-view=bookings]');
  await page.click('[data-act=toggle-past]');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#view-bookings [data-act=photo]')]);
  await chooser.setFiles(path.join(__dirname, 'nails.png'));
  await page.waitForTimeout(800);
  await shot(page, '08-bookings');
  const st2 = await page.evaluate(() => window.__nailHub.state.photos.length);
  ok(st2 === 1, 'photo saved to content queue');

  // Clients list and client sheet with photo
  await page.click('.tab[data-view=clients]');
  await shot(page, '09-clients');
  await page.click('#client-list [data-act=open-client]');
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => !!document.querySelector('#sheet-content img[data-photo]').src), 'photo shows on client');
  await shot(page, '10-client-photos');
  await page.click('#sheet-content [data-act=close]');

  // Infill due list: second client whose last visit was 18 days ago
  await page.evaluate(() => {
    const s = window.__nailHub.state;
    s.clients.push({ id: 'c2', name: 'Bella Rose', phone: '022 555 1234', notes: {}, fullPrice: '' });
    s.appts.push({ id: 'a9', clientId: 'c2', serviceId: 'svc-simple', date: '2026-11-22', time: '10:00', status: 'done', createdAt: 0, done: { mins: 110, paid: 50 } });
    localStorage.setItem('nail-hub-v1', JSON.stringify(s));
  });
  await page.reload();
  ok(await page.isVisible('text=Bella Rose'), 'client due for infill listed');
  await shot(page, '11-home-due');

  // Message sheet
  await page.click('#view-home [data-act=message]');
  ok((await page.inputValue('#msg-text')).includes('Hi Bella, your infill is due around Sunday, 13 December'), 'infill message text');
  await page.click('#sheet-content [data-act=close]');

  // Settings and backup round trip
  await page.click('[data-act=settings]');
  await shot(page, '12-settings');
  await page.fill('#backup-pass', 'secret123');
  await page.click('#backup-make');
  await page.waitForSelector('#backup-share:not([hidden])');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#backup-share')]);
  const file = path.join(__dirname, 'out', 'backup.nailhub');
  await dl.saveAs(file);
  ok(fs.readFileSync(file, 'utf8').includes('nail-hub-backup') && !fs.readFileSync(file, 'utf8').includes('Amy'), 'backup is encrypted');
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await page.click('[data-act=settings]');
  await page.fill('#backup-pass', 'secret123');
  const [ch2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=backup-restore]')]);
  await ch2.setFiles(file);
  await page.waitForTimeout(3000);
  const st3 = await page.evaluate(() => window.__nailHub.state);
  ok(st3.clients.length === 2 && st3.photos.length === 1, 'backup restored');

  // Other looks render
  for (const look of ['soft', 'cherry', 'midnight']) {
    await page.evaluate((l) => { const s = window.__nailHub.state; s.look = l; localStorage.setItem('nail-hub-v1', JSON.stringify(s)); }, look);
    await page.reload();
    await shot(page, `13-look-${look}`);
  }

  // Phase move
  await page.evaluate(() => { const s = window.__nailHub.state; s.look = 'clean'; localStorage.setItem('nail-hub-v1', JSON.stringify(s)); });
  await page.reload();
  await page.click('[data-act=next-phase]');
  await page.click('[data-act=confirm-phase]');
  await page.waitForTimeout(600);
  const st4 = await page.evaluate(() => window.__nailHub.state);
  ok(st4.phase === 2 && st4.weekCap === 6, 'phase 2 updates targets');

  console.log('errors', JSON.stringify(errors));
  await browser.close();
  server.close();
  process.exit(errors.length ? 1 : 0);
})();
