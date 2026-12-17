const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8');
const OUT = '/tmp/claude-0/s/163380198549/scratchpad/shots'; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const res = {}, errs = [];
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Refused|CSP|Content Security/i.test(m.text())) errs.push('console: ' + m.text()); });
  await page.addInitScript(SRC); await page.goto('http://localhost:8767/mock.html'); await sleep(800);
  const cdp = await ctx.newCDPSession(page);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const tap = async (x, y) => { await T('touchStart', [[x, y, 9]]); await sleep(40); await T('touchEnd', []); await sleep(180); };
  const pos = sel => page.evaluate(s => { const e = document.querySelector('bpad-overlay').shadowRoot.querySelector(s); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  await tap(.3 * 800, .0956 * 360); await tap(...await pos('[data-a="tab"][data-v="perfis"]')); await tap(...await pos('[data-a="tpl"]')); await tap(...await pos('[data-a="close"]')); await sleep(2900);
  await page.screenshot({ path: OUT + '/14-icons.png' });
  // apertar tiro e pular para ver o efeito com ícone
  await T('touchStart', [[.8 * 800, .56 * 360, 1], [.945 * 800, .64 * 360, 2]]); await sleep(120);
  await page.screenshot({ path: OUT + '/15-icons-pressed.png' }); await T('touchEnd', []); await sleep(100);
  // editar o botão GRANADA: painel de ícones e imagem do celular
  await tap(.5 * 800, .08 * 360); await tap(...await pos('[data-a="tab"][data-v="geral"]')); await tap(...await pos('[data-a="edit"]'));
  await tap(.86 * 800, .25 * 360); await sleep(200);
  await tap(...await pos('[data-a="tab"][data-v="vis"]')); await page.evaluate(() => document.querySelector('bpad-overlay').shadowRoot.querySelector('.ig').scrollIntoView({ block: 'start' })); await sleep(100);
  await page.screenshot({ path: OUT + '/16-icon-panel.png' });
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), tap(...await pos('[data-a="img"]'))]);
  await fc.setFiles(path.join(__dirname, 'estrela.png')); await sleep(800);
  res.stored = await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('bpad.v1')); const c = l.prof[l.cur].find(x => x.id === 'gran'); return c && c.img ? c.img.slice(0, 30) + '… ' + c.img.length : null; });
  await tap(...await pos('[data-a="done"]')); await sleep(400);
  res.canvasPixels = await page.evaluate(() => { const cv = document.querySelector('bpad-overlay').shadowRoot.querySelector('[data-id="gran"] canvas'); if (!cv) return 'sem canvas'; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
  await page.screenshot({ path: OUT + '/17-img.png' });
  console.log(JSON.stringify({ res, errs }, null, 1)); await b.close();
})();
