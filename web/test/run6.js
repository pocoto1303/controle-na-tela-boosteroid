const { chromium } = require('playwright'); const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const out = {};
  const run = f => cdp => cdp.send('Runtime.evaluate', { expression: decodeURIComponent(f.slice(11)) });
  const fav = fs.readFileSync('dist/favorito-curto.txt', 'utf8'), inst = fs.readFileSync('dist/favorito-instalar.txt', 'utf8'), code = fs.readFileSync('dist/codigo-para-colar.txt', 'utf8');
  const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  page.on('pageerror', e => dialogs.push('ERR ' + e.message));
  await page.goto('http://localhost:8765/test/mock.html'); await sleep(300);
  const cdp = await ctx.newCDPSession(page);
  await run(fav)(cdp); await sleep(500); out.semInstalar = dialogs.slice();
  await run(inst)(cdp); await sleep(200);
  await page.screenshot({ path: '/tmp/claude-0/s/163380198549/scratchpad/shots/inst.png' });
  // cola na caixa (evento paste real com o texto inteiro)
  await page.evaluate(t => { const a = document.querySelector('textarea'); const dt = new DataTransfer(); dt.setData('text/plain', t); a.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, code);
  await sleep(300); out.aposColar = dialogs.slice(); out.guardado = await page.evaluate(() => (localStorage['bpad.c2'] || '').length);
  await page.reload(); await sleep(300);
  await run(fav)(cdp); await sleep(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: .9065 * 800, y: .664 * 360, id: 1 }] }); await sleep(80);
  out.A = await page.evaluate(() => __log.last.b);
  console.log(JSON.stringify(out, null, 1)); await b.close();
})();
