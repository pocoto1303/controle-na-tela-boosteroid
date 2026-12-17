const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8');
const OUT = '/tmp/claude-0/s/163380198549/scratchpad/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SRC);
  await page.goto('file://' + path.join(__dirname, 'mock.html')); await sleep(800);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y, 9]]); await sleep(40); await touch('touchEnd', []); await sleep(150); };
  const pos = sel => page.evaluate(s => { const e = document.querySelector('bpad-overlay').shadowRoot.querySelector(s); e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const L = () => page.evaluate(() => JSON.parse(localStorage.getItem('bpad.v1') || 'null'));
  const res = {};
  // abrir ajustes -> editar
  await tap(240, 34); await tap(...await pos('[data-a="edit"]'));
  // tocar no RT -> painel
  await tap(.9235 * 800, .0956 * 360);
  await page.screenshot({ path: OUT + '/5-edit-rt.png' });
  // ligar pass-through
  await tap(...await pos('[data-a="tab"][data-v="touch"]')); await tap(...await pos('[data-a="tog"][data-k="pass"] .sw'));
  // arrastar o RT para o centro do RS (fecha painel antes)
  await tap(...await pos('[data-a="close"]'));
  await touch('touchStart', [[.9235 * 800, .0956 * 360, 5]]); await sleep(30);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [[.9235 * 800 + (642 - .9235 * 800) * i / 10, 34 + (285 - 34) * i / 10, 5]]); await sleep(16); }
  await touch('touchEnd', []); await sleep(200);
  // RS -> modo arrastar
  await tap(642, 285 + 40); // parte do RS fora do RT
  await page.screenshot({ path: OUT + '/6-edit-rs.png' });
  await tap(...await pos('[data-a="set"][data-k="smode"][data-v="drag"]'));
  await tap(...await pos('[data-a="close"]'));
  await page.screenshot({ path: OUT + '/7-edit-layout.png' });
  await tap(...await pos('[data-a="done"]'));
  await sleep(400);
  res.saved = (await L()).prof['Padrão'].filter(c => ['rt', 'rs'].includes(c.id)).map(c => ({ id: c.id, x: c.x, y: c.y, pass: c.pass, smode: c.smode }));
  // jogo: um dedo no RT, arrastando
  await touch('touchStart', [[642, 285, 1]]); await sleep(50);
  res.rtOnly = await page.evaluate(() => __log.last);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[642 + i * 6, 285, 1]]); await sleep(16); }
  res.rtDrag = await page.evaluate(() => __log.last);
  await sleep(200);
  res.rtStill = await page.evaluate(() => __log.last);
  await touch('touchEnd', []); await sleep(100);
  res.end = await page.evaluate(() => __log.last);
  // ajuste da tela
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('bpad.v1')); return s; });
  await tap(240, 34);
  await tap(...await pos('[data-a="tab"][data-v="tela"]')); await tap(...await pos('[data-a="set"][data-k="screen"][data-v="fill"]')); await sleep(300);
  res.fill = await page.evaluate(() => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
  await tap(...await pos('[data-a="set"][data-k="screen"][data-v="cover"]')); await sleep(300);
  res.cover = await page.evaluate(() => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
  await tap(...await pos('[data-a="close"]')); await page.screenshot({ path: OUT + '/8-cover.png' });
  await tap(240, 34); await tap(...await pos('[data-a="set"][data-k="screen"][data-v="contain"]')); await sleep(300);
  res.contain = await page.evaluate(() => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
  // exportar dialogo
    await tap(...await pos('[data-a="tab"][data-v="perfis"]')); await tap(...await pos('[data-a="exp"]')); await page.screenshot({ path: OUT + '/9-export.png' });
  res.docTouches = await page.evaluate(() => __log.docTouches);
  console.log(JSON.stringify({ res, errs }, null, 1));
  await b.close();
})();
