// Extensão: roda a versão mais nova do controle. Usa a cópia baixada do GitHub (guardada no
// próprio site) se ela for mais nova que a que veio na extensão; e procura atualização em segundo
// plano, no máximo uma vez por hora. Assim não precisa reinstalar o .zip a cada versão.
(function () {
  var URL = '%%URL%%', KEY = 'bpad.remote', BUNDLED = '%%VER%%';
  function ver(t) { var m = /@version\s+([\d.]+)/.exec(t || ''); return m ? m[1] : '0'; }
  function cmp(a, b) { a = a.split('.'); b = b.split('.'); for (var i = 0; i < 3; i++) { var d = (+a[i] || 0) - (+b[i] || 0); if (d) return d; } return 0; }
  function ok(t) { return !!t && t.indexOf('__bpad') > -1 && t.indexOf('bpad.v1') > -1; }
  var cached = null; try { cached = localStorage.getItem(KEY); } catch (e) {}
  var ran = false;
  if (ok(cached) && cmp(ver(cached), BUNDLED) > 0) {
    try { var s = document.createElement('script'); s.textContent = cached; (document.head || document.documentElement).appendChild(s); s.remove(); ran = !!window.__bpad; } catch (e) {}
  }
  if (!ran) {
%%CORE%%
  }
  try {
    if (!/(^|\.)boosteroid\.com$/i.test(location.hostname) || window.top !== window) return;
    var last = +localStorage.getItem(KEY + '.t') || 0;
    if (Date.now() - last < 3600e3) return;
    localStorage.setItem(KEY + '.t', String(Date.now()));
    fetch(URL, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) {
      if (ok(t) && cmp(ver(t), BUNDLED) > 0 && cmp(ver(t), ver(localStorage.getItem(KEY))) > 0) localStorage.setItem(KEY, t);
    }).catch(function () {});
  } catch (e) {}
})();
