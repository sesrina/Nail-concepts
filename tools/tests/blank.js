// Opens the cut-out screen in a page wrapped like the published one, checks it's visible and usable
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = process.argv[2], URL = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ ...devices['iPhone 13'] });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  await p.waitForTimeout(800);
  if (await p.isVisible('#tour')) await p.click('#tour-skip');
  await p.click('[data-mode=board]');
  await p.waitForTimeout(500);
  const file = fs.readdirSync(S + '/inspo').find((f) => f.startsWith('8634'));
  await p.setInputFiles('#mood-files', [S + '/inspo/' + file]);
  await p.waitForTimeout(1800);
  const ph = await (await p.$('.mood-photo')).boundingBox();
  await p.mouse.click(ph.x + ph.width / 2, ph.y + 40);
  await p.waitForTimeout(300);
  await p.click('#mood-tools >> text=✂ Crop');
  await p.waitForTimeout(800);
  const vis = await p.evaluate(() => ['#viewer', '#v-accept', '#viewer > canvas'].map((s) => { const el = document.querySelector(s); return s + ':' + getComputedStyle(el).visibility; }).join(' '));
  console.log('visible?', vis);
  await p.screenshot({ path: S + '/blank.png' });
  await p.click('#v-accept');
  await p.waitForTimeout(1200);
  console.log('back on board:', await p.isVisible('#mood'), '| app visible:', await p.evaluate(() => getComputedStyle(document.querySelector('#app')).visibility), '| cards:', await p.$$eval('.mood-card', (l) => l.length));
  // the close (X) also brings the app back
  const ph2 = await (await p.$('.mood-photo')).boundingBox();
  await p.mouse.click(ph2.x + ph2.width / 2, ph2.y + 40);
  await p.click('#mood-tools >> text=✂ Crop');
  await p.waitForTimeout(500);
  await p.click('#v-close');
  await p.waitForTimeout(300);
  console.log('after X, app visible:', await p.evaluate(() => getComputedStyle(document.querySelector('#app')).visibility));
  console.log('ERRORS', errors);
  await b.close();
})();
