const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const res = {}, errs = [];
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, process.env.M || 'mock.html')); await sleep(600);
  await page.evaluate(() => { const l = window.__bpad.defaults(); for (const c of l) { if (c.id === 'a') c.hover = 'over'; if (c.id === 'b') c.hover = 'hold'; if (c.id === 'dpad') c.hover = 'over'; }
    localStorage.setItem('bpad.v1', JSON.stringify({ v: 1, s: {}, cur: 'P', prof: { P: l } })); });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('bpad-overlay') && document.querySelector('bpad-overlay').shadowRoot.querySelectorAll('.c').length > 5 && window.__log && window.__log.last);
  res.ready = await page.evaluate(() => window.__bpad.state().connected); await sleep(300);
  await page.evaluate(() => { window.__pm = 0; document.addEventListener('pointermove', () => window.__pm++, true); });
  const cdp = await ctx.newCDPSession(page);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const st = () => page.evaluate(() => ({ b: __log.last.b, a: __log.last.a }));
  const path_ = async (id, pts) => { for (const [x, y] of pts) { await T('touchMove', [[x, y, id]]); await sleep(20); } };
  const W = 800, H = 360, RS = [.803 * W, .793 * H], A = [.9065 * W, .664 * H], B = [.957 * W, .553 * H];
  const lerp = (p, q, n) => Array.from({ length: n }, (_, i) => [p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n]);
  // 1) dedo no RS passa por cima do A
  await T('touchStart', [[...RS, 1]]); await sleep(30);
  await path_(1, lerp(RS, A, 8)); await sleep(40); res.rsOverA = await st();
  await path_(1, lerp(A, [A[0] - 60, A[1] - 60], 4)); await sleep(40); res.rsLeftA = await st();
  await T('touchEnd', []); await sleep(60); res.rsUp = await st();
  // 2) dedo que começou numa área vazia passa pelo B (modo até tirar o dedo)
  const empty = [.6 * W, .45 * H];
  await T('touchStart', [[...empty, 2]]); await sleep(30);
  await path_(2, lerp(empty, B, 10)); await sleep(40); res.emptyOverB = (await st()).b;
  await path_(2, lerp(B, [.6 * W, .3 * H], 6)); await sleep(40); res.emptyLeftB_hold = (await st()).b;
  res.pageGotMoves = await page.evaluate(() => window.__pm);
  await T('touchEnd', []); await sleep(60); res.emptyUp = (await st()).b;
  // 3) LS desliza até o d-pad (seta para a direita? vem da direita => seta direita)
  const LS = [.2165 * W, .778 * H], DP = [.0785 * W + 22, .552 * H];
  await T('touchStart', [[...LS, 3]]); await sleep(30); await path_(3, lerp(LS, DP, 8)); await sleep(40);
  res.lsOverDpad = await st(); await T('touchEnd', []); await sleep(60); res.end = await st();
  console.log(JSON.stringify({ res, errs })); await b.close();
})();
