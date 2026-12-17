// Extensão: roda a versão mais nova do controle. Usa a cópia baixada do GitHub (guardada no
// próprio site) se ela for mais nova que a que veio na extensão; e procura atualização em segundo
// plano, no máximo uma vez por hora. Assim não precisa reinstalar o .zip a cada versão.
(function () {
  var URL = 'https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js', KEY = 'bpad.remote', BUNDLED = '1.13.0';
  function ver(t) { var m = /@version\s+([\d.]+)/.exec(t || ''); return m ? m[1] : '0'; }
  function cmp(a, b) { a = a.split('.'); b = b.split('.'); for (var i = 0; i < 3; i++) { var d = (+a[i] || 0) - (+b[i] || 0); if (d) return d; } return 0; }
  function ok(t) { return !!t && t.indexOf('__bpad') > -1 && t.indexOf('bpad.v1') > -1; }
  var cached = null; try { cached = localStorage.getItem(KEY); } catch (e) {}
  var ran = false;
  if (ok(cached) && cmp(ver(cached), BUNDLED) > 0) {
    try { var s = document.createElement('script'); s.textContent = cached; (document.head || document.documentElement).appendChild(s); s.remove(); ran = !!window.__bpad; } catch (e) {}
  }
  if (!ran) {
// ==UserScript==
// @name         Boosteroid – controle na tela personalizável
// @namespace    bpad
// @version      1.13.0
// @description  Controle virtual na tela para o Boosteroid no navegador: mova, redimensione, duplique, mude a opacidade, o atraso, turbo e toque em camadas.
// @match        https://cloud.boosteroid.com/*
// @match        https://*.boosteroid.com/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// @sandbox      raw
// @homepageURL  https://github.com/pocoto1303/controle-na-tela-boosteroid
// @updateURL    https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js
// @downloadURL  https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js
// ==/UserScript==
(() => {
'use strict';
const W = window, D = document;
const VER = '1.13.0';
const MANUAL = !!W.__BPAD_MANUAL;
const AUTO = !W.__BPAD_FORCE && !MANUAL;   // carregado pela extensão/userscript (não pelo favorito)
const cmpVer = (a, b) => { const p = v => String(v).split('.').map(n => +n || 0), x = p(a), y = p(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
if (W.__bpad && W.__bpad.ver) {
  // favorito usado de novo: mostra/esconde os botões
  if (!AUTO) { try { W.__bpad.toggle(true); } catch (e) {} return; }
  // outra cópia da extensão/userscript já carregou: fica só a versão mais nova e nada é escondido
  if (cmpVer(VER, W.__bpad.ver) <= 0) return;
  try { W.__bpad.stop(); } catch (e) {}
}
const onBoost = /(^|\.)boosteroid\.com$/i.test(location.hostname);
const streamURL = () => /stream/i.test(location.pathname + location.search);
// fora da página do jogo, a extensão espera o vídeo do jogo aparecer (caso o Boosteroid mude o endereço)
const WAIT = onBoost && AUTO && !streamURL();

/* ================= botões e padrões ================= */
// índice = botão do controle padrão (layout Xbox)
const FN = [['A'], ['B'], ['X'], ['Y'], ['LB'], ['RB'], ['LT'], ['RT'], ['View', 'view'], ['Menu', 'menu'],
  ['LTS'], ['RTS'], ['↑', 'up'], ['↓', 'down'], ['←', 'left'], ['→', 'right'], ['Guia', 'home'], ['Ocultar botões', 'home']];
const HIDE_BTN = 17;   // não é botão do controle: mostra/oculta os botões na tela (como no app)
const SV = b => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const TRI = r => `<svg viewBox="0 0 24 24"><path fill="#fff" transform="rotate(${r} 12 12)" d="M12 6.5l6.5 10h-13z"/></svg>`;
const ICON = {
  view: SV('<path d="M5 15V5.5h11V9"/><rect x="8" y="9" width="11" height="9" rx="1"/>'),
  menu: SV('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  home: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M6.5 6.5h11c2.2 0 3.7 1.4 4.1 3.6l1 5.6c.3 1.9-1.1 3.6-2.9 3.6-1 0-1.9-.5-2.5-1.3L16 16.3H8l-1.2 1.7c-.6.8-1.5 1.3-2.5 1.3-1.8 0-3.2-1.7-2.9-3.6l1-5.6C2.8 7.9 4.3 6.5 6.5 6.5z"/><path fill="#16171c" d="M6.6 9.6h1.6v1.6h1.6v1.6H8.2v1.6H6.6v-1.6H5v-1.6h1.6z"/><circle cx="16.2" cy="10.6" r="1.1" fill="#16171c"/><circle cx="18.2" cy="12.8" r="1.1" fill="#16171c"/></svg>',
  gear: SV('<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2.2" fill="#fff"/><circle cx="15" cy="12" r="2.2" fill="#fff"/><circle cx="8" cy="17" r="2.2" fill="#fff"/>'),
  up: TRI(0), right: TRI(90), down: TRI(180), left: TRI(270),
};
// ícones de jogo de tiro (desenhos próprios, estilo linha branca)
const FS = b => `<svg viewBox="0 0 24 24" fill="#fff">${b}</svg>`;
const BUL = x => `<path d="M${x} 5c1.2 1 1.7 2.3 1.7 3.7V18h-3.4V8.7c0-1.4.5-2.7 1.7-3.7z"/>`;
const GI = {
  tiro: ['Tiro', FS('<path d="M12 2.5c2.3 2 3.2 4.6 3.2 7.2V17H8.8V9.7c0-2.6.9-5.2 3.2-7.2z"/><rect x="8.3" y="18.2" width="7.4" height="3.3" rx=".6"/>')],
  mira: ['Mira', SV('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.3" fill="#fff" stroke="none"/>')],
  pular: ['Pular', SV('<path d="M6 12.5l6-6 6 6M6 19l6-6 6 6"/>')],
  agachar: ['Agachar', SV('<circle cx="13.5" cy="4.3" r="2.3" fill="#fff" stroke="none"/><path d="M12.8 7.8L9.5 13.5H15V20M9.5 13.5L8 19.5H4.5M11.8 9.8l4.6 2.2"/>')],
  correr: ['Correr', SV('<circle cx="15.5" cy="4" r="2.3" fill="#fff" stroke="none"/><path d="M14.3 7.6l-3.1 6 4 3v4.7M11.2 13.6l-2.6 3.6H5M13.7 9.1l3.4 2.4 2.6-1M13.7 9.1l-4 .5-1.6 2.6"/>')],
  recarregar: ['Recarregar', SV('<path d="M18.5 12a6.5 6.5 0 1 1-1.9-4.6"/><path d="M17.6 3.4v4.4h-4.4"/>')],
  trocar: ['Trocar arma', SV('<path d="M4 8.5h15M15.5 5L19 8.5 15.5 12M20 15.5H5M8.5 12L5 15.5 8.5 19"/>')],
  granada: ['Granada', '<svg viewBox="0 0 24 24"><circle cx="11" cy="14.6" r="6" fill="#fff"/><rect x="8.5" y="6.2" width="5" height="3.2" rx=".6" fill="#fff"/><path d="M13.4 6.6c1.5-2.6 4-3 5.6-1.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="19" cy="7.2" r="1.6" fill="none" stroke="#fff" stroke-width="1.6"/></svg>'],
  faca: ['Faca', FS('<path d="M20.5 3.5c.6 3.7-1.6 7.8-6.3 11.2l-2.9-2.9c3.4-4.7 6.3-7.5 9.2-8.3z"/><path d="M10.6 12.5l2.9 2.9-1.4 1.4-1-1-4.6 4.6a1.4 1.4 0 0 1-2-2l4.6-4.6-1-1z"/>')],
  ping: ['Marcar', SV('<path d="M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2" fill="#fff" stroke="none"/>')],
  modo: ['Modo de tiro', FS(BUL(6) + BUL(12) + BUL(18) + '<rect x="3.8" y="19" width="16.4" height="2" rx=".5"/>')],
  visao: ['Visão noturna', SV('<circle cx="8" cy="13" r="3.5"/><circle cx="16" cy="13" r="3.5"/><path d="M11.5 13h1M4.5 13H3M19.5 13H21M8 9.5V7h8v2.5"/>')],
  gadget1: ['Acessório 1', SV('<rect x="4" y="6" width="16" height="13" rx="1.5"/><path d="M12 9.5v6M9 12.5h6"/>')],
  gadget2: ['Acessório 2', FS('<path d="M20.6 6.3l-3 3-2.4-.5-.5-2.4 3-3a5 5 0 0 0-6.4 6.3l-7.2 7.2a1.8 1.8 0 0 0 2.5 2.5l7.2-7.2a5 5 0 0 0 6.8-5.9z"/>')],
  acelerar: ['Acelerar (pedal)', FS('<path d="M8.2 2.5h7.6a1.6 1.6 0 0 1 1.6 1.7l-1 15.6a1.6 1.6 0 0 1-1.6 1.5H9.2a1.6 1.6 0 0 1-1.6-1.5l-1-15.6a1.6 1.6 0 0 1 1.6-1.7z"/><path d="M9.4 6.5h5.2M9.6 10.2h4.8M9.8 13.9h4.4M10 17.6h4" stroke="#16171c" stroke-width="1.4" stroke-linecap="round"/>')],
  frear: ['Frear (pedal)', FS('<rect x="3.5" y="6.5" width="17" height="12" rx="2.2"/><path d="M6.5 10.5h11M6.5 14.5h11" stroke="#16171c" stroke-width="1.5" stroke-linecap="round"/>')],
  freiomao: ['Freio de mão', SV('<path d="M7.5 20.5l7.2-14"/><circle cx="16" cy="4.6" r="2.2" fill="#fff" stroke="none"/><path d="M4 20.5h9"/>')],
  nitro: ['Nitro', FS('<path d="M12 2c1 3.6 5.2 5.6 5.2 11.2a5.2 5.2 0 0 1-10.4 0c0-2.7 1.3-4.2 2.5-5.4.2 1.9 1 2.8 2.1 3.3C11 8 10.7 5.2 12 2z"/>')],
  volante: ['Volante', SV('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M3.6 10.6h6.2M14.2 10.6h6.2M12 14.2v6.3"/>')],
  carro: ['Carro / veículo', FS('<path d="M5.4 10l1.8-4.3A2 2 0 0 1 9 4.5h6a2 2 0 0 1 1.8 1.2l1.8 4.3a2 2 0 0 1 1.9 2v4.6a1 1 0 0 1-1 1h-.5v1.6a1 1 0 0 1-1 1h-1.6a1 1 0 0 1-1-1v-1.6H8.6v1.6a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-1.6h-.5a1 1 0 0 1-1-1V12a2 2 0 0 1 1.9-2z"/><path d="M7.6 10l1.3-3.3h6.2l1.3 3.3z" fill="#16171c"/><circle cx="7.3" cy="13.6" r="1.3" fill="#16171c"/><circle cx="16.7" cy="13.6" r="1.3" fill="#16171c"/>')],
  mao: ['Mão / interagir', SV('<path d="M8 12.5V5.6a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v7M14 10.8V5.6a1.5 1.5 0 0 1 3 0V14c0 4.2-2.6 7-6.6 7-2.6 0-4-1.2-5.5-3.5l-1.6-3.4a1.4 1.4 0 0 1 2.3-1.6L8 15"/>')],
  soco: ['Soco', '<svg viewBox="0 0 24 24"><path fill="#fff" d="M7 9.5a1.8 1.8 0 0 1 1.8-1.8h8.4a2.6 2.6 0 0 1 2.6 2.6v4.2a5 5 0 0 1-5 5h-3A4.9 4.9 0 0 1 7 14.6z"/><path d="M10.2 7.8v3.9M13.2 7.8v3.9M16.2 7.8v3.9M7.2 12.2h5.6" stroke="#16171c" stroke-width="1.2" stroke-linecap="round" fill="none"/><path d="M1.6 10h3M1 13h3.4M1.6 16h3" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>'],
  chute: ['Chute', FS('<path d="M6.5 2.5h5.5v9.3l6.4 2.1a2.6 2.6 0 0 1 1.8 2.5V19a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1v-3.6l2-3.6z"/><path d="M4.5 17h15.7" stroke="#16171c" stroke-width="1.3"/>')],
  espada: ['Espada', FS('<path d="M20.3 3.7l-1 4.7-8.7 8.7-2.7-2.7 8.7-8.7z"/><path d="M5.6 12.9l5.5 5.5-1.4 1.4-5.5-5.5z"/><path d="M7.4 17.4l-3.6 3.6-1-1 3.6-3.6z"/>')],
  arco: ['Arco e flecha', SV('<path d="M7.5 3c5.2 3.2 5.2 14.8 0 18"/><path d="M7.5 3v18" stroke-width="1.2"/><path d="M3 12h16.5M16.5 9l3 3-3 3M3 12l-1.2-2.2M3 12l-1.2 2.2"/>')],
  escudo: ['Escudo / bloquear', FS('<path d="M12 2.5l7.5 3v6c0 4.7-3.2 8.6-7.5 10-4.3-1.4-7.5-5.3-7.5-10v-6z"/>')],
  esquivar: ['Esquivar / rolar', SV('<path d="M4.5 6l6 6-6 6M12 6l6 6-6 6"/>')],
  habilidade: ['Habilidade / especial', FS('<path d="M13.6 2L5 13.6h6.1L10 22l9-12.1h-6.2z"/>')],
  cura: ['Cura / vida', FS('<path d="M12 20.6s-8.2-4.9-8.2-10.6A4.5 4.5 0 0 1 12 7.5a4.5 4.5 0 0 1 8.2 2.5c0 5.7-8.2 10.6-8.2 10.6z"/>')],
  mochila: ['Mochila / inventário', SV('<path d="M6.5 9a5.5 5.5 0 0 1 11 0v10.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M9.5 5a2.5 2.5 0 0 1 5 0M9.5 13.5h5v3.5h-5z"/>')],
  mapa: ['Mapa', SV('<path d="M3.5 6.5l5-2 7 2.5 5-2v13l-5 2-7-2.5-5 2z"/><path d="M8.5 4.5v13M15.5 7v13"/>')],
  entrar: ['Entrar / sair', SV('<path d="M13.5 3.5h5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-5"/><path d="M3.5 12h11M11 8l3.6 4-3.6 4"/>')],
  lanterna: ['Lanterna', SV('<path d="M8.5 3h7v4.5l-2 3V20a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9.5l-2-3z"/><path d="M8.5 7.5h7M12 13.5v2"/>')],
  olhar: ['Olhar / visão', SV('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3" fill="#fff" stroke="none"/>')],
  deitar: ['Deitar', SV('<circle cx="5" cy="11" r="2.3" fill="#fff" stroke="none"/><path d="M7.6 12.6h8.2l4.7 1.6M9.4 12.6l1.6 3.6h3.4"/><path d="M2.5 19h19" stroke-width="1.3"/>')],
  emote: ['Emote', SV('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.3c1.9 2.1 5.1 2.1 7 0"/><circle cx="9" cy="9.8" r="1.2" fill="#fff" stroke="none"/><circle cx="15" cy="9.8" r="1.2" fill="#fff" stroke="none"/>')],
  chat: ['Chat', SV('<path d="M4 5h16a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H10.2L5.5 20v-3.5H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>')],
  pausa: ['Pausa', FS('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>')],
};
// posições tiradas do layout do app (tela 2000×900): x = fração da largura, y = fração da altura, size = fração da menor dimensão
const Bt = (id, btn, x, y, size) => ({ id, base: id, type: 'button', btn, x, y, size });
const DEF = [
  Bt('lt', 6, .055, .0956, .116), Bt('lb', 4, .136, .0956, .116),
  Bt('view', 8, .424, .0956, .093), Object.assign(Bt('home', 17, .5, .0956, .093), { mig1: true }), Bt('menu', 9, .576, .0956, .093),
  Bt('rb', 5, .8425, .0956, .116), Bt('rt', 7, .9235, .0956, .116),
  { id: 'dpad', base: 'dpad', type: 'dpad', x: .0785, y: .552, size: .276 },
  { id: 'ls', base: 'ls', type: 'stick', stick: 0, x: .2165, y: .778, size: .333, knob: .348 },
  { id: 'rs', base: 'rs', type: 'stick', stick: 1, x: .803, y: .793, size: .291, knob: .398 },
  Bt('l3', 10, .078, .878, .116), Bt('r3', 11, .9215, .878, .116),
  Bt('y', 3, .9065, .442, .116), Bt('x', 2, .857, .553, .116), Bt('b', 1, .957, .553, .116), Bt('a', 0, .9065, .664, .116),
  { id: 'gear', base: 'gear', type: 'gear', x: .3, y: .0956, size: .085, opacity: .75 },
];
// modelos prontos (layout por jogo)
const TB = (id, btn, label, x, y, size, o) => Object.assign({ id, type: 'button', btn, label, x, y, size }, o || {});
const TPL = {
  // estilo dos HUDs de tiro para celular: analógico grande à esquerda, tiro dos dois lados,
  // e a metade direita da tela vira câmera (opção "Deslizar na tela vira a câmera", ligada junto com o modelo).
  // Botões no padrão do Battlefield 6 no controle de Xbox.
  'Battlefield 6 (estilo CoD)': [
    { id: 'ls', type: 'stick', stick: 0, smode: 'float', x: .16, y: .68, size: .52, knob: .28, opacity: .7, dz: .08 },
    TB('l3', 10, 'CORRER', .16, .3, .12, { icon: 'correr' }),
    TB('ltiro', 7, 'TIRO', .06, .4, .15, { icon: 'tiro', cam: true }),
    TB('lb', 4, 'PING', .06, .1, .11, { icon: 'ping' }),
    TB('ddown', 13, 'MODO', .14, .1, .1, { icon: 'modo' }),
    TB('dup', 12, 'VISÃO', .22, .1, .1, { icon: 'visao' }),
    { id: 'view', type: 'button', btn: 8, x: .42, y: .08, size: .085 },
    { id: 'gear', type: 'gear', x: .5, y: .08, size: .08, opacity: .75 },
    { id: 'menu', type: 'button', btn: 9, x: .58, y: .08, size: .085 },
    TB('g1', 14, 'GADG.1', .66, .2, .1, { icon: 'gadget1' }),
    TB('g2', 15, 'GADG.2', .74, .17, .1, { icon: 'gadget2' }),
    TB('gran', 5, 'GRANADA', .86, .25, .135, { icon: 'granada' }),
    TB('faca', 11, 'FACA', .955, .17, .1, { icon: 'faca' }),
    TB('mira', 6, 'MIRA', .93, .4, .14, { mode: 'toggle', icon: 'mira' }),
    TB('recarr', 2, 'RECARR.', .68, .42, .135, { icon: 'recarregar' }),
    TB('tiro', 7, 'TIRO', .8, .56, .19, { pass: true, cam: true, icon: 'tiro' }),
    TB('pular', 0, 'PULAR', .945, .64, .13, { icon: 'pular' }),
    TB('agachar', 1, 'AGACHAR', .87, .87, .145, { icon: 'agachar' }),
    TB('trocar', 3, 'TROCAR', .66, .86, .14, { icon: 'trocar' }),
  ],
};
const CDEF = { opacity: 1, delay: 0, mode: 'normal', turbo: 10, pass: false, hover: '', cam: false, bg: -1, bgc: '' };
// cores de fundo dos botões
const BGC = { preto: ['Preto', [0, 0, 0]], cinza: ['Cinza', [70, 72, 80]], branco: ['Branco', [255, 255, 255]], azul: ['Azul', [22, 44, 96]], vermelho: ['Vermelho', [120, 24, 28]], verde: ['Verde', [20, 84, 48]] };
const bgRGB = k => BGC[k] ? BGC[k][1] : (/^#[0-9a-f]{6}$/i.test(k) ? [1, 3, 5].map(i => parseInt(k.slice(i, i + 2), 16)) : [0, 0, 0]);
const KDEF = { smode: 'fixed', dz: .1, sens: 1, anti: 0, knob: .38 };
const SDEF = { enabled: true, visible: true, opacity: 1, scale: 1, haptics: true, rumble: true, screen: 'contain', tester: false,
  press: 'fill', vibms: 30, vibrel: false, slide: true, slop: .2,
  swipe: false, swArea: 'right', swSens: 1, swSensY: 1, swInvY: false, swAnti: .12, swCurve: 1, swSmooth: 20,
  camMode: 'auto', msSens: 1, bgOp: 0, bgColor: 'preto' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => 'c' + Math.random().toString(36).slice(2, 9);
const rd = v => Math.round(v * 1000) / 1000;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function norm(c0) {
  if (!c0 || typeof c0 !== 'object' || !['button', 'stick', 'dpad', 'gear'].includes(c0.type)) return null;
  const c = Object.assign({}, c0);
  for (const k in CDEF) if (typeof c[k] !== typeof CDEF[k]) c[k] = CDEF[k];
  if (c.type === 'stick') { for (const k in KDEF) if (typeof c[k] !== typeof KDEF[k]) c[k] = KDEF[k]; c.stick = c.stick === 1 ? 1 : 0; }
  if (c.type === 'button') c.btn = clamp(Math.round(+c.btn || 0), 0, HIDE_BTN);
  // layouts antigos: o botão de controle do topo passa a mostrar/ocultar os botões, como no app (uma vez só)
  if (c.base === 'home' && !c.mig1) { if (c.btn === 16) c.btn = HIDE_BTN; c.mig1 = true; }
  c.x = clamp(isFinite(+c.x) ? +c.x : .5, 0, 1); c.y = clamp(isFinite(+c.y) ? +c.y : .5, 0, 1);
  c.size = clamp(+c.size || .116, .03, .9); c.opacity = clamp(c.opacity, 0, 1);
  c.delay = clamp(c.delay, 0, 2000); c.turbo = clamp(c.turbo, 1, 30);
  if (!['normal', 'toggle', 'turbo'].includes(c.mode)) c.mode = 'normal';
  if (!['', 'over', 'hold'].includes(c.hover) || !['button', 'dpad'].includes(c.type)) c.hover = '';
  if (c.type === 'stick' && !['fixed', 'float', 'drag'].includes(c.smode)) c.smode = 'fixed';
  c.id = String(c.id || uid());
  if (typeof c.label !== 'string' || !c.label.trim()) delete c.label;
  if (!c.icon || !GI[c.icon]) delete c.icon;
  if (typeof c.img !== 'string' || !/^data:image\/(png|webp|jpeg);base64,/.test(c.img) || c.img.length > 400000) delete c.img;
  c.imgFill = !!c.imgFill;
  c.bg = clamp(c.bg, -1, 1); if (c.bgc && !BGC[c.bgc] && !/^#[0-9a-f]{6}$/i.test(c.bgc)) c.bgc = '';
  return c;
}
const defaults = () => DEF.map(norm);
function fixLayout(arr) {
  if (!Array.isArray(arr)) return null;
  const out = [], ids = new Set();
  for (const c0 of arr) { const c = norm(c0); if (!c) continue; while (ids.has(c.id)) c.id = uid(); ids.add(c.id); out.push(c); }
  if (!out.some(c => c.type === 'gear')) out.push(norm(DEF[DEF.length - 1]));
  return out;
}

/* ================= armazenamento ================= */
const KEY = 'bpad.v1';
let DB, S;
function load() {
  DB = { v: 1, s: Object.assign({}, SDEF), cur: 'Padrão', prof: { 'Padrão': defaults() } };
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (d && typeof d === 'object') {
    if (d.s) for (const k in SDEF) if (typeof d.s[k] === typeof SDEF[k]) DB.s[k] = d.s[k];
    if (d.s && d.s.haptics === false && d.s.vibms === undefined) DB.s.vibms = 0;
    if (d.prof && typeof d.prof === 'object') {
      const pr = {};
      for (const n of Object.keys(d.prof)) { const l = fixLayout(d.prof[n]); if (l) pr[n] = l; }
      if (Object.keys(pr).length) { DB.prof = pr; DB.cur = pr[d.cur] ? d.cur : Object.keys(pr)[0]; }
    }
  }
  S = DB.s;
}
let svT = 0;
function save() { clearTimeout(svT); svT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }, 250); }
const L = () => DB.prof[DB.cur];

/* ================= controle virtual (Gamepad API) ================= */
const NB = 17;
const holds = Array.from({ length: NB }, () => new Set());
const sticks = [new Map(), new Map()];
let dirty = true, snap = null, ts = 0, gpIndex = 0, connected = false, polls = 0, pps = 0;
const GP_ID = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const GPP = W.Gamepad && W.Gamepad.prototype, GBP = W.GamepadButton && W.GamepadButton.prototype;
const GHP = W.GamepadHapticActuator && W.GamepadHapticActuator.prototype;
const def = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true, writable: false });
const NavP = W.Navigator && W.Navigator.prototype;
const nativeGet = NavP && NavP.getGamepads;

const actuator = GHP ? Object.create(GHP) : {};
def(actuator, 'type', 'dual-rumble');
def(actuator, 'effects', ['dual-rumble']);
def(actuator, 'canPlayEffectType', t => t === 'dual-rumble');
def(actuator, 'playEffect', (type, p) => {
  p = p || {};
  const m = Math.max(+p.strongMagnitude || 0, +p.weakMagnitude || 0);
  if (S && S.rumble && m > .05 && navigator.vibrate) { try { navigator.vibrate(clamp(+p.duration || 100, 20, 1500)); } catch (e) {} }
  return Promise.resolve('complete');
});
def(actuator, 'reset', () => { try { navigator.vibrate && navigator.vibrate(0); } catch (e) {} return Promise.resolve('complete'); });

function stickVal(i) { let b = null; for (const v of sticks[i].values()) if (!b || v.t > b.t) b = v; return b || { x: 0, y: 0 }; }
function build() {
  const gp = GPP ? Object.create(GPP) : {};
  const buttons = [];
  for (let i = 0; i < NB; i++) {
    const on = holds[i].size > 0, b = GBP ? Object.create(GBP) : {};
    def(b, 'pressed', on); def(b, 'touched', on); def(b, 'value', on ? 1 : 0);
    buttons.push(b);
  }
  const l = stickVal(0), r = stickVal(1);
  def(gp, 'id', GP_ID); def(gp, 'index', gpIndex); def(gp, 'connected', connected); def(gp, 'mapping', 'standard');
  def(gp, 'timestamp', ts); def(gp, 'axes', Object.freeze([l.x, l.y, r.x, r.y])); def(gp, 'buttons', Object.freeze(buttons));
  def(gp, 'vibrationActuator', actuator); def(gp, 'hapticActuators', []);
  return gp;
}
function changed() { dirty = true; ts = performance.now(); }
function snapshot() { if (dirty || !snap) { snap = build(); dirty = false; } return snap; }
function realPads() { try { return nativeGet ? Array.from(nativeGet.call(navigator) || []) : []; } catch (e) { return []; } }
function getGamepads() {
  polls++;
  const real = realPads(), n = Math.max(4, real.length, gpIndex + 1), out = [];
  for (let i = 0; i < n; i++) out.push(real[i] || null);
  if (connected) {
    if (out[gpIndex]) { const f = out.indexOf(null); gpIndex = f >= 0 ? f : out.length; dirty = true; }
    out[gpIndex] = snapshot();
  }
  return out;
}
let patched = false;
function patch(on) {
  if (!NavP || on === patched) return;
  try { Object.defineProperty(NavP, 'getGamepads', { value: on ? getGamepads : nativeGet, writable: true, configurable: true }); patched = on; } catch (e) {}
}
const frameWins = new Set();
function fire(type, gp) {
  for (const w of [W, ...frameWins]) {
    try { const ev = new w.Event(type); def(ev, 'gamepad', gp || snapshot()); w.dispatchEvent(ev); } catch (e) {}
  }
}
// o jogo pode estar dentro de um iframe do mesmo site: o controle virtual vale lá também
function patchFrames() {
  for (const f of D.querySelectorAll('iframe')) {
    let w; try { w = f.contentWindow; if (!w || !w.Navigator || !w.document) continue; } catch (e) { continue; }
    try {
      if (w.__bpadP) continue;
      Object.defineProperty(w.Navigator.prototype, 'getGamepads', { value: function () { return getGamepads(); }, writable: true, configurable: true });
      w.__bpadP = 1; frameWins.add(w);
      if (connected) { const ev = new w.Event('gamepadconnected'); def(ev, 'gamepad', snapshot()); w.dispatchEvent(ev); }
    } catch (e) {}
  }
  for (const w of frameWins) { try { if (w.closed) frameWins.delete(w); } catch (e) { frameWins.delete(w); } }
}
function pickIndex() { const r = realPads(); let i = 0; while (r[i]) i++; gpIndex = i; }
function connect(silent) { if (!connected) { pickIndex(); connected = true; changed(); } if (!silent) fire('gamepadconnected'); }
function disconnect() { if (!connected) return; releaseAll(); connected = false; changed(); fire('gamepaddisconnected', snapshot()); }

const later = (d, f) => d > 0 ? setTimeout(f, d) : f();
function hold(b, tok, on) {
  const s = holds[b]; if (!s) return;
  if (on && !s.has(tok)) { s.add(tok); changed(); } else if (!on && s.has(tok)) { s.delete(tok); changed(); }
}
function setStick(i, tok, x, y) {
  const m = sticks[i];
  if (x === null) { if (m.delete(tok)) changed(); return; }
  const p = m.get(tok);
  if (!p || p.x !== x || p.y !== y) { m.set(tok, { x, y, t: p ? p.t : performance.now() }); changed(); }
}
let latch = {};
const touchN = {};
function releaseAll() {
  act.forEach((r, id) => { if (r.k === 'play') { r.items.forEach(i => { try { i.up(); } catch (e) {} }); if (r.hov) r.hov.forEach(h => { try { h.up(); } catch (e) {} }); act.delete(id); } });
  extT.forEach(r => r.hov.forEach(h => { try { h.up(); } catch (e) {} })); extT.clear();
  holds.forEach(s => s.clear()); sticks.forEach(m => m.clear()); latch = {}; drags.clear();
  for (const k in touchN) delete touchN[k];
  changed(); if (layerEl) render();
}
function shape(vx, vy, c, noDz) {
  const m = Math.hypot(vx, vy); if (m < 1e-6) return [0, 0];
  const dz = noDz ? 0 : c.dz;
  let o = m <= dz ? 0 : (m - dz) / (1 - dz);
  if (o > 0) { o = Math.min(1, o * c.sens); o = c.anti + (1 - c.anti) * o; }
  return [rd(vx / m * o), rd(vy / m * o)];
}

/* ================= interface ================= */
let hasHover = false, bgTarget = null, numTarget = null;
let host = null, root, layerEl, panelEl, barEl, dlgEl, testerEl, toastEl;
let geoms = [], els = new Map(), edit = false, sel = null, pmode = null, hist = [];
const minDim = () => Math.min(W.innerWidth, W.innerHeight);
const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.layer,.ui{font-family:Roboto,"Segoe UI",system-ui,-apple-system,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.layer{position:fixed;inset:0;pointer-events:none}
.layer.edit{pointer-events:auto;touch-action:none;background-color:rgba(0,0,0,.38);background-image:linear-gradient(rgba(255,255,255,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.07) 1px,transparent 1px);background-size:5% 10%}
.layer.hide .c:not(.gear):not(.keep){display:none}
.swp{position:absolute;top:0;bottom:0;pointer-events:auto;touch-action:none}
.edit .swp{background:rgba(139,123,255,.12);border:1.5px dashed rgba(139,123,255,.7);color:rgba(255,255,255,.7);font-size:13px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px}
.c{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;color:#fff;display:flex;align-items:center;justify-content:center}
.ring{border:var(--bw) solid rgba(255,255,255,.6)}
.btn,.gear,.stick{background-color:var(--bg,transparent)}
.bgc{fill:var(--bg,transparent)}
.lt .t{color:#15161c;text-shadow:none}.lt.btn svg{filter:invert(1)}.lt .knob .t{color:#15161c}
.t{font-weight:500;line-height:1;text-shadow:0 0 2px rgba(0,0,0,.35);white-space:nowrap}
.c svg{display:block;filter:drop-shadow(0 0 1.5px rgba(0,0,0,.5))}
.c::before{content:"";position:absolute;inset:calc(var(--sl,0px) * -1);border-radius:50%}
.btn,.gear{transition:background-color .15s,transform .12s}
.btn.on,.gear.on{transition:none}
.t{transition:color .15s}
.knob{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;will-change:transform;transition:background-color .15s}
.pf .btn.on,.pf .gear.on{background-image:linear-gradient(rgba(255,255,255,.6),rgba(255,255,255,.6));border-color:transparent;transform:scale(.92)}
.pf .btn.lt.on{background-image:linear-gradient(rgba(0,0,0,.32),rgba(0,0,0,.32))}
.pg .btn.on,.pg .gear.on{background-image:linear-gradient(rgba(255,255,255,.34),rgba(255,255,255,.34));box-shadow:0 0 14px 2px rgba(255,255,255,.65)}
.ps .btn.on,.ps .gear.on{background-image:linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,.3));transform:scale(.86)}
.dpad svg{width:100%;height:100%;overflow:visible}
.st{fill:none;stroke:rgba(255,255,255,.6);stroke-width:var(--bw);vector-effect:non-scaling-stroke}
.h{fill:#fff;opacity:0;transition:opacity .15s}.h.on{opacity:.36;transition:none}.pf .h.on{opacity:.15}
.ar{fill:rgba(255,255,255,.8)}
.edit .c{outline:1.5px dashed rgba(255,255,255,.55);outline-offset:3px}
.edit .c.sel{outline:2.5px solid #8b7bff;background:rgba(139,123,255,.18)}
.ui{position:fixed;pointer-events:auto;color:#eef0ff;font-size:14px;line-height:1.35}
.panel{top:8px;bottom:8px;width:min(360px,54vw);background:rgb(17,18,26);border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.55);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding:0 14px 14px}
.panel.r{right:8px}.panel.l{left:8px}
.ph{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 0 10px;background:rgb(17,18,26);font-weight:600;font-size:16px}
.x{flex:none;width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:rgba(255,255,255,.09)}
.x svg{width:16px;height:16px}
.row{padding:9px 0;border-top:1px solid rgba(255,255,255,.08)}
.lab{display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;color:#c4c7de}
.lab b{color:#fff;font-weight:600}
.sl{position:relative;height:34px;touch-action:pan-y}
.tr{position:absolute;left:11px;right:11px;top:15px;height:4px;border-radius:2px;background:rgba(255,255,255,.16)}
.fi{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:#8b7bff}
.th{position:absolute;top:6px;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.45)}
.seg{display:flex;flex-wrap:wrap;background:rgba(255,255,255,.08);border-radius:10px;padding:3px;gap:3px}
.seg span{flex:1 1 0;text-align:center;padding:10px 4px;border-radius:8px;font-size:13px}
.seg span.on,.chip.on{background:#8b7bff;color:#fff}
.tg{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:40px}
.sw{flex:none;width:46px;height:28px;border-radius:14px;background:rgba(255,255,255,.2);position:relative}
.sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:left .15s}
.tg.on .sw{background:#8b7bff}.tg.on .sw::after{left:21px}
.bt{display:flex;align-items:center;justify-content:center;min-height:44px;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,.1);color:#fff;font-weight:500;text-align:center}
.bt:active,.chip:active,.seg span:active{filter:brightness(1.35)}
.bt.pri{background:#8b7bff}.bt.dan{background:rgba(255,90,90,.16);color:#ffa4a4}
.bts{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:6px}
.ig .chip svg{width:22px;height:22px}
.num{text-decoration:underline dotted rgba(255,255,255,.6);text-underline-offset:4px;padding:8px 0 8px 16px;margin:-8px 0}
.sw2{display:inline-block;width:14px;height:14px;border-radius:50%;margin-right:5px;border:1px solid rgba(255,255,255,.5);flex:none}
.chip{min-height:40px;display:flex;align-items:center;justify-content:center;border-radius:9px;background:rgba(255,255,255,.09);font-size:13px;text-align:center;padding:4px}
.hint{font-size:12px;color:#9fa2bf;margin-top:6px}
.bar{top:21%;display:flex;gap:6px;padding:6px;background:rgba(17,18,26,.94);border-radius:14px;transform:translateX(-50%);box-shadow:0 6px 24px rgba(0,0,0,.5)}
.bar .bt{min-height:40px;padding:6px 14px}
.dlg{inset:0;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:12px}
.box{width:min(460px,94vw);max-height:94vh;overflow:auto;background:#17181f;border-radius:16px;padding:16px;touch-action:pan-y;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.box h3{margin:0 0 8px;font-size:17px}.box p{margin:0 0 12px;color:#c4c7de}
.in{display:block;width:100%;font:16px system-ui,sans-serif;background:#0d0e13;color:#fff;border:1px solid #3a3c4c;border-radius:10px;padding:10px;margin:0 0 12px;-webkit-user-select:text;user-select:text}
textarea.in{height:130px;font:12px/1.4 ui-monospace,monospace;resize:vertical}
.tester{left:50%;top:15%;transform:translateX(-50%);pointer-events:none;background:rgba(0,0,0,.62);font:12px/1.45 ui-monospace,monospace;padding:6px 10px;border-radius:8px;white-space:pre}
.toast{left:50%;bottom:7%;transform:translateX(-50%);pointer-events:none;background:rgba(17,18,26,.94);padding:10px 14px;border-radius:10px;max-width:80vw;text-align:center;transition:opacity .25s}
[hidden]{display:none!important}
`;
const XSVG = '<svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';

function mount() {
  if (host) return;
  host = D.createElement('bpad-overlay');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important';
  root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${CSS}</style><div class="layer"></div><div class="tester ui" hidden></div><div class="bar ui" hidden></div><div class="panel ui" hidden></div><div class="dlg ui" data-a="dlgclose" hidden></div><div class="toast ui" hidden></div>`;
  [layerEl, testerEl, barEl, panelEl, dlgEl, toastEl] = ['.layer', '.tester', '.bar', '.panel', '.dlg', '.toast'].map(s => root.querySelector(s));
  barEl.innerHTML = [['Concluir', 'done', 'pri'], ['Adicionar', 'add'], ['Desfazer', 'undo'], ['Ajustes', 'global']].map(b => btn(...b)).join('');
  placeHost();
}
function placeHost() {
  if (!host) return;
  const f = D.fullscreenElement || D.webkitFullscreenElement;
  const want = f && !/^(VIDEO|CANVAS|IFRAME|IMG)$/.test(f.tagName) ? f : D.documentElement;
  if (!want.contains(host) || (want === D.documentElement && host.parentNode !== want)) want.appendChild(host);
}

function labelHTML(c, d) {
  if (c.type === 'gear') return ICON.gear;
  if (c.img) return '<canvas class="im"></canvas>';
  if (c.icon) return GI[c.icon][1];
  const f = FN[c.btn], t = c.label || (f[1] ? '' : f[0]);
  if (!t && f[1]) return ICON[f[1]];
  const fs = Math.max(8, d * (t.length <= 2 ? .3 : t.length === 3 ? .26 : Math.min(.24, 1.12 / t.length)));
  return `<span class="t" style="font-size:${fs}px">${esc(t)}</span>`;
}
function dpadSVG() {
  const w = 15, e = 47, c = 50;
  const P = [[c - w, c - e], [c + w, c - e], [c + w, c - w], [c + e, c - w], [c + e, c + w], [c + w, c + w], [c + w, c + e], [c - w, c + e], [c - w, c + w], [c - e, c + w], [c - e, c - w], [c - w, c - w]];
  return `<svg viewBox="0 0 100 100"><circle class="bgc" cx="50" cy="50" r="49"/><circle class="st" cx="50" cy="50" r="49"/><rect class="h u" x="35" y="3" width="30" height="32"/><rect class="h d" x="35" y="65" width="30" height="32"/><rect class="h l" x="3" y="35" width="32" height="30"/><rect class="h r" x="65" y="35" width="32" height="30"/><path class="st" d="M${P.map(p => p.join(' ')).join('L')}Z"/><path class="ar u" d="M50 13l6 9H44z"/><path class="ar d" d="M50 87l6-9H44z"/><path class="ar l" d="M13 50l9-6v12z"/><path class="ar r" d="M87 50l-9-6v12z"/></svg>`;
}
function render() {
  if (!layerEl) return;
  const Wd = W.innerWidth, Ht = W.innerHeight, m = minDim();
  layerEl.textContent = ''; geoms = []; els.clear();
  layerEl.classList.toggle('edit', edit);
  const hide = !edit && (!S.visible || !S.enabled);
  layerEl.classList.toggle('hide', hide);
  layerEl.classList.remove('pf', 'pg', 'ps'); layerEl.classList.add('p' + (S.press || 'f')[0]);
  if (S.swipe && S.enabled && (S.visible || edit)) {
    const sw = D.createElement('div'); sw.className = 'swp';
    sw.style.cssText = S.swArea === 'all' ? 'left:0;width:100%' : 'left:50%;width:50%';
    if (edit) sw.textContent = 'Área de deslize da câmera';
    layerEl.appendChild(sw);
  }
  L().forEach((c, z) => {
    const d = c.size * m * (c.type === 'gear' ? 1 : S.scale);
    const bw = Math.max(1, d * .01);
    const el = D.createElement('div');
    el.className = 'c ' + (c.type === 'button' ? 'btn ring' : c.type === 'gear' ? 'gear ring' : c.type === 'stick' ? 'stick ring' : 'dpad');
    el.dataset.id = c.id;
    let op = c.opacity * (c.type === 'gear' ? 1 : S.opacity);
    if (edit) op = Math.max(.4, op);
    const bo = c.bg >= 0 ? c.bg : S.bgOp, bcol = bgRGB(c.bgc || S.bgColor);
    el.style.cssText = `width:${d}px;height:${d}px;--bw:${bw}px;opacity:${op};--sl:${edit ? 0 : d / 2 * S.slop}px;--bg:rgba(${bcol.join(',')},${c.type === 'gear' ? 0 : bo})`;
    if (bo >= .45 && c.type !== 'gear' && bcol[0] * .3 + bcol[1] * .59 + bcol[2] * .11 > 160) el.classList.add('lt');
    const keep = c.type === 'gear' || (c.type === 'button' && c.btn === HIDE_BTN);
    if (keep) el.classList.add('keep');
    const g = { c, el, cx: c.x * Wd, cy: c.y * Ht, r: d / 2, z, hidden: hide && !keep };
    if (c.type === 'button' || c.type === 'gear') {
      el.innerHTML = labelHTML(c, d);
      const s = el.querySelector('svg'); if (s) { s.style.width = s.style.height = (d * (c.icon ? .54 : .46)) + 'px'; }
      const cv = el.querySelector('canvas'); if (cv) drawImg(cv, c, d - 2 * bw);
    } else if (c.type === 'dpad') el.innerHTML = dpadSVG();
    else {
      const k = d * c.knob;
      const kn = D.createElement('div'); kn.className = 'knob ring';
      kn.style.cssText = `width:${k}px;height:${k}px;left:${(d - k) / 2}px;top:${(d - k) / 2}px`;
      kn.innerHTML = `<span class="t" style="font-size:${k * .3}px">${c.stick ? 'RS' : 'LS'}</span>`;
      el.appendChild(kn); g.knob = kn;
    }
    place(g, g.cx, g.cy);
    if (c.id === sel && edit) el.classList.add('sel');
    layerEl.appendChild(el); geoms.push(g); els.set(c.id, g); vis(c.id);
  });
  hasHover = !edit && geoms.some(g => g.c.hover && !g.hidden);
  placeUI();
}
// imagens do usuário: desenhadas num canvas a partir dos bytes guardados (sem carregar URL, então nenhuma regra do site bloqueia)
const bmCache = new Map();
function getBitmap(u) {
  let p = bmCache.get(u);
  if (!p) {
    try {
      const [h, b] = u.split(','), bin = atob(b), a = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      p = createImageBitmap(new Blob([a], { type: (h.match(/data:([^;]+)/) || [])[1] || 'image/png' })).catch(() => null);
    } catch (e) { p = Promise.resolve(null); }
    bmCache.set(u, p);
  }
  return p;
}
function drawImg(cv, c, d) {
  const px = Math.max(8, Math.round(d * (W.devicePixelRatio || 1)));
  cv.width = cv.height = px; cv.style.cssText = `width:${d}px;height:${d}px;border-radius:50%;display:block`;
  getBitmap(c.img).then(bm => {
    if (!bm) return;
    const x = cv.getContext('2d'), fit = c.imgFill ? Math.max : Math.min, box = c.imgFill ? px : px * .64;
    const k = fit(box / bm.width, box / bm.height), w = bm.width * k, h = bm.height * k;
    x.clearRect(0, 0, px, px); x.save(); x.beginPath(); x.arc(px / 2, px / 2, px / 2, 0, 7); x.clip();
    x.drawImage(bm, (px - w) / 2, (px - h) / 2, w, h); x.restore();
  });
}
function pickImage() {
  const id = sel; if (!id) return;
  const inp = D.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;opacity:0';
  D.documentElement.appendChild(inp);
  setTimeout(() => inp.remove(), 120000);
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
    try {
      const bm = await createImageBitmap(f), k = Math.min(1, 220 / Math.max(bm.width, bm.height));
      const w = Math.max(1, Math.round(bm.width * k)), h = Math.max(1, Math.round(bm.height * k));
      const cv = D.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bm, 0, 0, w, h);
      let u = cv.toDataURL('image/webp', .9); if (!/^data:image\/webp/.test(u)) u = cv.toDataURL('image/png');
      const c = L().find(x => x.id === id); if (!c) return;
      pushHist(); c.img = u; delete c.icon; render(); save(); if (pmode === 'c' && sel === id) openPanel('c'); toast('Imagem aplicada.');
    } catch (e) { toast('Não consegui abrir essa imagem.'); }
  });
  inp.click();
}
function place(g, cx, cy) { g.el.style.left = (cx - g.r) + 'px'; g.el.style.top = (cy - g.r) + 'px'; }
function vis(id) { const g = els.get(id); if (g) g.el.classList.toggle('on', (touchN[id] || 0) > 0 || !!latch[id]); }
function pressVis(id, d) { touchN[id] = Math.max(0, (touchN[id] || 0) + d); vis(id); }
function setKnob(g, ox, oy) { if (g.knob) g.knob.style.transform = ox || oy ? `translate(${ox}px,${oy}px)` : ''; }
function buzz(rel) {
  const ms = rel ? (S.vibrel ? Math.min(14, S.vibms) : 0) : S.vibms;
  if (ms > 0 && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
}
let toastT = 0;
function toast(t) { if (!toastEl) return; toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2600); }

/* ---------- entrada: quem foi tocado ---------- */
function hitsAt(x, y) {
  const out = [];
  for (let i = geoms.length - 1; i >= 0; i--) { const g = geoms[i]; if (!g.hidden && Math.hypot(x - g.cx, y - g.cy) <= g.r + 3) out.push(g); }
  if (!out.length && !edit && S.slop > 0) {
    let best = null, bd = Infinity;
    for (const g of geoms) { if (g.hidden) continue; const d = Math.hypot(x - g.cx, y - g.cy) / g.r; if (d <= 1 + S.slop && d < bd) { bd = d; best = g; } }
    if (best) out.push(best);
  }
  return out;
}
// ---------- motor de câmera por deslize ----------
// A velocidade do dedo, medida nos últimos ~40 ms do toque, vira inclinação do analógico direito.
// - sem "dívida": se o dedo for mais rápido que o giro máximo do jogo, o analógico fica no máximo
//   e o excesso é descartado (nada continua girando depois);
// - dedo parado: a câmera para em ~40 ms; dedo solto: para na hora;
// - a medição usa a posição do dedo no tempo (não quadro a quadro), então não engasga quando
//   os eventos de toque e os quadros da tela não estão sincronizados.
const drags = new Set();
let ticking = false;
function camCfg(s) {
  return s.sw ? { sens: S.swSens, anti: S.swAnti, curve: S.swCurve, win: Math.max(16, S.swSmooth * 2) }
    : { sens: s.g.c.sens, anti: s.g.c.anti, curve: 1, win: 40 };
}
function posAt(q, t) {
  if (t <= q[0].t) return q[0];
  for (let i = q.length - 1; i > 0; i--) {
    const a = q[i - 1], b = q[i];
    if (t >= a.t) {
      if (t >= b.t) return b;
      const f = (t - a.t) / Math.max(1e-3, b.t - a.t);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return q[0];
}
function tick() {
  if (!drags.size) { ticking = false; return; }
  const now = performance.now(), m = minDim();
  for (const s of drags) {
    const k = camCfg(s), V = 1.5 * m / k.sens, q = s.q;   // V: px/s do dedo que valem o analógico no máximo
    while (q.length > 2 && q[1].t < now - k.win - 120) q.shift();
    // velocidade na janela que termina no último toque recebido; sem toque novo há 50 ms = dedo parado
    const b = q[q.length - 1];
    let dx = 0, dy = 0;
    if (now - b.t <= 50 && q.length > 1) {
      const span = Math.max(16, Math.min(k.win, b.t - s.t0)), a = posAt(q, b.t - span), w = span / 1000;
      dx = (b.x - a.x) / w / V; dy = (b.y - a.y) / w / V;
    }
    const om = Math.hypot(dx, dy);
    let vx = 0, vy = 0;
    if (om > .004 && isFinite(om)) {
      const n = Math.min(1, om);
      let o = Math.pow(n, 1 / k.curve);       // desfaz a curva de resposta do jogo
      o = k.anti + (1 - k.anti) * o;          // pula a zona morta do jogo
      vx = rd(dx / om * o); vy = rd(dy / om * o);
    }
    setStick(s.i, s.tok, vx, vy);
    if (s.g) { const mx = s.g.r * .7; setKnob(s.g, vx * mx, vy * mx); }
  }
  requestAnimationFrame(tick);
}
function engageDrag(g, i, tok, x, y, sw) {
  const t0 = performance.now(), s = { i, tok, g, sw, t0, q: [{ t: t0, x, y }], ly: y, vy: y };
  drags.add(s);
  if (!ticking) { ticking = true; requestAnimationFrame(tick); }
  return {
    g,
    move(x, y) {
      const fy = sw ? S.swSensY * (S.swInvY ? -1 : 1) : 1;
      s.vy += (y - s.ly) * fy; s.ly = y;
      s.q.push({ t: performance.now(), x, y: s.vy });
      if (s.q.length > 120) s.q.splice(0, s.q.length - 120);
    },
    up() { drags.delete(s); setStick(i, tok, null); if (g) setKnob(g, 0, 0); },
  };
}
const inSwipe = x => S.swipe && S.enabled && (S.swArea === 'all' || x >= W.innerWidth / 2);
// ---------- câmera como mouse ----------
// O cliente do Boosteroid manda o movimento do mouse ao servidor como deslocamento (offsetX/offsetY)
// quando o jogo captura o mouse (como numa partida de tiro). Usamos as mesmas funções internas dele:
// a câmera gira exatamente o quanto o dedo andou e para junto com o dedo, como num jogo de celular.
// (Eventos de mouse simulados não serviriam: no celular o cliente os ignora sem "pointer lock".)
function bst() {
  try {
    if (typeof EventHandler === 'undefined' || typeof CursorHandler === 'undefined' || typeof CursorModeManager === 'undefined') return null;
    if (typeof EventHandler.sendRttEvent !== 'function' || typeof CursorHandler.buildMouseMoveData !== 'function') return null;
    return { EH: EventHandler, CH: CursorHandler, CM: CursorModeManager };
  } catch (e) { return null; }
}
const bstRelative = b => !!b && b.CM.transportMode === 'relative';
function useMouse() {
  if (S.camMode === 'stick') return false;
  const b = bst(); if (!b) return false;
  return S.camMode === 'mouse' || bstRelative(b);
}
function engageMouse(x, y) {
  const b = bst();
  try { if (!b.EH.isKeyboardAndMouseInitialized && typeof b.EH.initKeyboardAndMouse === 'function') b.EH.initKeyboardAndMouse(); } catch (e) {}
  let lx = x, ly = y, ax = 0, ay = 0, raf = 0;
  const flush = () => {
    raf = 0; if (!ax && !ay) return;
    let m = null; try { m = b.EH.getVideoSurfaceMetrics ? b.EH.getVideoSurfaceMetrics() : null; } catch (e) {}
    const k = ((m && m.movementScaleX) || W.devicePixelRatio || 1) * S.msSens;
    const mx = ax * k, my = ay * k * S.swSensY * (S.swInvY ? -1 : 1); ax = ay = 0;
    try {
      const p = { type: 'mouse', movementX: mx, movementY: my, surfaceWidth: m && m.surfaceWidth, surfaceHeight: m && m.surfaceHeight, syncLocalPosition: true };
      if (!bstRelative(b) && b.CM.cursorPosition && m && m.surfaceWidth) {   // menus: o dedo move o cursor como um touchpad
        p.X = clamp(b.CM.cursorPosition.X + mx / m.surfaceWidth, 0, 1); p.Y = clamp(b.CM.cursorPosition.Y + my / m.surfaceHeight, 0, 1);
      }
      const d = b.CH.buildMouseMoveData(p);
      d.offsetX = Math.round(d.offsetX || 0); d.offsetY = Math.round(d.offsetY || 0);
      b.EH.sendRttEvent(d); mouseSent++;
    } catch (e) {}
  };
  return {
    g: null,
    move(x, y) { ax += x - lx; ay += y - ly; lx = x; ly = y; if (!raf) raf = requestAnimationFrame(flush); },
    up() { if (raf) cancelAnimationFrame(raf); flush(); },
  };
}
let mouseSent = 0;
const engageSwipe = (pid, x, y) => useMouse() ? engageMouse(x, y) : engageDrag(null, 1, 'SW:' + pid, x, y, true);
function engage(g, pid, x, y) {
  const c = g.c, tok = c.id + ':' + pid, d = +c.delay || 0, id = c.id;
  pressVis(id, 1);
  if (c.type === 'button') {
    const b = c.btn; buzz();
    if (b === HIDE_BTN) {   // mostra/oculta os botões; escondidos, os toques vão direto para o jogo
      if (!edit) { S.visible = !S.visible; save(); render(); }
      return { move() {}, up() { pressVis(id, -1); } };
    }
    if (c.mode === 'toggle') {
      later(d, () => { latch[id] = !latch[id]; hold(b, 'L:' + id, latch[id]); vis(id); });
      return { move() {}, up() { pressVis(id, -1); } };
    }
    if (c.mode === 'turbo') {
      let iv = 0, st = false; const per = Math.max(16, 500 / (c.turbo || 10));
      later(d, () => { st = true; hold(b, tok, true); iv = setInterval(() => { st = !st; hold(b, tok, st); }, per); });
      return { move() {}, up() { pressVis(id, -1); later(d, () => { clearInterval(iv); hold(b, tok, false); }); } };
    }
    later(d, () => hold(b, tok, true));
    return { move() {}, up() { pressVis(id, -1); buzz(true); later(d, () => hold(b, tok, false)); } };
  }
  if (c.type === 'dpad') {
    let cur = 0;
    const diff = (a, b) => { let v = Math.abs(a - b) % 360; return v > 180 ? 360 - v : v; };
    const dirs = (x, y) => {
      const dx = x - g.cx, dy = y - g.cy; if (Math.hypot(dx, dy) < g.r * .2) return 0;
      const a = Math.atan2(dy, dx) * 180 / Math.PI;
      return (diff(a, -90) < 60 ? 1 : 0) | (diff(a, 90) < 60 ? 2 : 0) | (diff(a, 180) < 60 ? 4 : 0) | (diff(a, 0) < 60 ? 8 : 0);
    };
    const apply = m => {
      if (m === cur) return; cur = m; if (m) buzz();
      ['u', 'd', 'l', 'r'].forEach((k, i) => g.el.querySelectorAll('.' + k).forEach(e => e.classList.toggle('on', !!(m & (1 << i)))));
      later(d, () => { for (let i = 0; i < 4; i++) hold(12 + i, tok, !!(m & (1 << i))); });
    };
    apply(dirs(x, y));
    return { move: (x, y) => apply(dirs(x, y)), up() { if (cur) buzz(true); apply(0); pressVis(id, -1); } };
  }
  // analógico
  const i = c.stick, maxD = g.r * .78;
  if (c.smode === 'drag') {
    const h = engageDrag(g, i, tok, x, y, false);
    return { move: h.move, up() { h.up(); pressVis(id, -1); } };
  }
  // o analógico conta o movimento a partir de onde o dedo encostou (a bolinha não pula para o dedo);
  // no modo Flutuante o círculo também vai para onde o dedo encostou
  const cx = x, cy = y;
  if (c.smode === 'float') place(g, x, y);
  const upd = (x, y) => {
    let dx = x - cx, dy = y - cy; const m = Math.hypot(dx, dy);
    if (m > maxD) { dx *= maxD / m; dy *= maxD / m; }
    setKnob(g, dx, dy);
    const [vx, vy] = shape(dx / maxD, dy / maxD, c);
    setStick(i, tok, vx, vy);
  };
  upd(x, y);
  return { move: upd, up() { setStick(i, tok, null); setKnob(g, 0, 0); if (c.smode === 'float') place(g, g.cx, g.cy); pressVis(id, -1); } };
}

/* ---------- eventos (capturados antes da página) ---------- */
const act = new Map();
let firstTouch = false;
function pathOf(e) { if (!host) return null; const p = e.composedPath ? e.composedPath() : []; return p.indexOf(host) >= 0 ? p : null; }
function find(p, sel) { for (const n of p) { if (n === host || n === root) return null; if (n.nodeType === 1 && n.matches(sel)) return n; } return null; }
function onDown(e) {
  const p = pathOf(e); if (!p) return;
  e.stopImmediatePropagation();
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const id = e.pointerId, x = e.clientX, y = e.clientY;
  if (find(p, '.ui')) {
    const s = find(p, '.sl');
    // a barra só mexe quando o dedo anda para os lados; para cima/baixo o painel rola normalmente
    if (s) { act.set(id, { k: 'sl', el: s, x, y, on: false }); return; }
    act.set(id, { k: 'ui', p, x, y }); return;
  }
  if (edit) {
    const h = hitsAt(x, y)[0];
    if (!h) { act.set(id, { k: 'bg', x, y }); return; }
    sel = h.c.id; markSel();
    act.set(id, { k: 'drag', g: h, ox: x - h.cx, oy: y - h.cy, x, y, moved: false });
    return;
  }
  let hits = hitsAt(x, y);
  if (!hits.length && find(p, '.swp')) {
    if (!firstTouch && connected) { firstTouch = true; fire('gamepadconnected'); }
    act.set(id, { k: 'play', items: [engageSwipe(id, x, y)] }); return;
  }
  if (!hits.length) { const ce = find(p, '.c'); const g = ce && els.get(ce.dataset.id); if (!g || g.hidden) return; hits = [g]; }
  if (hits[0].c.type === 'gear') { act.set(id, { k: 'gear', x, y, gid: hits[0].c.id }); pressVis(hits[0].c.id, 1); return; }
  hits = hits.filter(g => g.c.type !== 'gear');
  const chain = [hits[0]];
  for (let i = 0; i < hits.length - 1 && hits[i].c.pass; i++) chain.push(hits[i + 1]);
  if (!firstTouch && connected) { firstTouch = true; fire('gamepadconnected'); }
  const items = chain.map(g => Object.assign(engage(g, id, x, y), { g }));
  // botão com "acionar o que estiver embaixo" e nada embaixo: o dedo também vira a câmera
  // "girar a câmera enquanto segura" (ou "acionar o que estiver embaixo" sobre a área de deslize): o mesmo dedo mira
  if (chain.some(g => g.c.cam) || (chain[chain.length - 1].c.pass && inSwipe(x))) items.push(engageSwipe(id, x, y));
  act.set(id, { k: 'play', items });
}
// "ativar ao passar o dedo": qualquer dedo (mesmo um que está no analógico, na câmera
// ou que começou fora dos controles) aperta o botão enquanto passa por cima dele
function hoverUpd(r, pid, x, y) {
  if (!hasHover && !r.hov) return;
  const hv = r.hov || (r.hov = new Map()), now = new Set();
  if (hasHover) for (const g of geoms) {
    if (!g.c.hover || g.hidden || r.items.some(it => it.g === g)) continue;
    if (Math.hypot(x - g.cx, y - g.cy) <= g.r + 2) now.add(g);
  }
  for (const g of now) { const h = hv.get(g); if (h) h.move(x, y); else hv.set(g, engage(g, pid, x, y)); }
  for (const [g, h] of hv) if (!now.has(g) && g.c.hover !== 'hold') { h.up(); hv.delete(g); }
}
function onMove(e) {
  const r = act.get(e.pointerId);
  const x = e.clientX, y = e.clientY;
  if (!r) { if (pathOf(e)) e.stopImmediatePropagation(); return; }
  e.stopImmediatePropagation();
  if (r.k === 'play') {
    if (S.slide && r.items.length === 1 && r.items[0].g && r.items[0].g.c.type === 'button') {
      const g0 = r.items[0].g;
      if (Math.hypot(x - g0.cx, y - g0.cy) > g0.r * (1 + S.slop)) {
        const n = hitsAt(x, y).find(g => g.c.type === 'button' && g !== g0);
        if (n) {
          r.items[0].up();
          const h = r.hov && r.hov.get(n);
          if (h) { r.hov.delete(n); r.items = [Object.assign(h, { g: n })]; }
          else r.items = [Object.assign(engage(n, e.pointerId, x, y), { g: n })];
        }
      }
    } else for (const it of r.items) it.move(x, y);
    hoverUpd(r, e.pointerId, x, y);
    return;
  }
  if (r.k === 'sl') {
    if (!r.on) {
      const dx = Math.abs(x - r.x), dy = Math.abs(y - r.y);
      if (dx < 7 || dx <= dy) return;
      r.on = true; if (r.el.dataset.s === 'c') pushHist();
    }
    // a bolinha anda o quanto o dedo andou, a partir de onde ela estava (não pula para o dedo)
    if (r.f0 == null) { r.f0 = fracOf(r.el, +(r.el.dataset.cur != null ? r.el.dataset.cur : r.el.dataset.val)); r.x0 = r.x; r.w = r.el.querySelector('.tr').getBoundingClientRect().width || 1; }
    slideF(r.el, r.f0 + (x - r.x0) / r.w); return;
  }
  if (r.k === 'drag') {
    if (!r.moved && Math.hypot(x - r.x, y - r.y) < 5) return;
    if (!r.moved) {
      r.moved = true; pushHist();
      const l = L(), i = l.indexOf(r.g.c);
      if (i >= 0 && i < l.length - 1) { l.splice(i, 1); l.push(r.g.c); layerEl.appendChild(r.g.el); geoms.splice(geoms.indexOf(r.g), 1); geoms.push(r.g); }
    }
    const g = r.g, c = g.c;
    c.x = rd(clamp((x - r.ox) / W.innerWidth, 0, 1)); c.y = rd(clamp((y - r.oy) / W.innerHeight, 0, 1));
    g.cx = c.x * W.innerWidth; g.cy = c.y * W.innerHeight; place(g, g.cx, g.cy);
    return;
  }
  r.mv = Math.max(r.mv || 0, Math.hypot(x - r.x, y - r.y));
}
function onUp(e) {
  const r = act.get(e.pointerId);
  if (!r) { if (pathOf(e)) e.stopImmediatePropagation(); return; }
  act.delete(e.pointerId); e.stopImmediatePropagation();
  const cancel = e.type === 'pointercancel';
  if (r.k === 'play') { r.items.forEach(i => i.up()); if (r.hov) r.hov.forEach(h => h.up()); return; }
  if (r.k === 'sl') {
    if (r.on) save();
    return;
  }
  if (r.k === 'drag') { if (r.moved) save(); else if (!cancel) openPanel('c'); return; }
  if (r.k === 'gear') pressVis(r.gid, -1);
  if (cancel || (r.mv || 0) > 12) return;
  if (r.k === 'gear') openPanel('g');
  else if (r.k === 'bg') { sel = null; closePanel(); markSel(); }
  else if (r.k === 'ui') { const t = find(r.p, '[data-a]'); if (t) doAction(t.dataset.a, t); }
}
// dedo que começou fora dos controles (na imagem do jogo): a página continua recebendo o toque,
// só observamos pelos eventos de toque (eles continuam mesmo se o navegador decidir rolar a página)
const extT = new Map();
function extTouch(e) {
  if (edit) return;
  for (const t of e.changedTouches) {
    const id = 'T' + t.identifier;
    let r = extT.get(id);
    if (e.type === 'touchmove') {
      if (r) hoverUpd(r, id, t.clientX, t.clientY);
      else if (hasHover) { r = { k: 'play', items: [] }; hoverUpd(r, id, t.clientX, t.clientY); if (r.hov.size) extT.set(id, r); }
    } else if (r && (e.type === 'touchend' || e.type === 'touchcancel')) { r.hov.forEach(h => h.up()); extT.delete(id); }
  }
}
function onTouch(e) {
  const p = pathOf(e); if (!p) { if (hasHover || extT.size) extTouch(e); return; }
  e.stopImmediatePropagation();
  if (!find(p, '.ui') && e.cancelable) e.preventDefault();
}
function block(e) {
  const p = pathOf(e); if (!p) return;
  e.stopImmediatePropagation();
  if (e.type === 'keydown' && e.key === 'Enter' && find(p, 'input.in')) {
    const pri = dlgEl && dlgEl.querySelector('.bt.pri'); if (pri) { e.preventDefault(); doAction(pri.dataset.a, pri); } return;
  }
  if ((e.type === 'contextmenu' || e.type === 'selectstart' || e.type === 'dragstart') && !find(p, 'input,textarea')) e.preventDefault();
}
const LISTEN = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp],
  ...['touchstart', 'touchmove', 'touchend', 'touchcancel'].map(t => [t, onTouch]),
  ...['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel', 'keydown', 'keyup', 'keypress',
    'beforeinput', 'input', 'change', 'paste', 'copy', 'cut', 'selectstart', 'dragstart', 'focusin', 'focusout',
    'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'gotpointercapture', 'lostpointercapture'].map(t => [t, block])];
const LOPT = { capture: true, passive: false };
function listen(on) { for (const [t, f] of LISTEN) (on ? W.addEventListener : W.removeEventListener).call(W, t, f, LOPT); }

/* ---------- painel ---------- */
const FMT = { pct: v => Math.round(v * 100) + '%', ms: v => Math.round(v) + ' ms', x: v => (+v).toFixed(2).replace('.', ',') + '×', hz: v => Math.round(v) + ' por segundo' };
const btn = (t, a, cls, v) => `<div class="bt ${cls || ''}" data-a="${a}"${v != null ? ` data-v="${esc(v)}"` : ''}>${esc(t)}</div>`;
const row = (lab, inner, hint) => `<div class="row">${lab ? `<div class="lab"><span>${esc(lab)}</span></div>` : ''}${inner}${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
const sl = (s, k, lab, min, max, step, v, f, hint, log) => `<div class="row"><div class="lab"><span>${esc(lab)}</span><b class="num" data-a="num" data-v="${k}">${FMT[f](v)}</b></div><div class="sl" data-s="${s}" data-k="${k}" data-min="${min}" data-max="${max}" data-step="${step}" data-f="${f}" data-val="${v}"${log ? ' data-log="1"' : ''}><div class="tr"><div class="fi"></div></div><div class="th"></div></div>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
const seg = (s, k, opts, v) => `<div class="seg">${opts.map(([val, t]) => `<span data-a="set" data-s="${s}" data-k="${k}" data-v="${val}" class="${String(val) === String(v) ? 'on' : ''}">${esc(t)}</span>`).join('')}</div>`;
const tog = (s, k, lab, v, hint) => `<div class="row"><div class="tg ${v ? 'on' : ''}" data-a="tog" data-s="${s}" data-k="${k}"><span>${esc(lab)}</span><i class="sw"></i></div>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
const head = t => `<div class="ph"><span>${esc(t)}</span><div class="x" data-a="close">${XSVG}</div></div>`;
const selC = () => L().find(c => c.id === sel);
function nameOf(c) {
  if (c.type === 'gear') return 'Botão de ajustes';
  if (c.type === 'dpad') return 'Direcional (D-pad)';
  if (c.type === 'stick') return c.stick ? 'Analógico direito (RS)' : 'Analógico esquerdo (LS)';
  return 'Botão ' + (c.label ? `"${c.label}" (${FN[c.btn][0]})` : FN[c.btn][0]);
}
function panelControl(c) {
  let h = head(nameOf(c));
  if (c.type === 'button') {
    h += row('Função', `<div class="grid">${FN.map((f, i) => `<div class="chip ${i === c.btn ? 'on' : ''}" data-a="set" data-s="c" data-k="btn" data-v="${i}">${esc(f[0])}</div>`).join('')}</div>`);
    h += row('Ícone', `<div class="grid ig">${['', ...Object.keys(GI)].map(k => `<div class="chip ${!c.img && (c.icon || '') === k ? 'on' : ''}" data-a="set" data-s="c" data-k="icon" data-v="${k}">${k ? GI[k][1] : 'Texto'}</div>`).join('')}</div>`);
    h += row('Imagem do celular', `<div class="bts">${btn(c.img ? 'Trocar imagem' : 'Escolher imagem', 'img')}${c.img ? btn('Remover', 'imgdel', 'dan') : ''}</div>`, 'Use PNG com fundo transparente para ficar no estilo dos outros ícones. A imagem vai junto no Exportar.');
    if (c.img) h += tog('c', 'imgFill', 'Imagem ocupa o círculo todo', c.imgFill);
    if (!c.img && !c.icon) h += row('', btn(c.label ? `Texto: "${c.label}" (alterar)` : 'Mudar o texto do botão', 'label'));
  }
  if (c.type === 'stick') {
    h += row('Qual analógico', seg('c', 'stick', [[0, 'Esquerdo (LS)'], [1, 'Direito (RS)']], c.stick));
    h += row('Modo', seg('c', 'smode', [['fixed', 'Fixo'], ['float', 'Flutuante'], ['drag', 'Arrastar']], c.smode),
      c.smode === 'drag' ? 'Arrastar: o dedo funciona como um mouse. A câmera gira conforme a velocidade do dedo e para quando ele para. Ótimo para mirar.'
        : c.smode === 'float' ? 'Flutuante: o centro do analógico vai para onde o dedo encostou.' : 'Fixo: o círculo fica parado e a bolinha acompanha o movimento do dedo a partir de onde ele encostou, como no app.');
    if (c.smode !== 'drag') h += sl('c', 'dz', 'Zona morta', 0, .5, .01, c.dz, 'pct');
    h += sl('c', 'sens', 'Sensibilidade', .2, 40, .01, c.sens, 'x', '', true);
    h += sl('c', 'anti', 'Compensar zona morta do jogo', 0, .4, .01, c.anti, 'pct', 'Aumente se movimentos pequenos não fazem a câmera andar.');
  }
  h += sl('c', 'size', 'Tamanho', .04, .8, .005, c.size, 'pct');
  if (c.type === 'stick') h += sl('c', 'knob', 'Tamanho da bolinha', .15, .8, .01, c.knob, 'pct');
  h += sl('c', 'opacity', 'Opacidade', 0, 1, .01, c.opacity, 'pct', c.opacity === 0 ? 'Invisível na hora de jogar, mas continua funcionando.' : '');
  if (c.type === 'button' || c.type === 'dpad') h += sl('c', 'delay', 'Atraso', 0, 1000, 10, c.delay, 'ms', 'Tempo de espera antes de mandar o toque para o jogo.');
  if (c.type === 'button') {
    h += row('Modo', seg('c', 'mode', [['normal', 'Normal'], ['toggle', 'Travar'], ['turbo', 'Turbo']], c.mode),
      c.mode === 'toggle' ? 'Travar: um toque segura o botão, outro solta.' : c.mode === 'turbo' ? 'Turbo: aperta e solta sozinho enquanto o dedo estiver em cima.' : '');
    if (c.mode === 'turbo') h += sl('c', 'turbo', 'Velocidade do turbo', 1, 30, 1, c.turbo, 'hz');
  }
  if (c.type === 'button' || c.type === 'dpad') h += row('Ativar ao passar o dedo', seg('c', 'hover', [['', 'Não'], ['over', 'Enquanto em cima'], ['hold', 'Até tirar o dedo']], c.hover),
    'Aperta quando qualquer dedo passa por cima, mesmo um dedo que já está no analógico, na câmera ou em outro botão. "Até tirar o dedo" continua apertado mesmo depois que o dedo sai do botão.');
  if (c.type === 'button') h += tog('c', 'cam', 'Girar a câmera enquanto segura', c.cam, 'Segure o botão e arraste o mesmo dedo para mirar. Usa os ajustes da Câmera por deslize (durante a partida funciona como mouse).');
  if (c.type !== 'gear') {
    h += sl('c', 'bg', 'Fundo', 0, 1, .01, c.bg >= 0 ? c.bg : S.bgOp, 'pct', c.bg >= 0 || c.bgc ? '' : 'Usando o fundo geral (em Ajustes).');
    h += row('Cor do fundo', colorChips('c', 'bgc', c.bgc, true));
    if (c.bg >= 0 || c.bgc) h += row('', btn('Usar o fundo geral', 'bgreset'));
  }
  if (c.type !== 'gear') h += tog('c', 'pass', 'Acionar também o que estiver embaixo', c.pass, 'Ex.: ponha o RT em cima de um RS duplicado (modo Arrastar). Um dedo atira e mira ao mesmo tempo.');
  h += row('Camada', `<div class="bts">${btn('Trazer para frente', 'front')}${btn('Mandar para trás', 'back')}</div>`);
  h += row('', `<div class="bts">${c.type !== 'gear' ? btn('Duplicar', 'dup') : ''}${c.base ? btn('Restaurar este', 'reset1') : ''}${c.type !== 'gear' ? btn('Excluir', 'del', 'dan') : ''}</div>`);
  return h;
}
function panelGlobal() {
  let h = head('Controle na tela');
  h += row('', edit ? btn('Concluir edição', 'done', 'pri') : btn('Editar layout (mover, duplicar…)', 'edit', 'pri'));
  h += tog('s', 'enabled', 'Controle virtual ligado', S.enabled);
  h += tog('s', 'visible', 'Mostrar os botões', S.visible, 'Desligado: só o botão de ajustes fica na tela.');
  h += sl('s', 'opacity', 'Opacidade geral', .05, 1, .01, S.opacity, 'pct');
  h += sl('s', 'scale', 'Tamanho geral', .5, 1.6, .01, S.scale, 'pct');
  h += sl('s', 'bgOp', 'Fundo dos botões', 0, 1, .01, S.bgOp, 'pct', 'Preenche o círculo dos botões. Cada botão também pode ter o seu (Editar layout).');
  h += row('Cor do fundo', colorChips('s', 'bgColor', S.bgColor, false));
  h += `<div class="row" style="padding-top:14px"><div class="lab"><b>Câmera por deslize</b></div></div>`;
  h += tog('s', 'swipe', 'Deslizar na tela vira a câmera', S.swipe, 'Como nos jogos 3D de celular: deslize em qualquer parte sem botão para girar a câmera (vai para o analógico direito).');
  if (S.swipe) {
    h += row('Onde', seg('s', 'swArea', [['right', 'Metade direita'], ['all', 'Tela toda']], S.swArea));
    const b = bst();
    h += row('A câmera funciona como', seg('s', 'camMode', [['auto', 'Automático'], ['mouse', 'Mouse'], ['stick', 'Analógico']], S.camMode),
      'Mouse é o mais parecido com jogo de celular: a câmera gira o quanto o dedo anda e para junto com ele. Automático usa mouse durante a partida (quando o jogo captura o mouse) e analógico nos menus. Agora: '
      + (b ? 'cliente do Boosteroid detectado, ' + (bstRelative(b) ? 'jogo capturando o mouse (usando mouse).' : 'jogo sem capturar o mouse.') : 'cliente do Boosteroid não detectado (usando analógico).'));
    if (S.camMode !== 'stick') h += sl('s', 'msSens', 'Sensibilidade (mouse)', .1, 40, .01, S.msSens, 'x', 'Também dá para ajustar pela sensibilidade do mouse dentro do jogo. Toque no número para digitar.', true);
    if (S.camMode !== 'mouse') h += sl('s', 'swSens', 'Sensibilidade (analógico)', .2, 40, .01, S.swSens, 'x', 'Quanto a câmera gira para cada centímetro de deslize quando funciona como analógico. Toque no número para digitar.', true);
    h += sl('s', 'swSensY', 'Sensibilidade vertical', .2, 2, .05, S.swSensY, 'x');
    h += tog('s', 'swInvY', 'Inverter vertical', S.swInvY);
    if (S.camMode !== 'mouse') h += sl('s', 'swAnti', 'Compensar zona morta do jogo', 0, .4, .01, S.swAnti, 'pct', 'Se deslizes pequenos não mexem a câmera, aumente. Se a mira "escorrega" sozinha ou treme, diminua. O ideal é igual à zona morta do jogo.');
    if (S.camMode !== 'mouse') h += sl('s', 'swCurve', 'Curva de resposta do jogo', 1, 3, .05, S.swCurve, 'x', 'Deixe 1 e ponha a curva de mira do jogo em Linear. Se o jogo não tiver essa opção e os movimentos lentos parecerem fracos, aumente.');
    if (S.camMode !== 'mouse') h += sl('s', 'swSmooth', 'Suavização (analógico)', 8, 60, 1, S.swSmooth, 'ms', 'Menos: resposta mais imediata. Mais: movimento mais liso, com um pouco mais de atraso.');
  }
  h += row('Tela do jogo', seg('s', 'screen', [['contain', 'Original'], ['cover', 'Preencher'], ['fill', 'Esticar']], S.screen),
    'Tira as faixas pretas dos lados, inclusive a da câmera frontal (use o botão Tela cheia abaixo). Preencher dá zoom e corta um pouco em cima e embaixo. Esticar estica a imagem.');
  h += row('', btn('Tela cheia', 'fs'));
  h += row('Efeito ao tocar', seg('s', 'press', [['fill', 'Boosteroid'], ['glow', 'Brilho'], ['scale', 'Afundar']], S.press));
  h += sl('s', 'vibms', 'Vibração ao tocar', 0, 80, 1, S.vibms, 'ms', '0 ms desliga. Se não vibrar, confira se o celular não está no silencioso e se a vibração ao toque está ligada no Android.');
  h += tog('s', 'vibrel', 'Vibrar também ao soltar', S.vibrel);
  h += tog('s', 'slide', 'Deslizar entre botões', S.slide, 'Arrastar o dedo de um botão para outro troca o botão apertado, sem tirar o dedo.');
  h += sl('s', 'slop', 'Área de toque extra', 0, .5, .01, S.slop, 'pct', 'Aceita toques um pouco fora do círculo de cada botão.');
  h += tog('s', 'rumble', 'Vibrar junto com o jogo', S.rumble);
  h += tog('s', 'tester', 'Painel de teste', S.tester, 'Mostra o que o controle está enviando e quantas vezes por segundo o jogo lê o controle.');
  h += row('Perfil (layout por jogo)', `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">${Object.keys(DB.prof).map(n => `<div class="chip ${n === DB.cur ? 'on' : ''}" data-a="prof" data-v="${esc(n)}">${esc(n)}</div>`).join('')}</div><div class="bts" style="margin-top:6px">${btn('Novo', 'pnew')}${btn('Renomear', 'pren')}${btn('Excluir', 'pdel')}</div>`);
  h += row('Modelos prontos', `<div class="bts">${Object.keys(TPL).map(n => btn(n, 'tpl', '', n)).join('')}</div>`, 'Cria um perfil novo com o modelo. Seus outros perfis não mudam.');
  h += row('Backup', `<div class="bts">${btn('Exportar', 'exp')}${btn('Importar', 'imp')}</div>`);
  h += row('', `<div class="bts">${btn('Reconectar controle', 'reconnect')}${btn('Restaurar padrão', 'resetall', 'dan')}</div>`, 'Restaurar padrão volta o layout deste perfil para o original.');
  h += `<div class="hint" style="padding-top:8px">Versão ${VER}</div>`;
  return h;
}
function colorChips(sc, k, v, withDefault) {
  const opts = (withDefault ? [['', 'Geral', null]] : []).concat(Object.keys(BGC).map(n => [n, BGC[n][0], BGC[n][1]]));
  const custom = v && !BGC[v];
  return `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(104px,1fr))">${opts.map(([val, t, rgb]) => `<div class="chip ${String(val) === String(v || '') ? 'on' : ''}" data-a="set" data-s="${sc}" data-k="${k}" data-v="${val}">${rgb ? `<i class="sw2" style="background:rgb(${rgb.join(',')})"></i>` : ''}${t}</div>`).join('')}<div class="chip ${custom ? 'on' : ''}" data-a="bgcustom" data-s="${sc}" data-k="${k}">${custom ? `<i class="sw2" style="background:${v}"></i>` : ''}Outra…</div></div>`;
}
function openPanel(mode) {
  if (!panelEl) return;
  const keep = pmode === mode ? panelEl.scrollTop : 0;
  pmode = mode;
  let cx;
  if (mode === 'c') { const c = selC(); if (!c) return closePanel(); panelEl.innerHTML = panelControl(c); cx = c.x; }
  else { panelEl.innerHTML = panelGlobal(); const gg = L().find(c => c.type === 'gear'); cx = gg ? gg.x : 0; }
  panelEl.classList.toggle('l', cx > .5); panelEl.classList.toggle('r', cx <= .5);
  panelEl.hidden = false;
  panelEl.querySelectorAll('.sl').forEach(s => setThumb(s, +s.dataset.val));
  panelEl.scrollTop = keep;
  placeUI();
}
function closePanel() { pmode = null; if (panelEl) { panelEl.hidden = true; panelEl.innerHTML = ''; } placeUI(); }
function placeUI() {
  if (!barEl) return;
  barEl.hidden = !edit;
  const Wd = W.innerWidth; let left = Wd / 2;
  if (pmode && panelEl) { const pw = panelEl.offsetWidth + 16; left = panelEl.classList.contains('l') ? pw + (Wd - pw) / 2 : (Wd - pw) / 2; }
  if (toastEl) toastEl.style.left = left + 'px';
  if (!edit) return;
  barEl.style.left = left + 'px';
}
function markSel() { els.forEach((g, id) => g.el.classList.toggle('sel', edit && id === sel)); }
function setThumb(el, v) {
  const min = +el.dataset.min, max = +el.dataset.max;
  const f = clamp(el.dataset.log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min), 0, 1);
  el.dataset.cur = v;
  el.querySelector('.fi').style.width = (f * 100) + '%';
  el.querySelector('.th').style.left = `calc(11px + (100% - 22px) * ${f})`;
  const lab = panelEl.querySelector(`b[data-v="${el.dataset.k}"]`); if (lab) lab.textContent = FMT[el.dataset.f](v);
}
// posição (0..1) de um valor na barra
function fracOf(el, v) {
  const min = +el.dataset.min, max = +el.dataset.max;
  return clamp(el.dataset.log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min), 0, 1);
}
function slideF(el, f) {
  f = clamp(f, 0, 1);
  const min = +el.dataset.min, max = +el.dataset.max, st = +el.dataset.step;
  const v = el.dataset.log ? +clamp(Math.round(min * Math.pow(max / min, f) / st) * st, min, max).toFixed(4)
    : +(min + Math.round((max - min) * f / st) * st).toFixed(4);
  setThumb(el, v); setVal(el.dataset.s, el.dataset.k, v, true);
}
function setVal(s, k, v, quiet) {
  if (s === 'c') { const c = selC(); if (!c) return; c[k] = v; if (k === 'icon') delete c.img; }
  else {
    S[k] = v;
    if (k === 'enabled') { if (v) connect(); else disconnect(); }
    if (k === 'screen') applyFit();
    if (k === 'tester') updTester();
    if (k === 'vibms' && v > 0 && navigator.vibrate) { try { navigator.vibrate(v); } catch (e) {} }
  }
  render(); save();
  if (!quiet) openPanel(pmode);
}
function pushHist() { hist.push(JSON.stringify(L())); if (hist.length > 80) hist.shift(); }

/* ---------- caixas de diálogo ---------- */
function dlg(title, body, buttons) {
  dlgEl.innerHTML = `<div class="box" data-a="noop"><h3>${esc(title)}</h3>${body}<div class="bts">${buttons.map(b => btn(...b)).join('')}</div></div>`;
  dlgEl.hidden = false;
}
const dlgIn = () => dlgEl.querySelector('.in');
function closeDlg() { dlgEl.hidden = true; dlgEl.innerHTML = ''; }
function exportText() { return JSON.stringify({ bpad: 1, nome: DB.cur, controles: L() }); }
function doImport(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { toast('Texto inválido. Cole o código exportado inteiro.'); return false; }
  const arr = Array.isArray(d) ? d : d && (d.controles || d.controls);
  const l = fixLayout(arr);
  if (!l || l.length < 2) { toast('Não encontrei um layout nesse texto.'); return false; }
  pushHist(); DB.prof[DB.cur] = l; sel = null; releaseAll(); render(); save(); toast('Layout importado.'); return true;
}
async function copyText(t, ta) {
  try { await navigator.clipboard.writeText(t); toast('Copiado.'); return; } catch (e) {}
  try { ta.focus(); ta.select(); if (D.execCommand('copy')) { toast('Copiado.'); return; } } catch (e) {}
  toast('Selecione o texto e copie manualmente.');
}
function addControl(spec) {
  pushHist();
  let c;
  if (spec === 'dpad') c = { type: 'dpad', size: .276 };
  else if (spec[0] === 's') c = { type: 'stick', stick: +spec.slice(2), size: .3 };
  else c = { type: 'button', btn: +spec.slice(2), size: .116 };
  c = norm(Object.assign(c, { id: uid(), x: .5, y: .5 }));
  L().push(c); sel = c.id; render(); save(); openPanel('c');
}

/* ---------- ações dos botões da interface ---------- */
function doAction(a, el) {
  const v = el.dataset.v, c = selC();
  const num = x => /^-?\d+(\.\d+)?$/.test(x) ? +x : x;
  switch (a) {
    case 'noop': return;
    case 'close': return closePanel();
    case 'dlgclose': return closeDlg();
    case 'set': if (el.dataset.s === 'c') pushHist(); return setVal(el.dataset.s, el.dataset.k, num(v));
    case 'tog': {
      if (el.dataset.s === 'c') pushHist();
      const cur = el.dataset.s === 'c' ? (c && c[el.dataset.k]) : S[el.dataset.k];
      return setVal(el.dataset.s, el.dataset.k, !cur);
    }
    case 'edit': edit = true; releaseAll(); hist = []; sel = null; closePanel(); render(); toast('Arraste para mover. Toque num controle para ajustar.'); return;
    case 'done': edit = false; sel = null; closePanel(); closeDlg(); render(); save(); toast('Layout salvo.'); return;
    case 'global': return openPanel('g');
    case 'undo': {
      if (!hist.length) return toast('Nada para desfazer.');
      DB.prof[DB.cur] = fixLayout(JSON.parse(hist.pop()));
      if (!selC()) { sel = null; closePanel(); }
      render(); save(); if (pmode) openPanel(pmode); return;
    }
    case 'add':
      return dlg('Adicionar controle', `<div class="grid" style="margin-bottom:12px">${FN.map((f, i) => `<div class="chip" data-a="addx" data-v="b:${i}">${esc(f[0])}</div>`).join('')}<div class="chip" data-a="addx" data-v="dpad">D-pad</div><div class="chip" data-a="addx" data-v="s:0">LS</div><div class="chip" data-a="addx" data-v="s:1">RS</div></div>`, [['Cancelar', 'dlgclose']]);
    case 'addx': closeDlg(); return addControl(v);
    case 'dup': {
      if (!c) return; pushHist();
      const n = norm(Object.assign(JSON.parse(JSON.stringify(c)), { id: uid(), base: null, x: clamp(c.x + .04, 0, 1), y: clamp(c.y + .06, 0, 1) }));
      delete n.base; L().push(n); sel = n.id; render(); save(); openPanel('c'); toast('Cópia criada por cima. Arraste para onde quiser.'); return;
    }
    case 'del': { if (!c || c.type === 'gear') return; pushHist(); DB.prof[DB.cur] = L().filter(x => x !== c); sel = null; closePanel(); render(); save(); return; }
    case 'front': case 'back': {
      if (!c) return; pushHist(); const l = L().filter(x => x !== c);
      if (a === 'front') l.push(c); else l.unshift(c);
      DB.prof[DB.cur] = l; render(); save(); toast(a === 'front' ? 'Agora está por cima.' : 'Agora está por baixo.'); return;
    }
    case 'reset1': {
      const d0 = c && DEF.find(x => x.id === c.base); if (!d0) return; pushHist();
      const n = norm(d0); n.id = c.id; Object.keys(c).forEach(k => delete c[k]); Object.assign(c, n);
      render(); save(); openPanel('c'); return;
    }
    case 'label':
      return dlg('Texto do botão', `<p>Deixe vazio para usar o padrão (${esc(FN[c.btn][0])}).</p><input class="in" maxlength="8" value="${esc(c.label || '')}">`, [['Cancelar', 'dlgclose'], ['Salvar', 'lblok', 'pri']]);
    case 'lblok': { if (!c) return closeDlg(); pushHist(); const t = dlgIn().value.trim(); if (t) c.label = t; else delete c.label; closeDlg(); render(); save(); openPanel('c'); return; }
    case 'fs': return toggleFS();
    case 'img': return pickImage();
    case 'num': {
      const q = panelEl.querySelector(`.sl[data-k="${el.dataset.v}"]`); if (!q) return;
      numTarget = q;
      const f = q.dataset.f, k = f === 'pct' ? 100 : 1, cur = +(q.dataset.cur != null ? q.dataset.cur : q.dataset.val);
      const n2 = x => String(+(x * k).toFixed(2)).replace('.', ',');
      const unit = { pct: '%', ms: 'ms', x: '×', hz: 'por segundo' }[f] || '';
      dlg('Digite o valor', `<p>De ${n2(+q.dataset.min)} a ${n2(+q.dataset.max)} ${unit}</p><input class="in" type="text" inputmode="decimal" value="${n2(cur)}">`, [['Cancelar', 'dlgclose'], ['OK', 'numok', 'pri']]);
      setTimeout(() => { const i = dlgIn(); if (i) { i.focus(); i.select(); } }, 60);
      return;
    }
    case 'numok': {
      const q = numTarget, n = parseFloat(String(dlgIn().value || '').replace(',', '.')); closeDlg();
      if (!q || !isFinite(n)) return toast('Valor inválido.');
      const v2 = clamp(q.dataset.f === 'pct' ? n / 100 : n, +q.dataset.min, +q.dataset.max);
      if (q.dataset.s === 'c') pushHist();
      return setVal(q.dataset.s, q.dataset.k, +v2.toFixed(4));
    }
    case 'bgreset': if (!c) return; pushHist(); c.bg = -1; c.bgc = ''; render(); save(); openPanel('c'); return;
    case 'bgcustom': {
      const cur = el.dataset.s === 'c' ? (c && c.bgc) : S.bgColor, hex = /^#/.test(cur || '') ? cur : '#1e2a44';
      bgTarget = [el.dataset.s, el.dataset.k];
      return dlg('Cor do fundo', `<input class="in" type="color" value="${hex}" style="height:56px;padding:4px">`, [['Cancelar', 'dlgclose'], ['Usar esta cor', 'bgcustomok', 'pri']]);
    }
    case 'bgcustomok': {
      const v2 = dlgIn().value; closeDlg();
      if (!/^#[0-9a-f]{6}$/i.test(v2) || !bgTarget) return;
      if (bgTarget[0] === 'c') pushHist();
      return setVal(bgTarget[0], bgTarget[1], v2);
    }
    case 'imgdel': if (!c) return; pushHist(); delete c.img; render(); save(); openPanel('c'); return;
    case 'reconnect': fire('gamepaddisconnected'); setTimeout(() => connect(), 200); toast('Controle reconectado.'); return;
    case 'resetall': return dlg('Restaurar padrão?', `<p>O layout do perfil "${esc(DB.cur)}" volta a ser igual ao do app. As outras configurações continuam.</p>`, [['Cancelar', 'dlgclose'], ['Restaurar', 'resetok', 'dan']]);
    case 'resetok': pushHist(); DB.prof[DB.cur] = defaults(); sel = null; closeDlg(); releaseAll(); render(); save(); openPanel(edit ? 'g' : pmode || 'g'); toast('Layout padrão restaurado.'); return;
    case 'prof': if (DB.prof[v]) { DB.cur = v; sel = null; hist = []; releaseAll(); render(); save(); openPanel('g'); } return;
    case 'pnew': return dlg('Novo perfil', '<p>Começa como cópia do perfil atual.</p><input class="in" maxlength="24" placeholder="Ex.: Resident Evil 4">', [['Cancelar', 'dlgclose'], ['Criar', 'pnewok', 'pri']]);
    case 'pnewok': {
      const n = dlgIn().value.trim(); if (!n) return toast('Digite um nome.'); if (DB.prof[n]) return toast('Já existe um perfil com esse nome.');
      DB.prof[n] = fixLayout(JSON.parse(JSON.stringify(L()))); DB.cur = n; closeDlg(); render(); save(); openPanel('g'); return;
    }
    case 'pren': return dlg('Renomear perfil', `<input class="in" maxlength="24" value="${esc(DB.cur)}">`, [['Cancelar', 'dlgclose'], ['Salvar', 'prenok', 'pri']]);
    case 'prenok': {
      const n = dlgIn().value.trim(); if (!n) return toast('Digite um nome.'); if (n !== DB.cur && DB.prof[n]) return toast('Já existe um perfil com esse nome.');
      const np = {}; for (const k of Object.keys(DB.prof)) np[k === DB.cur ? n : k] = DB.prof[k];
      DB.prof = np; DB.cur = n; closeDlg(); save(); openPanel('g'); return;
    }
    case 'tpl': {
      if (!TPL[v]) return;
      let n = v, i = 2; while (DB.prof[n]) n = v + ' ' + i++;
      DB.prof[n] = fixLayout(JSON.parse(JSON.stringify(TPL[v]))); DB.cur = n; sel = null; hist = [];
      if (!S.swipe) { S.swipe = true; S.swArea = 'right'; }
      releaseAll(); render(); save(); openPanel('g'); toast('Perfil "' + n + '" criado.'); return;
    }
    case 'pdel':
      if (Object.keys(DB.prof).length < 2) return toast('Precisa ter pelo menos um perfil.');
      return dlg('Excluir perfil?', `<p>O perfil "${esc(DB.cur)}" será apagado.</p>`, [['Cancelar', 'dlgclose'], ['Excluir', 'pdelok', 'dan']]);
    case 'pdelok': delete DB.prof[DB.cur]; DB.cur = Object.keys(DB.prof)[0]; closeDlg(); releaseAll(); render(); save(); openPanel('g'); return;
    case 'exp': return dlg('Exportar layout', `<p>Copie e guarde este texto. Depois use Importar em outro navegador ou aparelho.</p><textarea class="in" readonly>${esc(exportText())}</textarea>`, [['Fechar', 'dlgclose'], ['Copiar', 'copy', 'pri']]);
    case 'copy': return copyText(dlgIn().value, dlgIn());
    case 'imp': return dlg('Importar layout', '<p>Cole o texto exportado. Ele substitui o layout do perfil atual.</p><textarea class="in" placeholder="Cole aqui"></textarea>', [['Cancelar', 'dlgclose'], ['Importar', 'impok', 'pri']]);
    case 'impok': if (doImport(dlgIn().value)) { closeDlg(); if (pmode) openPanel(pmode); } return;
  }
}

/* ================= tela cheia e ajuste da imagem ================= */
function toggleFS() {
  const f = D.fullscreenElement || D.webkitFullscreenElement;
  try {
    if (f) { (D.exitFullscreen || D.webkitExitFullscreen).call(D); return; }
    const el = D.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!rq) return toast('Este navegador não deixa usar tela cheia aqui.');
    const p = rq.call(el, { navigationUI: 'hide' });
    const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} };
    if (p && p.then) p.then(lock, () => toast('O navegador recusou a tela cheia.')); else lock();
  } catch (e) { toast('O navegador recusou a tela cheia.'); }
}
const fit = { m: null, t: null, of: null, tr: null, to: null, tn: null, ov: null };
const saveSt = (el, p) => [el.style.getPropertyValue(p), el.style.getPropertyPriority(p)];
const restSt = (el, p, s) => { if (!s || !s[0]) el.style.removeProperty(p); else el.style.setProperty(p, s[0], s[1]); };
function unT() { if (fit.t) { restSt(fit.t, 'transform', fit.tr); restSt(fit.t, 'transform-origin', fit.to); restSt(fit.t, 'transition', fit.tn); } }
function fitClear() {
  unT(); if (fit.m) restSt(fit.m, 'object-fit', fit.of);
  if (!(S && (S.screen === 'cover' || S.screen === 'fill'))) setCover(false);
  if (fit.ov !== null) D.documentElement.style.overflow = fit.ov;
  fit.m = fit.t = null; fit.ov = null;
}
function findMedia() {
  let best = null, ba = 0;
  for (const v of D.querySelectorAll('video,canvas')) {
    const r = v.getBoundingClientRect(), a = r.width * r.height;
    if (a > ba && r.width > 80 && r.height > 60) { ba = a; best = v; }
  }
  return best;
}
// usar também a área da câmera frontal (notch): só o navegador em tela cheia permite, com viewport-fit=cover
let vpSaved = null;
function setCover(on) {
  let m = D.querySelector('meta[name="viewport"]');
  if (on) {
    if (!m) { if (!D.head) return; m = D.createElement('meta'); m.name = 'viewport'; m.content = 'width=device-width, initial-scale=1'; D.head.appendChild(m); vpSaved = { created: m }; }
    if (!/viewport-fit\s*=\s*cover/i.test(m.content)) {
      if (!vpSaved) vpSaved = { m, content: m.content };
      m.content = m.content.replace(/,?\s*viewport-fit\s*=\s*[\w-]+/i, '') + ', viewport-fit=cover';
    }
  } else if (vpSaved) {
    if (vpSaved.created) vpSaved.created.remove(); else vpSaved.m.content = vpSaved.content;
    vpSaved = null;
  }
}
function applyFit() {
  const mode = S && S.screen;
  setCover(mode === 'cover' || mode === 'fill');
  if (mode !== 'cover' && mode !== 'fill') { if (fit.m || fit.t) fitClear(); return; }
  const m = findMedia(); if (!m) { fitClear(); return; }
  if (m !== fit.m) { fitClear(); fit.m = m; fit.of = saveSt(m, 'object-fit'); }
  m.style.setProperty('object-fit', mode, 'important');
  unT();
  const r = m.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return;
  let t = m, p = m.parentElement;
  const same = q => Math.abs(q.left - r.left) < 2 && Math.abs(q.top - r.top) < 2 && Math.abs(q.width - r.width) < 2 && Math.abs(q.height - r.height) < 2;
  while (p && p !== D.body && p !== D.documentElement && same(p.getBoundingClientRect()) && getComputedStyle(p).transform === 'none') { t = p; p = p.parentElement; }
  if (host && t.contains(host)) t = m;
  if (t === m && getComputedStyle(m).transform !== 'none') return;
  if (t !== fit.t) { fit.t = t; fit.tr = saveSt(t, 'transform'); fit.to = saveSt(t, 'transform-origin'); fit.tn = saveSt(t, 'transition'); }
  const Wd = W.innerWidth, Ht = W.innerHeight;
  let sx, sy, tx, ty;
  if (mode === 'fill') { sx = Wd / r.width; sy = Ht / r.height; tx = -r.left; ty = -r.top; }
  else { sx = sy = Math.max(Wd / r.width, Ht / r.height); tx = (Wd - r.width * sx) / 2 - r.left; ty = (Ht - r.height * sy) / 2 - r.top; }
  if (Math.abs(sx - 1) < .003 && Math.abs(sy - 1) < .003 && Math.abs(tx) < 1 && Math.abs(ty) < 1) return;
  t.style.setProperty('transition', 'none', 'important');
  t.style.setProperty('transform-origin', '0 0', 'important');
  t.style.setProperty('transform', `translate(${tx}px,${ty}px) scale(${sx},${sy})`, 'important');
  if (fit.ov === null) { fit.ov = D.documentElement.style.overflow; D.documentElement.style.overflow = 'hidden'; }
}

/* ================= painel de teste ================= */
function updTester() {
  if (!testerEl) return;
  testerEl.hidden = !S.tester; if (!S.tester) return;
  const g = snapshot(), f = v => (v >= 0 ? ' ' : '') + v.toFixed(2);
  const pr = g.buttons.map((b, i) => b.pressed ? FN[i][0] : null).filter(Boolean).join(' ') || '—';
  testerEl.textContent = `Controle: ${connected ? 'conectado (#' + gpIndex + ')' : 'desligado'} · jogo lendo ${pps}×/s\nBotões: ${pr}\nLS ${f(g.axes[0])} ${f(g.axes[1])}   RS ${f(g.axes[2])} ${f(g.axes[3])}\nCâmera por deslize: ${S.swipe ? (useMouse() ? 'mouse' : 'analógico') : 'desligada'} · mouse enviado: ${mouseSent}`;
}

/* ================= início ================= */
let started = false, timers = [], rzT = 0;
const onResize = () => { clearTimeout(rzT); rzT = setTimeout(() => { render(); applyFit(); if (pmode) openPanel(pmode); }, 120); };
const onHide = () => { if (D.hidden) releaseAll(); };
function onFS() { placeHost(); setTimeout(() => { render(); applyFit(); }, 150); }
function ready(f) { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', f, { once: true }); else f(); }
function liveVideo() {
  const area = W.innerWidth * W.innerHeight;
  for (const v of D.querySelectorAll('video')) {
    const r = v.getBoundingClientRect(), a = r.width * r.height;
    if ((v.srcObject && a >= .3 * area) || (a >= .5 * area && /^blob:/.test(v.currentSrc || v.src || ''))) return true;
  }
  return false;
}
let waitIv = 0, byWait = false, miss = 0;
function waitStream() {
  clearInterval(waitIv);
  waitIv = setInterval(() => {
    if (started) { clearInterval(waitIv); return; }
    if (streamURL() || liveVideo()) { clearInterval(waitIv); byWait = true; start(); }
  }, 1000);
}
function start() {
  if (started) return; started = true;
  load(); patch(true); listen(true);
  S.visible = true;   // sempre começa com os botões visíveis
  if (S.enabled) connect(true);
  W.addEventListener('resize', onResize); D.addEventListener('visibilitychange', onHide);
  D.addEventListener('fullscreenchange', onFS, true); D.addEventListener('webkitfullscreenchange', onFS, true);
  const boot = () => {
    if (!started) return;
    mount(); render(); updTester(); patchFrames();
    if (AUTO) toast('Controle na tela ativo · v' + VER);
    timers.push(setTimeout(() => connected && fire('gamepadconnected'), 700));
  };
  if (D.documentElement) ready(boot); else D.addEventListener('readystatechange', () => ready(boot), { once: true });
  if (D.readyState !== 'complete') W.addEventListener('load', () => timers.push(setTimeout(() => connected && fire('gamepadconnected'), 1500)), { once: true });
  timers.push(setInterval(() => {
    pps = polls; polls = 0; if (host && !host.isConnected) placeHost(); patchFrames(); applyFit();
    // ligado pelo vídeo do jogo: se o jogo fechar (sem recarregar a página), desliga e volta a esperar
    if (byWait) { if (streamURL() || liveVideo()) miss = 0; else if (++miss >= 5) { miss = 0; byWait = false; stop(); waitStream(); } }
  }, 1000));
  timers.push(setInterval(() => { if (S.tester) updTester(); }, 150));
}
function stop() {
  if (!started) return; started = false;
  disconnect(); listen(false); patch(false); fitClear(); setCover(false); timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = [];
  W.removeEventListener('resize', onResize); D.removeEventListener('visibilitychange', onHide);
  D.removeEventListener('fullscreenchange', onFS, true); D.removeEventListener('webkitfullscreenchange', onFS, true);
  edit = false; sel = null; pmode = null;
  if (host) host.remove(); host = null; layerEl = panelEl = barEl = dlgEl = testerEl = toastEl = null;
}
W.__bpad = {
  ver: VER, start, stop, defaults: () => DEF.map(norm), fn: FN,
  toggle(user) { if (!user && D.readyState === 'loading') return; if (!started) return start(); S.visible = !S.visible; render(); save(); toast(S.visible ? 'Controles visíveis.' : 'Controles ocultos.'); },
  state: () => ({ connected, index: gpIndex, gamepad: snapshot() }),
};
if (!MANUAL) { if (WAIT) waitStream(); else start(); }
})();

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
