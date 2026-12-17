const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, 'mock.html')); await sleep(800);
  const cdp = await ctx.newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id || 1 })) });
  const tap = async (x, y) => { await T('touchStart', [[x, y, 9]]); await sleep(40); await T('touchEnd', []); await sleep(250); };
  const sl = () => page.evaluate(() => { const e = document.querySelector('bpad-overlay').shadowRoot.querySelector('.sl[data-k="opacity"]'); if (!window.__sc) { e.scrollIntoView({ block: 'center' }); window.__sc = 1; } const r = e.querySelector('.tr').getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width, +(e.dataset.cur || e.dataset.val)]; });
  const res = {};
  await tap(240, 34); await sleep(200);
  let [x, y, w, v] = await sl(); res.inicial = v;
  // começa a arrastar bem à esquerda da bolinha (que está em 100%) e anda 20% da barra para a direita
  await T('touchStart', [[x + w * .2, y, 1]]); for (let i = 1; i <= 10; i++) { await T('touchMove', [[x + w * (.2 + i * .02) , y, 1]]); await sleep(16); } await T('touchEnd', []); await sleep(300);
  res.arrastou20praDireita = (await sl())[3];
  // anda 30% para a esquerda começando em qualquer lugar
  await T('touchStart', [[x + w * .8, y, 2]]); for (let i = 1; i <= 10; i++) { await T('touchMove', [[x + w * (.8 - i * .03), y, 2]]); await sleep(16); } await T('touchEnd', []); await sleep(300);
  res.arrastou30praEsquerda = (await sl())[3];
  // toque parado no começo da barra: não muda
  await tap(x + w * .05, y); res.toqueParado = (await sl())[3];
  console.log(JSON.stringify(res), errs); await b.close();
})();
