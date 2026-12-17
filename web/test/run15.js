const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, 'mock.html')); await sleep(800);
  const cdp = await ctx.newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const tap = async (x, y) => { await T('touchStart', [[x, y, 9]]); await sleep(40); await T('touchEnd', []); await sleep(200); };
  const R = s => page.evaluate(s => { const e = document.querySelector('bpad-overlay').shadowRoot.querySelector(s); const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, s);
  const val = () => page.evaluate(() => JSON.parse(localStorage['bpad.v1'] || '{"s":{}}').s.opacity);
  const scrollTop = () => page.evaluate(() => document.querySelector('bpad-overlay').shadowRoot.querySelector('.panel').scrollTop);
  const res = {};
  await tap(240, 34); await sleep(300);
  // 1) dedo começa na barra de opacidade e desce/sobe (rolagem)
  await page.evaluate(() => { const p = document.querySelector('bpad-overlay').shadowRoot.querySelector('.panel'); p.scrollTop = 120; }); await sleep(150);
  let [x, y, w, h] = await R('.sl[data-k="opacity"]'); const sx = x + w * .3, sy = y + h / 2;
  const v0 = await val(), st0 = await scrollTop();
  await T('touchStart', [[sx, sy, 1]]); for (let i = 1; i <= 12; i++) { await T('touchMove', [[sx + (i % 2), sy - i * 12, 1]]); await sleep(16); } await T('touchEnd', []); await sleep(500);
  res.rolar = { scrollAntes: st0, scrollDepois: await scrollTop(), opacidadeAntes: v0, opacidadeDepois: await val() };
  // 2) arrastar a barra para o lado
  [x, y, w, h] = await R('.sl[data-k="opacity"]');
  await T('touchStart', [[x + w * .9, y + h / 2, 2]]); for (let i = 1; i <= 10; i++) { await T('touchMove', [[x + w * (.9 - i * .05), y + h / 2 + (i % 2), 2]]); await sleep(16); } await T('touchEnd', []); await sleep(400);
  res.arrastarLado = await val();
  // 3) toque parado na barra
  await tap(x + w * .75, y + h / 2); await sleep(400); res.toque = await val();
  await tap(...(await R('[data-a="close"]')).slice(0, 2).map((v, i) => v + 20)); await sleep(200);
  // 4) analógico: encosta 40px à direita do centro, sem mexer
  const LS = [.2165 * 800, .778 * 360];
  await T('touchStart', [[LS[0] + 40, LS[1], 3]]); await sleep(80);
  res.lsEncostou = await page.evaluate(() => __log.last.a.slice(0, 2));
  res.bolinha = await page.evaluate(() => document.querySelector('bpad-overlay').shadowRoot.querySelector('[data-id="ls"] .knob').style.transform || 'centro');
  for (let i = 1; i <= 6; i++) { await T('touchMove', [[LS[0] + 40 + i * 5, LS[1], 3]]); await sleep(16); } await sleep(60);
  res.lsMoveu30 = await page.evaluate(() => __log.last.a.slice(0, 2));
  for (let i = 1; i <= 6; i++) { await T('touchMove', [[LS[0] + 70 - i * 10, LS[1] - i * 8, 3]]); await sleep(16); } await sleep(60);
  res.lsVoltou = await page.evaluate(() => __log.last.a.slice(0, 2));
  await T('touchEnd', []); await sleep(80); res.lsSoltou = await page.evaluate(() => __log.last.a.slice(0, 2));
  console.log(JSON.stringify({ res, errs }, null, 1)); await b.close();
})();
