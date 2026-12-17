const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = '/tmp/claude-0/s/163380198549/scratchpad/shots';
(async () => {
  const b = await chromium.launch(); const res = {};
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, 'mock.html')); await page.waitForFunction(() => window.__bpad);
  // layout antigo: botão do topo como "Guia" (16), sem a marca de migração
  await page.evaluate(() => { const l = window.__bpad.defaults(); const h = l.find(c => c.id === 'home'); h.btn = 16; delete h.mig1; localStorage.setItem('bpad.v1', JSON.stringify({ v: 1, s: { swipe: true }, cur: 'P', prof: { P: l } })); });
  await sleep(300); await page.reload(); await page.waitForFunction(() => document.querySelector('bpad-overlay')?.shadowRoot.querySelectorAll('.c').length > 5); await sleep(300);
  const cdp = await ctx.newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id || 1 })) });
  const tap = async (x, y) => { await T('touchStart', [[x, y, 9]]); await sleep(50); await T('touchEnd', []); await sleep(200); };
  const pos = s => page.evaluate(s => { const e = document.querySelector('bpad-overlay').shadowRoot.querySelector(s); e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, s);
  const state = () => page.evaluate(() => { const r = document.querySelector('bpad-overlay').shadowRoot; const vis = [...r.querySelectorAll('.c')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.dataset.id); return { visiveis: vis.length, quais: vis.join(','), swp: !!r.querySelector('.swp') }; });
  res.migrado = await page.evaluate(() => JSON.parse(localStorage['bpad.v1']).prof.P.find(c => c.id === 'home').btn);
  res.antes = await state();
  await tap(.5 * 800, .0956 * 360); res.depoisDeOcultar = await state();
  await page.screenshot({ path: OUT + '/24-hidden.png' });
  const p0 = await page.evaluate(() => __log.docPointers);
  await T('touchStart', [[.9065 * 800, .664 * 360, 2]]); await sleep(60); res.tocarOndeEraOA = { gamepadA: await page.evaluate(() => __log.last.b[0]), jogoRecebeuToque: (await page.evaluate(() => __log.docPointers)) > p0 }; await T('touchEnd', []); await sleep(100);
  await tap(.5 * 800, .0956 * 360); res.depoisDeMostrar = await state();
  // números digitáveis
  await tap(.3 * 800, .0956 * 360);
  await tap(...await pos('[data-a="tab"][data-v="cam"]')); await tap(...await pos('b.num[data-v="msSens"]')); await sleep(150);
  await page.screenshot({ path: OUT + '/25-num.png' });
  await page.keyboard.press('Control+A'); await page.keyboard.type('25'); await page.keyboard.press('Enter'); await sleep(250);
  res.msSensDigitado = await page.evaluate(() => JSON.parse(localStorage['bpad.v1'] || '{}').s?.msSens);
  await sleep(300);
  await tap(...await pos('[data-a="tab"][data-v="geral"]')); await tap(...await pos('b.num[data-v="opacity"]')); await page.keyboard.press('Control+A'); await page.keyboard.type('47,5'); await tap(...await pos('[data-a="numok"]')); await sleep(400);
  res.opacidadeDigitada = await page.evaluate(() => JSON.parse(localStorage['bpad.v1']).s.opacity);
  await tap(...await pos('[data-a="tab"][data-v="cam"]')); await tap(...await pos('b.num[data-v="swSens"]')); await page.keyboard.press('Control+A'); await page.keyboard.type('99'); await page.keyboard.press('Enter'); await sleep(400);
  res.acimaDoMaximo = await page.evaluate(() => JSON.parse(localStorage['bpad.v1']).s.swSens);
  // barra logarítmica: arrastar até o fim
  const r = await page.evaluate(() => { const e = document.querySelector('bpad-overlay').shadowRoot.querySelector('.sl[data-k="msSens"]'); e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return [q.x, q.y, q.width, q.height]; });
  await T('touchStart', [[r[0] + r[2] * .5, r[1] + r[3] / 2, 3]]); for (let i = 1; i <= 10; i++) { await T('touchMove', [[r[0] + r[2] * (.5 + i * .06), r[1] + r[3] / 2, 3]]); await sleep(16); } await T('touchEnd', []); await sleep(400);
  res.barraNoFim = await page.evaluate(() => JSON.parse(localStorage['bpad.v1']).s.msSens);
  await T('touchStart', [[r[0] + r[2] * .5, r[1] + r[3] / 2, 3]]); for (let i = 1; i <= 10; i++) { await T('touchMove', [[r[0] + r[2] * (.5 - i * .02), r[1] + r[3] / 2, 3]]); await sleep(16); } await T('touchEnd', []); await sleep(400);
  res.barraMeioMenos = await page.evaluate(() => JSON.parse(localStorage['bpad.v1']).s.msSens);
  console.log(JSON.stringify(res, null, 1), errs); await b.close();
})();
