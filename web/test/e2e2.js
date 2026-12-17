const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOCK = fs.readFileSync(path.join(__dirname, 'mock.html'), 'utf8'), VID = fs.readFileSync(path.join(__dirname, 'video.html'), 'utf8');
const EXT = '/tmp/claude-0/s/163380198549/scratchpad/ext';
const st = page => page.evaluate(() => { const h = document.querySelector('bpad-overlay'); if (!h) return 'sem overlay'; const l = h.shadowRoot.querySelector('.layer');
  return (l.classList.contains('hide') ? 'OCULTOS' : 'visíveis') + ' v' + (window.__bpad && window.__bpad.ver) + (navigator.getGamepads()[0] ? ' +controle' : ''); });
async function ctxWith(dirs) {
  const ud = fs.mkdtempSync('/tmp/claude-0/s/163380198549/scratchpad/ud-');
  const ctx = await chromium.launchPersistentContext(ud, { headless: true, channel: 'chromium', viewport: { width: 800, height: 360 },
    args: [`--disable-extensions-except=${dirs.join(',')}`, `--load-extension=${dirs.join(',')}`] });
  await ctx.route('https://cloud.boosteroid.com/static/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: MOCK }));
  await ctx.route('https://cloud.boosteroid.com/play/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: VID }));
  await ctx.route('https://cloud.boosteroid.com/dashboard', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>painel</body></html>' }));
  return ctx;
}
(async () => {
  const U = 'https://cloud.boosteroid.com/static/streaming/streaming.html?sessionId=x';
  for (const [label, dirs] of [['1 nova', ['a']], ['2 novas', ['a', 'b']], ['nova + antiga', ['a', 'old']], ['antiga + nova', ['old', 'a']]]) {
    const ctx = await ctxWith(dirs.map(d => EXT + '/' + d)); const page = ctx.pages()[0] || await ctx.newPage(); const out = [];
    for (let i = 0; i < 4; i++) { if (i) await page.reload(); else await page.goto(U); await sleep(1300); out.push(await st(page)); }
    console.log(label.padEnd(14), out.join(' | ')); await ctx.close();
  }
  const ctx = await ctxWith([EXT + '/a']); const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('https://cloud.boosteroid.com/dashboard'); await sleep(2500); const a = await st(page);
  await page.goto('https://cloud.boosteroid.com/play/123'); await sleep(1000); const b = await st(page); await sleep(2500); const c = await st(page);
  console.log('painel:', a, '| jogo sem "stream" antes do vídeo:', b, '| depois do vídeo:', c);
  await ctx.close();
})();
