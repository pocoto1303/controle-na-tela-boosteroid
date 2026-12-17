const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/boosteroid-controle.user.js'), 'utf8'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const DEG_PX = 360 / (1.5 * 360);   // giro esperado por px (sens 1, tela 360 px de altura)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// trajetórias: lista de [ms desde o início, x, y]; o dedo é solto no último ponto
const C = [560, 180];
function line(pts, p0, p1, ms, t0) { const n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i++) pts.push([t0 + ms * i / n, p0[0] + (p1[0] - p0[0]) * i / n, p0[1] + (p1[1] - p0[1]) * i / n]); return t0 + ms; }
const S = {
  'flick rápido e solta': () => { const p = [[0, ...C]]; line(p, C, [C[0] + 220, C[1] - 40], 50, 0); return p; },
  'flick e segura parado': () => { const p = [[0, ...C]]; let t = line(p, C, [C[0] + 220, C[1]], 60, 0); p.push([t + 300, C[0] + 220, C[1]]); return p; },
  'lento contínuo': () => { const p = [[0, ...C]]; line(p, C, [C[0] + 220, C[1] + 60], 1500, 0); return p; },
  'médio vai e volta': () => { const p = [[0, ...C]]; let t = 0, a = C; for (let i = 0; i < 4; i++) { const b = [C[0] + (i % 2 ? 0 : 150), C[1]]; t = line(p, a, b, 250, t); a = b; } return p; },
  'círculo contínuo': () => { const p = [[0, C[0] + 70, C[1]]]; for (let t = 16; t <= 2500; t += 16) { const a = t / 1000 * 1.2 * 2 * Math.PI; p.push([t, C[0] + 70 * Math.cos(a), C[1] + 70 * Math.sin(a)]); } return p; },
  'zigue-zague aleatório': () => { const p = [[0, ...C]]; let t = 0, a = C; while (t < 3000) { const ang = rnd() * 2 * Math.PI, sp = 100 + rnd() * 1100, ms = 40 + rnd() * 160; let b = [a[0] + Math.cos(ang) * sp * ms / 1000, a[1] + Math.sin(ang) * sp * ms / 1000]; b = [Math.min(790, Math.max(410, b[0])), Math.min(350, Math.max(10, b[1]))]; t = line(p, a, b, ms, t); a = b; } return p; },
  'bruto (pulos aleatórios)': () => { const p = [[0, ...C]]; let a = C; for (let t = 16; t <= 1000; t += 16) { const ang = rnd() * 2 * Math.PI, d = 30 + rnd() * 90; a = [Math.min(790, Math.max(410, a[0] + Math.cos(ang) * d)), Math.min(350, Math.max(10, a[1] + Math.sin(ang) * d))]; p.push([t, ...a]); } return p; },
};
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { window.__f = []; addEventListener('pointermove', e => __f.push([performance.now(), e.clientX, e.clientY]), true); });
  await page.addInitScript(SRC); await page.goto('file://' + path.join(__dirname, 'game2.html'));
  await page.waitForFunction(() => window.__bpad);
  await page.evaluate(() => localStorage.setItem('bpad.v1', JSON.stringify({ v: 1, s: { swipe: true, swArea: 'right' }, cur: 'P', prof: { P: window.__bpad.defaults().filter(c => c.id === 'gear') } })));
  await sleep(400); await page.reload(); await page.waitForFunction(() => document.querySelector('bpad-overlay')?.shadowRoot.querySelector('.swp'), null, { timeout: 8000 }).catch(async () => { await page.reload(); await page.waitForFunction(() => document.querySelector('bpad-overlay')?.shadowRoot.querySelector('.swp')); }); await sleep(300);
  const cdp = await ctx.newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })) });
  const rows = [];
  for (const [name, gen] of Object.entries(S)) {
    const pts = gen();
    await page.evaluate(() => { __g.frames = []; __f = []; __g.maxStick = 0; });
    const t0p = await page.evaluate(() => performance.now()); const t0 = Date.now();
    await T('touchStart', [pts[0].slice(1)]);
    for (const [ms, x, y] of pts.slice(1)) { while (Date.now() - t0 < ms) await sleep(1); await T('touchMove', [[x, y]]); }
    const tUp = await page.evaluate(() => performance.now()); await T('touchEnd', []); await sleep(500);
    const d = await page.evaluate(() => ({ fr: __g.frames, f: __f, max: __g.maxStick, bad: __g.bad }));
    const at = (t) => { let r = d.fr[0]; for (const f of d.fr) { if (f[0] <= t) r = f; else break; } return r; };
    const start = at(t0p), rel = at(tUp + 20), end = d.fr[d.fr.length - 1];
    const fx = pts[pts.length - 1][1] - pts[0][1], fy = pts[pts.length - 1][2] - pts[0][2];
    // caminho percorrido pelo dedo e pela câmera (soma dos módulos), em graus
    let pf = 0; for (let i = 1; i < pts.length; i++) pf += Math.hypot(pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    let pc = 0; for (let i = 1; i < d.fr.length; i++) if (d.fr[i][0] <= tUp + 20) pc += Math.hypot(d.fr[i][1] - d.fr[i - 1][1], d.fr[i][2] - d.fr[i - 1][2]);
    // direção: velocidade do dedo vs velocidade da câmera em blocos de 50 ms, com o melhor atraso
    const fing = d.f; const fpos = t => { let r = fing[0] || [0, pts[0][1], pts[0][2]]; for (const f of fing) { if (f[0] <= t) r = f; else break; } return r; };
    let best = { c: -2, lag: 0 };
    for (let lag = 0; lag <= 120; lag += 8) {
      let s = 0, n = 0;
      for (let t = t0p + 50; t < tUp - 50; t += 50) {
        const a1 = fpos(t), a2 = fpos(t + 50), c1 = at(t + lag), c2 = at(t + 50 + lag);
        const vf = [a2[1] - a1[1], a2[2] - a1[2]], vc = [c2[1] - c1[1], c2[2] - c1[2]];
        const nf = Math.hypot(...vf), nc = Math.hypot(...vc); if (nf < 3) continue;
        s += nc < 1e-6 ? 0 : (vf[0] * vc[0] + vf[1] * vc[1]) / nf / nc; n++;
      }
      if (n && s / n > best.c) best = { c: s / n, lag };
    }
    rows.push({ movimento: name, 'dedo (px)': Math.round(pf), 'câmera/esperado': +(pc / (pf * DEG_PX)).toFixed(2),
      'giro após soltar (°)': +Math.hypot(end[1] - rel[1], end[2] - rel[2]).toFixed(1), 'mesma direção': best.c > -2 ? +best.c.toFixed(2) : '-', 'atraso (ms)': best.c > -2 ? best.lag : '-', 'analógico máx': +d.max.toFixed(2), inválidos: d.bad });
  }
  console.table(rows); if (errs.length) console.log(errs);
  fs.writeFileSync('/tmp/claude-0/s/163380198549/scratchpad/stress.json', JSON.stringify(rows));
  await b.close();
})();
