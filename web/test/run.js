const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8');
const OUT = process.argv[2] || '/tmp/claude-0/s/163380198549/scratchpad/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.addInitScript(SRC);
  await page.goto('file://' + path.join(__dirname, 'mock.html'));
  await sleep(1200);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 5, radiusY: 5, force: 1 })) });
  const log = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__log)));
  const res = {};
  await page.screenshot({ path: OUT + '/1-default.png' });
  res.initial = await log();
  // tap A
  const W = 800, H = 360;
  await touch('touchStart', [[.9065 * W, .664 * H, 1]]); await sleep(80);
  res.holdA = (await log()).last;
  await page.screenshot({ path: OUT + '/2-pressA.png' });
  await touch('touchEnd', []); await sleep(80);
  res.relA = (await log()).last.b;
  // LS + RT multitouch
  await touch('touchStart', [[.2165 * W, .778 * H, 1]]); await sleep(30);
  await touch('touchMove', [[.2165 * W + 30, .778 * H, 1]]); await sleep(30);
  await touch('touchMove', [[.2165 * W + 60, .778 * H - 10, 1]]); await sleep(30);
  await touch('touchStart', [[.2165 * W + 60, .778 * H - 10, 1], [.9235 * W, .0956 * H, 2]]); await sleep(80);
  res.lsRt = (await log()).last;
  await page.screenshot({ path: OUT + '/3-ls-rt.png' });
  await touch('touchEnd', []); await sleep(80);
  res.after = (await log()).last;
  // dpad diagonal up-right
  await touch('touchStart', [[.0785 * W + 25, .552 * H - 25, 3]]); await sleep(60);
  res.dpad = (await log()).last.b; await touch('touchEnd', []); await sleep(60);
  res.docEvents = await log();
  // open settings via gear
  await touch('touchStart', [[.3 * W, .0956 * H, 4]]); await sleep(40); await touch('touchEnd', []); await sleep(200);
  await page.screenshot({ path: OUT + '/4-panel.png' });
  fs.writeFileSync(OUT + '/res.json', JSON.stringify({ res, errs }, null, 1));
  console.log(JSON.stringify({ res, errs }, null, 1));
  await b.close();
})();
