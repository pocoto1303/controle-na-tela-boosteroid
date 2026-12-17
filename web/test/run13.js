const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, 'game.html'));
  await page.waitForFunction(() => window.__bpad); await page.evaluate(() => { localStorage.setItem('bpad.v1', JSON.stringify({ v: 1, s: { swipe: true, swArea: 'right' }, cur: 'P', prof: { P: window.__bpad.defaults() } })); });
  await page.reload(); await page.waitForFunction(() => document.querySelector('bpad-overlay')?.shadowRoot.querySelector('.swp')); await sleep(300);
  const cdp = await ctx.newCDPSession(page);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const yaw = () => page.evaluate(() => __g.yaw);
  // desliza dist px na horizontal a speed px/s, começando num ponto vazio da metade direita
  async function swipe(dist, speed, pauseEnd = 0) {
    const x0 = 520, y0 = 200, steps = Math.max(1, Math.round(dist / speed / .016)); const a0 = await yaw();
    await T('touchStart', [[x0, y0, 1]]);
    const t0 = Date.now();
    for (let i = 1; i <= steps; i++) { const target = t0 + i * 16; while (Date.now() < target) await sleep(1); await T('touchMove', [[x0 + dist * i / steps, y0, 1]]); }
    const aStop = await yaw(); if (pauseEnd) await sleep(pauseEnd); const aHold = await yaw();
    await T('touchEnd', []); await sleep(400); const a1 = await yaw();
    return { total: +(a1 - a0).toFixed(1), afterStop: +(aHold - aStop).toFixed(1), stick: await page.evaluate(() => __g.lastX) };
  }
  const res = {};
  for (const [d, v] of [[200, 200], [200, 600], [200, 1500], [200, 4000], [20, 80], [400, 1000]]) res[`${d}px @ ${v}px/s`] = await swipe(d, v);
  res['200px @600 + dedo parado 300ms'] = await swipe(200, 600, 300);
  console.log(JSON.stringify({ res, errs }, null, 1)); await b.close();
})();
