const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8');
const OUT = '/tmp/claude-0/s/163380198549/scratchpad/shots'; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const res = {}, errs = [];
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { window.__vib = []; navigator.vibrate = v => (window.__vib.push(v), true); });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, 'mock.html')); await sleep(800);
  const cdp = await ctx.newCDPSession(page);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const st = () => page.evaluate(() => ({ b: __log.last.b, a: __log.last.a }));
  const W = 800, H = 360, A = [.9065 * W, .664 * H], B = [.957 * W, .553 * H];
  // apertar A + LS + dpad juntos (print do efeito)
  await T('touchStart', [[...A, 1], [.2165 * W + 30, .778 * H - 20, 2], [.0785 * W, .552 * H - 30, 3], [.9235 * W, .0956 * H, 4]]); await sleep(80);
  await page.screenshot({ path: OUT + '/10-pressed.png' });
  res.multi = await st(); await T('touchEnd', []); await sleep(60);
  // toque um pouco fora do A (raio 20.9px -> 24px do centro, para baixo)
  await T('touchStart', [[A[0], A[1] + 23, 5]]); await sleep(60); res.slopA = (await st()).b; await T('touchEnd', []); await sleep(60);
  // deslizar de A para B
  await T('touchStart', [[...A, 6]]); await sleep(40);
  for (let i = 1; i <= 8; i++) { await T('touchMove', [[A[0] + (B[0] - A[0]) * i / 8, A[1] + (B[1] - A[1]) * i / 8, 6]]); await sleep(16); }
  await sleep(40); res.slideAB = (await st()).b; await T('touchEnd', []); await sleep(60);
  res.after = (await st()).b;
  res.vib = await page.evaluate(() => window.__vib);
  // painel com as novas opções
  await T('touchStart', [[.3 * W, .0956 * H, 7]]); await sleep(40); await T('touchEnd', []); await sleep(200);
  await page.evaluate(() => { const r = document.querySelector('bpad-overlay').shadowRoot; r.querySelector('[data-k="press"]').scrollIntoView({ block: 'start' }); });
  await sleep(100); await page.screenshot({ path: OUT + '/11-opts.png' });
  console.log(JSON.stringify({ res, errs }, null, 1)); await b.close();
})();
