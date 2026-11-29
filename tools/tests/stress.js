// Crops 20 pieces in a row from the Board and checks the app keeps working and memory stays flat
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('http://127.0.0.1:8123/');
  await p.waitForTimeout(600);
  if (await p.isVisible('#tour')) await p.click('#tour-skip');
  await p.click('[data-mode=board]');
  await p.waitForTimeout(400);
  await p.setInputFiles('#mood-files', fs.readdirSync(S + '/inspo').map((f) => S + '/inspo/' + f));
  await p.waitForTimeout(4000);
  const cdp = await ctx.newCDPSession(p);
  const mem = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Runtime.getHeapUsage'); return Math.round(m.usedSize / 1e6); };
  const canvases = () => p.evaluate(() => document.querySelectorAll('canvas').length);
  console.log('start heap MB:', await mem());
  for (let i = 0; i < 20; i++) {
    const photos = await p.$$('.mood-photo');
    const target = photos[i % 7];
    await target.scrollIntoViewIfNeeded();
    const bb = await target.boundingBox();
    await p.mouse.click(bb.x + bb.width / 2, bb.y + Math.min(40, bb.height / 2));
    await p.waitForTimeout(150);
    await p.click('#mood-tools >> text=✂ Crop');
    await p.waitForSelector('#v-accept', { state: 'visible' });
    if (i % 4 === 3) await p.check('#v-cutout');
    await p.click('#v-accept');
    await p.waitForSelector('#viewer', { state: 'hidden' });
    await p.waitForTimeout(250);
    if (i % 5 === 4) console.log(`after ${i + 1} crops: heap MB ${await mem()}, board cards ${await p.$$eval('.mood-card', (l) => l.length)}, viewer canvas size ${await p.evaluate(() => { const c = document.querySelector('#viewer > canvas'); return c.width + 'x' + c.height; })}`);
  }
  console.log('ERRORS', errors);
  await b.close();
})();
