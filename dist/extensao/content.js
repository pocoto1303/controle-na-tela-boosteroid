// Extensão: roda a versão mais nova do controle. Usa a cópia baixada do GitHub (guardada no
// próprio site) se ela for mais nova que a que veio na extensão; e procura atualização em segundo
// plano, no máximo uma vez por hora. Assim não precisa reinstalar o .zip a cada versão.
(function () {
  var URL = 'https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js', KEY = 'bpad.remote', BUNDLED = '2.18.0';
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
// @version      2.18.0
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
const VER = '2.18.0';
const MANUAL = !!W.__BPAD_MANUAL;
// rodando dentro de um app (Controle Sobreposto): o app recebe os comandos e cuida de minimizar, teclado e mouse
const HOST = W.__BPAD_HOST || null;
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
const HIDE_BTN = 17;
// teclas (código de tecla do Windows, como o cliente do Boosteroid envia) e botões do mouse
const KEYS = [['Esc', 27], ['Tab', 9], ['Enter', 13], ['Espaço', 32], ['Shift', 0xA0], ['Ctrl', 0xA2], ['Alt', 0xA4], ['Apagar', 8], ['Caps', 20],
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890'.split('').map(l => [l, l.charCodeAt(0)]),
  ['↑', 38], ['↓', 40], ['←', 37], ['→', 39], ...Array.from({ length: 12 }, (_, i) => ['F' + (i + 1), 112 + i]),
  ['Del', 46], ['Ins', 45], ['Home', 36], ['End', 35], ['PgUp', 33], ['PgDn', 34], ['`', 192], ['-', 189], ['=', 187], ['[', 219], [']', 221], [';', 186], ["'", 222], [',', 188], ['.', 190], ['/', 191], ['\\', 220]];
const KEYNAME = {}; KEYS.forEach(([n, c]) => { KEYNAME[c] = n; });
const MOUSE = [['l', 'Clique esquerdo', 'mleft'], ['r', 'Clique direito', 'mright'], ['m', 'Clique do meio', 'mmid'], ['up', 'Roda para cima', 'wup'], ['down', 'Roda para baixo', 'wdown']];
const OUT_RE = /^(p:\d{1,2}|k:\d{1,3}|m:(l|r|m|up|down))$/;   // não é botão do controle: mostra/oculta os botões na tela (como no app)
const SV = b => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const TRI = r => `<svg viewBox="0 0 24 24"><path fill="#fff" transform="rotate(${r} 12 12)" d="M12 6.5l6.5 10h-13z"/></svg>`;
const ICON = {
  view: SV('<path d="M5 15V5.5h11V9"/><rect x="8" y="9" width="11" height="9" rx="1"/>'),
  menu: SV('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  home: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M6.5 6.5h11c2.2 0 3.7 1.4 4.1 3.6l1 5.6c.3 1.9-1.1 3.6-2.9 3.6-1 0-1.9-.5-2.5-1.3L16 16.3H8l-1.2 1.7c-.6.8-1.5 1.3-2.5 1.3-1.8 0-3.2-1.7-2.9-3.6l1-5.6C2.8 7.9 4.3 6.5 6.5 6.5z"/><path fill="#16171c" d="M6.6 9.6h1.6v1.6h1.6v1.6H8.2v1.6H6.6v-1.6H5v-1.6h1.6z"/><circle cx="16.2" cy="10.6" r="1.1" fill="#16171c"/><circle cx="18.2" cy="12.8" r="1.1" fill="#16171c"/></svg>',
  gear: SV('<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2.2" fill="#fff"/><circle cx="15" cy="12" r="2.2" fill="#fff"/><circle cx="8" cy="17" r="2.2" fill="#fff"/>'),
  up: TRI(0), right: TRI(90), down: TRI(180), left: TRI(270),
  homeoff: '<svg viewBox="0 0 24 24"><path fill="#fff" opacity=".55" d="M6.5 6.5h11c2.2 0 3.7 1.4 4.1 3.6l1 5.6c.3 1.9-1.1 3.6-2.9 3.6-1 0-1.9-.5-2.5-1.3L16 16.3H8l-1.2 1.7c-.6.8-1.5 1.3-2.5 1.3-1.8 0-3.2-1.7-2.9-3.6l1-5.6C2.8 7.9 4.3 6.5 6.5 6.5z"/><path d="M3.5 3.5l17 17" stroke="#16171c" stroke-width="4.5" stroke-linecap="round"/><path d="M3.5 3.5l17 17" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  mleft: SV('<rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M12 2.5v7.5M6.5 10h11"/><path d="M12 3a5 5 0 0 0-5 5v1.5h5z" fill="#fff" stroke="none"/>'),
  mright: SV('<rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M12 2.5v7.5M6.5 10h11"/><path d="M12 3a5 5 0 0 1 5 5v1.5h-5z" fill="#fff" stroke="none"/>'),
  mmid: SV('<rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M6.5 10h11"/><rect x="10.6" y="4.5" width="2.8" height="4.5" rx="1.4" fill="#fff" stroke="none"/>'),
  wup: SV('<rect x="7" y="8" width="10" height="14" rx="5"/><path d="M12 11v3M8.5 5.5L12 2l3.5 3.5"/>'),
  wdown: SV('<rect x="7" y="2" width="10" height="14" rx="5"/><path d="M12 5v3M8.5 18.5L12 22l3.5-3.5"/>'),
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
const CDEF = { opacity: 1, delay: 0, mode: 'normal', turbo: 10, pass: false, hover: '', cam: false, bg: -1, bgc: '', shape: 'circle', gyro: false, onRel: false, relMs: 80 };
// cores de fundo dos botões
const BGC = { preto: ['Preto', [0, 0, 0]], cinza: ['Cinza', [70, 72, 80]], branco: ['Branco', [255, 255, 255]], azul: ['Azul', [22, 44, 96]], vermelho: ['Vermelho', [120, 24, 28]], verde: ['Verde', [20, 84, 48]] };
const bgRGB = k => BGC[k] ? BGC[k][1] : (/^#[0-9a-f]{6}$/i.test(k) ? [1, 3, 5].map(i => parseInt(k.slice(i, i + 2), 16)) : [0, 0, 0]);
// temas dos botões: [valor, nome, classe na camada]
const THEMES = [['classic', 'Controle na Tela', ''], ['boost', 'Boosteroid', 'tb'], ['neon', 'Neon', 'th-neon'], ['arcade', 'Arcade', 'th-arcade'],
  ['gold', 'Ouro', 'th-gold'], ['glass', 'Vidro', 'th-glass'], ['min', 'Minimalista', 'th-min'], ['abyss', 'Abismo', 'th-abyss'], ['guarana', 'Guaraná', 'th-guar']];
const KDEF = { smode: 'fixed', dz: .1, sens: 1, anti: 0, knob: .38 };
const SDEF = { enabled: true, visible: true, opacity: 1, scale: 1, haptics: true, rumble: true, screen: 'contain', tester: false,
  press: 'fill', vibms: 30, vibrel: false, slide: true, slop: .2,
  swipe: false, swArea: 'right', swSens: 1, swSensY: 1, swInvY: false, swAnti: .12, swCurve: 1, swSmooth: 20, swRing: .35, swSpin: 1, swShow: true, swRingFix: false, swAds: 1,
  camMode: 'auto', msSens: 1, bgOp: 0, bgColor: 'preto',
  swRect: { x: .5, y: 0, w: .5, h: 1 },
  gyro: 'off', gyroWhen: 'always', gyroSens: 1, gyroInvX: false, gyroInvY: false, gyroRoll: false, gyroHz: 'yaw', gyroRollHold: false, gyroTurn: 150, gyroAngle: 35, gyroDz: 2, gyroCenter: 0, gyroMap: null, gyroBias: { alpha: 0, beta: 0, gamma: 0 },
  keepOn: true, hud: false, hudPos: 'tl', autoProf: {}, lowLat: true, h265: true, antiLag: true, maxRes: 'auto', theme: 'classic', fzL: false, fzR: false, fzHide: false };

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
  c.delay = clamp(c.delay, 0, 2000); c.turbo = clamp(c.turbo, 1, 30); c.onRel = !!c.onRel; c.relMs = clamp(c.relMs, 20, 1000);
  if (!['normal', 'toggle', 'turbo'].includes(c.mode)) c.mode = 'normal';
  if (!['', 'over', 'hold'].includes(c.hover) || !['button', 'dpad'].includes(c.type)) c.hover = '';
  if (c.type === 'stick' && !['fixed', 'float', 'drag'].includes(c.smode)) c.smode = 'fixed';
  c.id = String(c.id || uid());
  if (typeof c.label !== 'string' || !c.label.trim()) delete c.label;
  if (!c.icon || !GI[c.icon]) delete c.icon;
  if (typeof c.img !== 'string' || !/^data:image\/(png|webp|jpeg);base64,/.test(c.img) || c.img.length > 400000) delete c.img;
  c.imgFill = !!c.imgFill;
  if (typeof c.kb !== 'string' || !OUT_RE.test(c.kb) || c.kb[0] === 'p') delete c.kb;
  c.combo = Array.isArray(c.combo) ? c.combo.filter(x => x && typeof x.o === 'string' && OUT_RE.test(x.o)).slice(0, 8).map(x => x.rel ? { o: x.o, d: clamp(+x.d || 0, 0, 2000), rel: true } : { o: x.o, d: clamp(+x.d || 0, 0, 2000) }) : [];
  if (!c.combo.length) delete c.combo;
  if (!['circle', 'square', 'pill', 'rect'].includes(c.shape) || c.type !== 'button') c.shape = 'circle';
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

/* ================= H.265 no celular =================
 * O site do Boosteroid só pede H.265 quando o navegador passa em todos os testes de uma vez
 * (WebRTC + "smooth" + "powerEfficient" + WebCodecs). No celular quase sempre um deles falha,
 * mesmo com o decodificador de H.265 no aparelho, e o site cai para H.264: imagem pior com a mesma
 * internet. O app oficial usa o H.265 do aparelho direto. Aqui, se o navegador diz que recebe H.265
 * por WebRTC, liberamos. Se não sair imagem, a proteção do próprio site volta sozinha para H.264
 * em uns 5 segundos (e lembra disso por uma semana). Roda antes de a página escolher o codec. */
let codecCheck = null;
if (onBoost && AUTO) {
  const h265On = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return !(d && d.s && d.s.h265 === false); } catch (e) { return true; } };
  const patchCodec = () => {
    try {
      // eslint-disable-next-line no-undef
      const C = typeof CodecSupport !== 'undefined' ? CodecSupport : null;
      if (!C || typeof C.checkH265 !== 'function' || C.checkH265.__bpad) return;
      const orig = C.checkH265;
      const f = async function () {
        const r = await orig.apply(this, arguments);
        try {
          codecCheck = Object.assign({}, r);
          if (r && !r.ok && !r.forced && r.webrtc && h265On()) { r.ok = true; codecCheck.liberado = true; }
        } catch (e) {}
        return r;
      };
      f.__bpad = true; C.checkH265 = f;
    } catch (e) {}
  };
  // Resolução: no celular o site pede ao servidor a resolução inteira da tela (2400×1080, 3200×1440...).
  // Decodificar e mostrar isso por muito tempo esquenta o celular, e celular quente atrasa tudo (o ms sobe
  // depois de uns minutos de jogo e não desce). O app oficial joga em 1080p. "Automática": no celular, no
  // máximo 1920×1080 mantendo o formato da tela (o próprio site já faz isso em celulares que ele acha fracos).
  const resMode = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); const m = d && d.s && d.s.maxRes; return ['auto', '1080', '720', 'screen'].includes(m) ? m : 'auto'; } catch (e) { return 'auto'; } };
  const phone = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && (navigator.maxTouchPoints || 0) > 0;
  const capRes = r => {
    const mode = resMode();
    if (!r || !(r.width > 0) || !(r.height > 0) || mode === 'screen' || (mode === 'auto' && !phone())) return r;
    const [Lm, Sm] = mode === '720' ? [1280, 720] : [1920, 1080];
    const k = Math.min(1, Lm / Math.max(r.width, r.height), Sm / Math.min(r.width, r.height));
    if (k >= 1) return r;
    const even = v => Math.max(2, Math.round(v / 2) * 2);
    return Object.assign({}, r, { width: even(r.width * k), height: even(r.height * k) });
  };
  const patchRes = () => {
    try {
      // eslint-disable-next-line no-undef
      const SH = typeof SessionHandler !== 'undefined' ? SessionHandler : null;
      if (!SH || typeof SH.getWindowResolution !== 'function' || SH.getWindowResolution.__bpad) return;
      const orig = SH.getWindowResolution;
      const f = async function () { const r = await orig.apply(this, arguments); try { return capRes(r); } catch (e) { return r; } };
      f.__bpad = true; SH.getWindowResolution = f;
    } catch (e) {}
  };
  const patchAll = () => { patchCodec(); patchRes(); };
  patchAll();
  // o site escolhe o codec no DOMContentLoaded: na fase de captura da janela chegamos antes dele
  try { W.addEventListener('DOMContentLoaded', patchAll, true); W.addEventListener('load', patchRes, true); } catch (e) {}
}
function load() {
  DB = { v: 1, s: Object.assign({}, SDEF), cur: 'Padrão', prof: { 'Padrão': defaults() } };
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (d && typeof d === 'object') {
    if (d.s) for (const k in SDEF) if (typeof d.s[k] === typeof SDEF[k]) DB.s[k] = d.s[k];
    if (d.s && d.s.haptics === false && d.s.vibms === undefined) DB.s.vibms = 0;
    const R = DB.s.swRect; if (!R || ![R.x, R.y, R.w, R.h].every(v => isFinite(v))) DB.s.swRect = { x: .5, y: 0, w: .5, h: 1 };
    if (!DB.s.autoProf || typeof DB.s.autoProf !== 'object') DB.s.autoProf = {};
    const M = DB.s.gyroMap; if (M && !(Array.isArray(M.x) && Array.isArray(M.y))) DB.s.gyroMap = null;
    if (d.s && d.s.gyroRoll === true && d.s.gyroHz === undefined) DB.s.gyroHz = 'both';
    if (!['yaw', 'roll', 'both'].includes(DB.s.gyroHz)) DB.s.gyroHz = 'yaw';
    if (!THEMES.some(t => t[0] === DB.s.theme)) DB.s.theme = 'classic';
    if (!DB.s.gyroBias || typeof DB.s.gyroBias !== 'object') DB.s.gyroBias = { alpha: 0, beta: 0, gamma: 0 };
    if (d.prof && typeof d.prof === 'object') {
      const pr = {};
      for (const n of Object.keys(d.prof)) { const l = fixLayout(d.prof[n]); if (l) pr[n] = l; }
      if (Object.keys(pr).length) { DB.prof = pr; DB.cur = pr[d.cur] ? d.cur : Object.keys(pr)[0]; }
    }
  }
  // no app, tocar onde não há botão não chega ao jogo: deslizar ali vira a câmera (dá para mudar em Ajustes › Câmera)
  if (HOST && !(d && d.s)) DB.s.swipe = true;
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
  if (b === 6 && S.gyroWhen === 'ads') syncGyro();   // giroscópio "Mirando (LT)": liga e desliga na hora
}
function setStick(i, tok, x, y) {
  const m = sticks[i];
  if (x === null) { if (m.delete(tok)) changed(); return; }
  const p = m.get(tok);
  if (!p || p.x !== x || p.y !== y) { m.set(tok, { x, y, t: p ? p.t : performance.now() }); changed(); }
}
let latch = {}, relSeq = 0;
// saída de um botão: 'p:N' (botão N do controle), 'k:N' (tecla), 'm:l|r|m|up|down' (mouse)
const outOf = c => c.kb || 'p:' + c.btn;
function outName(o) {
  const v = o.slice(2);
  if (o[0] === 'k') return 'Tecla ' + (KEYNAME[v] || v);
  if (o[0] === 'm') { const m = MOUSE.find(x => x[0] === v); return m ? m[1] : 'Mouse'; }
  return FN[+v] ? (+v === HIDE_BTN ? FN[+v][0] : 'Botão ' + FN[+v][0]) : '?';
}
const kmHeld = new Map();
let kmWarned = false, kmSent = 0;
function kmSend(o, on) {
  const b = bst();
  if (!b) { if (on && !kmWarned) { kmWarned = true; toast('Teclado e mouse só funcionam dentro do Boosteroid.'); } return; }
  try { if (!b.EH.isKeyboardAndMouseInitialized && typeof b.EH.initKeyboardAndMouse === 'function') b.EH.initKeyboardAndMouse(); } catch (e) {}
  const v = o.slice(2);
  try {
    if (o[0] === 'k') b.EH.sendRttEvent({ type: 'keyboard', action: 'button', isPressed: on, code: +v });
    else if (v === 'up' || v === 'down') { if (on) b.EH.sendRttEvent({ type: 'mouse', action: 'wheel', deltaY: v === 'up' ? -1 : 1 }); }
    else {
      try { if (b.EH.flushPendingMouseMoveImmediately) b.EH.flushPendingMouseMoveImmediately(); } catch (e) {}
      b.EH.sendRttEvent({ type: 'mouse', action: 'button', isPressed: on, btn: v === 'l' ? 0 : v === 'm' ? 1 : 2 });
    }
    kmSent++;
  } catch (e) {}
}
function outSet(o, tok, on) {
  if (o[0] === 'p') { hold(+o.slice(2), tok, on); return; }
  let s2 = kmHeld.get(o); if (!s2) kmHeld.set(o, s2 = new Set());
  const was = s2.size > 0; if (on) s2.add(tok); else s2.delete(tok);
  if (!was && s2.size) kmSend(o, true); else if (was && !s2.size) kmSend(o, false);
}
const touchN = {};
function releaseAll() {
  act.forEach((r, id) => { if (r.k === 'play') { r.items.forEach(i => { try { i.up(); } catch (e) {} }); if (r.hov) r.hov.forEach(h => { try { h.up(); } catch (e) {} }); act.delete(id); } });
  extT.forEach(r => r.hov.forEach(h => { try { h.up(); } catch (e) {} })); extT.clear();
  kmHeld.forEach((st, o) => { if (st.size) { st.clear(); kmSend(o, false); } });
  gyroHoldN = 0;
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
let hasHover = false, bgTarget = null, numTarget = null, hudEl = null, drawEl = null;
let host = null, root, layerEl, panelEl, barEl, dlgEl, testerEl, toastEl, wheelEl = null, hostOpen = false;
let geoms = [], els = new Map(), edit = false, sel = null, pmode = null, hist = [];
const minDim = () => Math.min(W.innerWidth, W.innerHeight);
const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.layer,.ui{font-family:Roboto,"Segoe UI",system-ui,-apple-system,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.layer{position:fixed;inset:0;pointer-events:none}
.layer.edit{pointer-events:auto;touch-action:none;background-color:rgba(0,0,0,.38);background-image:linear-gradient(rgba(255,255,255,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.07) 1px,transparent 1px);background-size:5% 10%}
.layer.hide .c:not(.gear):not(.keep){display:none}
.swp{position:absolute;pointer-events:auto;touch-action:none}
.fzn{position:absolute;pointer-events:auto;touch-action:none}
.cring{position:absolute;left:0;top:0;box-sizing:border-box;border-radius:50%;pointer-events:none;border:2px solid rgba(255,255,255,.28);background:radial-gradient(circle,rgba(255,255,255,.05),rgba(255,255,255,0) 70%);--sp:0}
.cring.spin{border-color:rgba(139,123,255,calc(.45 + var(--sp) * .55));box-shadow:0 0 calc(6px + var(--sp) * 16px) rgba(139,123,255,calc(.3 + var(--sp) * .5))}
.cring i{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,255,255,.5)}
.cring.spin i{background:#8b7bff}
.c.fzh{opacity:0!important}
.drawov{inset:0;background:rgba(0,0,0,.45);touch-action:none;display:grid;place-items:center;color:#fff;font-size:15px}
.drawov .rect{position:absolute;border:2px dashed #8b7bff;background:rgba(139,123,255,.2);border-radius:6px}
.hud{pointer-events:none;background:rgba(0,0,0,.5);font:600 12px/1 system-ui,sans-serif;padding:5px 8px;border-radius:7px;display:flex;gap:6px;align-items:center}
.hud i{width:7px;height:7px;border-radius:50%;background:#888}
.edit .swp{background:rgba(139,123,255,.12);border:1.5px dashed rgba(139,123,255,.7);color:rgba(255,255,255,.7);font-size:13px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px}
.c{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;color:#fff;display:flex;align-items:center;justify-content:center}
.ring{border:var(--bw) solid rgba(255,255,255,.6)}
.btn,.gear,.stick{background-color:var(--bg,transparent)}
.bgc{fill:var(--bg,transparent)}
.lt .t{color:#15161c;text-shadow:none}.lt.btn svg{filter:invert(1)}.lt .knob .t{color:#15161c}
.t{font-weight:500;line-height:1;text-shadow:0 0 2px rgba(0,0,0,.35);white-space:nowrap;position:relative;top:.07em}
.c svg{display:block;filter:drop-shadow(0 0 1.5px rgba(0,0,0,.5))}
.c::before{content:"";position:absolute;inset:calc(var(--sl,0px) * -1);border-radius:inherit}
.c.off{opacity:.55!important}
.c.xb.act{box-shadow:0 0 0 3px #7c5cff,0 0 14px #7c5cff}
.btn,.gear{transition:background-color .15s,transform .12s}
.c.gear{z-index:3}
.btn.on,.gear.on{transition:none}
.t{transition:color .15s}
.knob{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;will-change:transform;transition:background-color .15s}
.knob.ret{transition:transform .2s cubic-bezier(.2,.8,.3,1),background-color .15s}
.stick.ret{transition:left .2s cubic-bezier(.2,.8,.3,1),top .2s cubic-bezier(.2,.8,.3,1)}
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
.top{position:sticky;top:0;z-index:2;background:rgb(17,18,26);padding-bottom:10px}
.ph{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 0 10px;font-weight:600;font-size:16px}
.tabs{display:flex;gap:3px;background:rgba(255,255,255,.07);border-radius:12px;padding:3px}
.tabs span{flex:1 1 0;text-align:center;padding:9px 2px;border-radius:9px;font-size:13px;font-weight:600;color:#c4c7de}
.tabs span.on{background:#8b7bff;color:#fff}
.q{display:inline-grid;place-items:center;width:20px;height:20px;margin:-6px -4px -6px 6px;border:6px solid transparent;background-clip:padding-box;box-sizing:content-box;border-radius:50%;background-color:rgba(255,255,255,.12);font:700 11px system-ui,sans-serif;font-style:normal;color:#d6d8ee;vertical-align:middle}
.sec{font-size:13px;font-weight:700;color:#b9b2ff;padding:16px 0 4px}
.empty{font-size:13px;color:#8f93b3;padding:6px 0}
.gm{font-weight:600;color:#fff}
.foot{padding-top:14px;margin-top:6px;border-top:1px solid rgba(255,255,255,.08)}
.grid.wide{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}
.mi svg{width:18px;height:18px;margin-right:6px;vertical-align:-4px}
.cmb{background:rgba(255,255,255,.05);border-radius:10px;padding:6px 10px;margin-bottom:6px}
.cmb .row{border:0;padding:2px 0}
.cmbh{display:flex;align-items:center;justify-content:space-between;font-weight:600}
.cmbh .x{width:32px;height:32px}
.x{flex:none;width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:rgba(255,255,255,.09)}
.x svg{width:16px;height:16px}
.row{padding:10px 0;border-top:1px solid rgba(255,255,255,.06)}
.top + .row{border-top:0}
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
.tz{display:none}
.tb .btn,.tb .gear{border:calc(var(--bw) * 3) solid transparent;background:radial-gradient(circle at 45% 28%,#4a4a4a,#1c1c1c 52%,#090909) padding-box,linear-gradient(#707070,#262626 45%,#040404) border-box;box-shadow:0 3px 9px rgba(0,0,0,.6)}
.tb .btn::after,.tb .gear::after{content:"";position:absolute;left:16%;right:16%;top:5%;height:44%;border-radius:50%;background:linear-gradient(rgba(255,255,255,.24),rgba(255,255,255,0));pointer-events:none}
.tb .t{font-weight:800;color:#c9c9c9;text-shadow:0 2px 2px rgba(0,0,0,.7)}
.tb .k0 .t,.tb .k1 .t,.tb .k2 .t,.tb .k3 .t{color:transparent;-webkit-background-clip:text;background-clip:text;text-shadow:none;transform:scale(1.55);top:.2em;filter:drop-shadow(0 2px 1.5px rgba(0,0,0,.85))}
.tb .k0 .t{background-image:linear-gradient(#9be84a,#3e9e12)}.tb .k1 .t{background-image:linear-gradient(#ff4a3e,#c0101a)}
.tb .k2 .t{background-image:linear-gradient(#4ccbff,#0a86e0)}.tb .k3 .t{background-image:linear-gradient(#fff23a,#d2b800)}
.layer.tb .btn.on,.layer.tb .gear.on{background:radial-gradient(circle at 45% 28%,#4a4a4a,#1c1c1c 52%,#090909) padding-box,linear-gradient(135deg,#c41fe8,#e41db0 50%,#ff1f6b) border-box;transform:none;box-shadow:0 0 10px rgba(228,29,176,.55)}
.layer.tb .btn.trig,.layer.tb .btn.trig.on{background:none;border-color:transparent;box-shadow:none;border-radius:0!important}
.tb .trig::after{display:none}
.tb .tz{display:block;position:absolute;inset:0;background:linear-gradient(#7c7c7c,#555 50%,#383838);clip-path:polygon(0 0,100% 3%,63% 100%,3% 100%)}
.tb .trig.bb .tz{background:linear-gradient(#535353,#333 50%,#242424);clip-path:polygon(0 0,66% 1%,100% 100%,2% 84%)}
.tb .trig.rside .tz{transform:scaleX(-1)}
.tb .trig .t{position:relative;color:#d4d4d4}
.layer.tb .trig.on{filter:drop-shadow(0 0 1.5px #ff1f6b) drop-shadow(0 0 2.5px #c41fe8)}
.tb .trig.on .tz{background:linear-gradient(#8f8f8f,#616161 50%,#444)}
.tb .dpad{border-radius:50%;background:radial-gradient(circle closest-side,#d6d6d6 0,#a4a4a4 55%,#737373 86%,transparent 87%),conic-gradient(#efefef,#8a8a8a,#f4f4f4,#7c7c7c,#dadada,#8a8a8a,#efefef);box-shadow:0 4px 12px rgba(0,0,0,.6)}
.tb .dpad .bgc,.tb .dpad circle.st{display:none}
.tb .dpad path.st{fill:#171717;stroke:#050505;stroke-width:1.5px}
.tb .dpad .ar{fill:#c4c4c4}
.tb .dpad .h.on{fill:#ff1f6b;opacity:.55}
.tb .stick{border:none;background:radial-gradient(circle closest-side,rgba(10,10,10,.28),rgba(10,10,10,.12) 91%,rgba(70,70,70,.85) 92%,rgba(70,70,70,.85) 97%,transparent 98%)}
.layer.tb .stick.on{box-shadow:inset 0 0 0 calc(var(--bw) * 3.5) #e41db0}
.tb .knob{border:none;background:radial-gradient(circle at 40% 32%,#5a5a5a,#363636 55%,#1d1d1d);box-shadow:0 4px 10px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.12)}
.tb .knob .t{color:#8f8f8f}
.thg{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}
.thg .chip{flex-direction:column;gap:6px;padding:8px 4px;min-height:74px;font-size:12px}
.thp{display:flex;gap:5px;pointer-events:none}
.thp .c{position:relative;width:26px;height:26px;--bw:1.2px;font-size:11px;flex:none}
.thp .t{top:0}
.thp.tb .k0 .t,.thp.tb .k1 .t{transform:scale(1.3);top:.1em}
/* Neon: contorno que brilha, cada letra na sua cor */
.th-neon .c{--nc:#22e6ff}
.th-neon .k0{--nc:#39ff88}.th-neon .k1{--nc:#ff3b6b}.th-neon .k2{--nc:#3ba8ff}.th-neon .k3{--nc:#ffe23b}
.th-neon .knob{--nc:#ff2bd6}
.th-neon .ring{border-color:var(--nc);box-shadow:0 0 6px var(--nc),inset 0 0 6px var(--nc)}
.th-neon .btn,.th-neon .gear,.th-neon .stick{background:rgba(6,8,22,.45)}
.th-neon .knob{background:rgba(20,4,24,.6)}
.th-neon .t{color:#f2fdff;font-weight:700;text-shadow:0 0 3px var(--nc),0 0 9px var(--nc)}
.th-neon .c svg{filter:drop-shadow(0 0 3px var(--nc)) drop-shadow(0 0 6px var(--nc))}
.layer.th-neon .btn.on,.layer.th-neon .gear.on{background:radial-gradient(circle,var(--nc) -60%,rgba(6,8,22,.5) 85%);box-shadow:0 0 18px var(--nc),inset 0 0 10px var(--nc);transform:scale(.94)}
.layer.th-neon .stick.on{box-shadow:0 0 14px var(--nc),inset 0 0 12px var(--nc)}
.th-neon .dpad .bgc{fill:rgba(6,8,22,.45)}
.th-neon .dpad .st{stroke:#22e6ff;filter:drop-shadow(0 0 3px #22e6ff)}
.th-neon .dpad .ar{fill:#e9fcff}
.th-neon .dpad .h.on{fill:#22e6ff;opacity:.5}
/* Arcade: botões de fliperama coloridos e brilhantes, que afundam */
.th-arcade .c{--ac:#2b2b35}
.th-arcade .k0{--ac:#1fbf56}.th-arcade .k1{--ac:#ec2f3d}.th-arcade .k2{--ac:#2d7dff}.th-arcade .k3{--ac:#ffbd1a}
.th-arcade .btn,.th-arcade .gear{border:calc(var(--bw) * 2.5) solid rgba(0,0,0,.55);background:radial-gradient(circle at 50% 28%,rgba(255,255,255,.6),rgba(255,255,255,0) 46%),var(--ac);box-shadow:0 4px 0 rgba(0,0,0,.45),0 7px 10px rgba(0,0,0,.35)}
.th-arcade .t{font-weight:900;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.35)}
.layer.th-arcade .btn.on,.layer.th-arcade .gear.on{background:radial-gradient(circle at 50% 28%,rgba(255,255,255,.75),rgba(255,255,255,0) 50%),var(--ac);transform:translateY(3px);box-shadow:0 1px 0 rgba(0,0,0,.45),0 2px 5px rgba(0,0,0,.35)}
.th-arcade .stick{border:calc(var(--bw) * 2.5) solid rgba(0,0,0,.55);background:radial-gradient(circle,#3a3a46,#18181f 75%)}
.th-arcade .knob{border:none;background:radial-gradient(circle at 38% 30%,#ff8a8a,#e3242f 45%,#860c14 90%);box-shadow:0 5px 9px rgba(0,0,0,.55)}
.th-arcade .knob .t{color:#fff;font-weight:900}
.layer.th-arcade .stick.on .knob{filter:brightness(1.15)}
.th-arcade .dpad .bgc{fill:#22222b}
.th-arcade .dpad circle.st{stroke:rgba(0,0,0,.6);stroke-width:3px}
.th-arcade .dpad path.st{fill:#101014;stroke:#000}
.th-arcade .dpad .ar{fill:#d8d8de}
.th-arcade .dpad .h.on{fill:#fff;opacity:.3}
/* Ouro: preto com borda e letras douradas */
.th-gold .btn,.th-gold .gear,.th-gold .stick{border:calc(var(--bw) * 2.5) solid transparent;background:radial-gradient(circle at 50% 35%,#2a2620,#0b0a08 72%) padding-box,linear-gradient(135deg,#fff1b8,#d4a83a 30%,#8a6414 55%,#f5d77a 80%,#a8801f) border-box;box-shadow:0 3px 8px rgba(0,0,0,.6)}
.th-gold .stick{background:radial-gradient(circle,rgba(20,18,14,.55),rgba(8,7,5,.75) 80%) padding-box,linear-gradient(135deg,#fff1b8,#d4a83a 30%,#8a6414 55%,#f5d77a 80%,#a8801f) border-box}
.th-gold .t{color:transparent;background-image:linear-gradient(#fff3c4,#e0b54c 55%,#9a7020);-webkit-background-clip:text;background-clip:text;text-shadow:none;font-weight:800;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9))}
.th-gold .btn svg,.th-gold .gear svg{filter:brightness(0) saturate(100%) invert(76%) sepia(40%) saturate(700%) hue-rotate(2deg) brightness(95%) drop-shadow(0 1px 1px #000)}
.layer.th-gold .btn.on,.layer.th-gold .gear.on{background:radial-gradient(circle at 50% 35%,#6b5622,#211a0b 72%) padding-box,linear-gradient(135deg,#fff8d6,#f0c75a 40%,#b88a24 70%,#fff1b8) border-box;box-shadow:0 0 14px rgba(245,210,110,.65);transform:scale(.95)}
.th-gold .knob{border:none;background:radial-gradient(circle at 38% 30%,#fff6d2,#e3b84f 42%,#8a6414 88%);box-shadow:0 4px 9px rgba(0,0,0,.6)}
.th-gold .knob .t{background:none;color:#3b2b08;filter:none;-webkit-background-clip:border-box;background-clip:border-box}
.th-gold .dpad .bgc{fill:#0b0a08}
.th-gold .dpad .st{stroke:#d4a83a}
.th-gold .dpad path.st{fill:#17140e}
.th-gold .dpad .ar{fill:#e8c25a}
.th-gold .dpad .h.on{fill:#f5d77a;opacity:.35}
/* Vidro: transparente com reflexo, sem desfoque (desfoque em cima do vídeo esquenta o celular) */
.th-glass .ring{border-color:rgba(255,255,255,.5)}
.th-glass .btn,.th-glass .gear,.th-glass .stick{background:linear-gradient(160deg,rgba(255,255,255,.3),rgba(255,255,255,.05) 55%,rgba(255,255,255,.14));box-shadow:inset 0 1px 1px rgba(255,255,255,.6),inset 0 -2px 3px rgba(0,0,0,.12),0 4px 14px rgba(0,0,0,.22)}
.th-glass .t{font-weight:600;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.4)}
.layer.th-glass .btn.on,.layer.th-glass .gear.on{background:linear-gradient(160deg,rgba(255,255,255,.62),rgba(255,255,255,.26));transform:scale(.94)}
.th-glass .knob{background:linear-gradient(160deg,rgba(255,255,255,.62),rgba(255,255,255,.2));box-shadow:inset 0 1px 1px rgba(255,255,255,.8),0 4px 10px rgba(0,0,0,.25)}
.th-glass .dpad .bgc{fill:rgba(255,255,255,.12)}
.th-glass .dpad .st{stroke:rgba(255,255,255,.55)}
.th-glass .dpad path.st{fill:rgba(255,255,255,.1)}
/* Minimalista: linhas finas, sem fundo */
.th-min .ring{border-width:1px;border-color:rgba(255,255,255,.38)}
.th-min .btn,.th-min .gear,.th-min .stick{background:transparent}
.th-min .knob{background:rgba(255,255,255,.14)}
.th-min .t{font-weight:300;color:rgba(255,255,255,.8);text-shadow:none;letter-spacing:.04em}
.th-min .c svg{opacity:.8;filter:none}
.layer.th-min .btn.on,.layer.th-min .gear.on{background:rgba(255,255,255,.88);border-color:transparent;transform:none}
.layer.th-min .btn.on .t,.layer.th-min .gear.on .t{color:#111}
.layer.th-min .btn.on svg,.layer.th-min .gear.on svg{filter:invert(1);opacity:1}
.th-min .dpad .st{stroke:rgba(255,255,255,.38);stroke-width:1px}
.th-min .dpad .ar{fill:rgba(255,255,255,.65)}
/* Abismo: tinta, branco osso e brilho de "alma" (tema original) */
.th-abyss .btn,.th-abyss .gear{border:none;background:radial-gradient(circle at 50% 112%,rgba(214,232,255,.42),rgba(214,232,255,0) 52%),radial-gradient(circle at 50% 40%,#151a24,#050609 74%);box-shadow:0 0 0 calc(var(--bw) * 1.2) #050609,0 0 0 calc(var(--bw) * 2.6) rgba(236,240,248,.92),0 0 0 calc(var(--bw) * 4.2) #050609,0 0 0 calc(var(--bw) * 5) rgba(236,240,248,.35),0 6px 14px rgba(0,0,0,.75)}
.th-abyss .btn::after,.th-abyss .gear::after{content:"";position:absolute;inset:-27% 38%;background:linear-gradient(#ffffff,#aab4c4 50%,#ffffff);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);pointer-events:none;
  -webkit-mask:radial-gradient(ellipse 208% 32.2% at 50% 50%,transparent 99%,#000 100%);mask:radial-gradient(ellipse 208% 32.2% at 50% 50%,transparent 99%,#000 100%)}
.th-abyss .t{font-family:Georgia,'Times New Roman',serif;font-weight:400;text-transform:uppercase;letter-spacing:.08em;color:#f3f5fa;text-shadow:0 0 2px #000,0 0 8px rgba(214,232,255,.55)}
.th-abyss .k0 .t,.th-abyss .k1 .t,.th-abyss .k2 .t,.th-abyss .k3 .t{font-size:1.35em;letter-spacing:0;text-shadow:0 0 3px #fff,0 0 12px rgba(190,222,255,.9)}
.th-abyss .btn svg,.th-abyss .gear svg{filter:drop-shadow(0 0 4px rgba(214,232,255,.85))}
.layer.th-abyss .btn.on,.layer.th-abyss .gear.on{background:radial-gradient(circle at 50% 50%,#ffffff 0,#e6f2ff 28%,#7fb2e0 58%,#0b1220 80%);box-shadow:0 0 0 calc(var(--bw) * 1.2) #050609,0 0 0 calc(var(--bw) * 2.6) #ffffff,0 0 22px rgba(214,236,255,.95),0 0 48px rgba(150,200,255,.55);transform:scale(.94)}
.layer.th-abyss .btn.on::after,.layer.th-abyss .gear.on::after{background:#fff;opacity:1}
.layer.th-abyss .btn.on .t,.layer.th-abyss .gear.on .t{color:#07101c;text-shadow:none}
.layer.th-abyss .btn.on svg{filter:brightness(0)}
.th-abyss .stick{border:none;background:radial-gradient(circle,rgba(14,18,26,.55),rgba(5,6,9,.78) 85%);box-shadow:0 0 0 calc(var(--bw) * 2) rgba(236,240,248,.85),0 0 0 calc(var(--bw) * 3.6) #050609,0 0 0 calc(var(--bw) * 4.4) rgba(236,240,248,.3)}
.th-abyss .stick::after{content:"";position:absolute;inset:5%;border-radius:50%;pointer-events:none;background:repeating-conic-gradient(rgba(236,240,248,.7) 0 1.5deg,transparent 1.5deg 15deg);
  -webkit-mask:radial-gradient(circle closest-side,transparent 86%,#000 87%,#000 99%,transparent 100%);mask:radial-gradient(circle closest-side,transparent 86%,#000 87%,#000 99%,transparent 100%)}
.layer.th-abyss .stick.on{box-shadow:0 0 0 calc(var(--bw) * 2) #fff,0 0 0 calc(var(--bw) * 3.6) #050609,0 0 24px rgba(190,222,255,.6)}
.th-abyss .knob{border:none;background:radial-gradient(circle at 38% 30%,#ffffff,#e9eef6 40%,#a3afc0 85%);box-shadow:inset 0 0 0 calc(var(--bw) * 2) rgba(5,6,9,.35),0 0 16px rgba(200,228,255,.8),0 5px 12px rgba(0,0,0,.7)}
.th-abyss .knob .t{color:#141a26;text-shadow:none;font-family:Georgia,'Times New Roman',serif}
.th-abyss .dpad{border-radius:50%;box-shadow:0 0 0 calc(var(--bw) * 1.2) #050609,0 0 0 calc(var(--bw) * 2.6) rgba(236,240,248,.9),0 6px 14px rgba(0,0,0,.75)}
.th-abyss .dpad::after{content:"";position:absolute;inset:-17%;pointer-events:none;background:linear-gradient(135deg,#ffffff,#aab4c4 50%,#ffffff);
  clip-path:polygon(50% 0,54% 46%,100% 50%,54% 54%,50% 100%,46% 54%,0 50%,46% 46%);
  -webkit-mask:radial-gradient(circle closest-side,transparent 75%,#000 76%);mask:radial-gradient(circle closest-side,transparent 75%,#000 76%)}
.th-abyss .dpad .bgc{fill:#07090e}
.th-abyss .dpad circle.st{stroke:none}
.th-abyss .dpad path.st{fill:#131925;stroke:rgba(236,240,248,.85);stroke-width:1.5px}
.th-abyss .dpad .ar{fill:#f3f5fa;filter:drop-shadow(0 0 3px rgba(214,232,255,.9))}
.th-abyss .dpad .h.on{fill:#e6f2ff;opacity:.6}
/* Guaraná: verde de lata, anel amarelo e filete vermelho, bolhas, tampinha vermelha */
.th-guar .btn,.th-guar .gear{border:none;background:radial-gradient(ellipse 70% 38% at 50% 20%,rgba(255,255,255,.55),rgba(255,255,255,0) 70%),radial-gradient(circle at 28% 66%,rgba(255,255,255,.75) 0 2.2%,transparent 3%),radial-gradient(circle at 70% 74%,rgba(255,255,255,.6) 0 3%,transparent 3.8%),radial-gradient(circle at 60% 58%,rgba(255,255,255,.5) 0 1.6%,transparent 2.3%),radial-gradient(circle at 38% 82%,rgba(255,255,255,.55) 0 1.8%,transparent 2.6%),radial-gradient(circle at 78% 42%,rgba(255,255,255,.45) 0 1.4%,transparent 2.1%),radial-gradient(circle at 50% 35%,#24b34f,#0b7a36 55%,#04491f);box-shadow:0 0 0 calc(var(--bw) * 2.4) #ffd21f,0 0 0 calc(var(--bw) * 3.6) #d81f26,0 4px 10px rgba(0,0,0,.5)}
.th-guar .t{font-family:'Arial Black','Arial Rounded MT Bold',system-ui,sans-serif;font-weight:900;color:#fff;text-shadow:0 2px 0 #04491f,0 0 4px rgba(0,0,0,.4)}
.th-guar .k0 .t,.th-guar .k1 .t,.th-guar .k2 .t,.th-guar .k3 .t{font-size:1.25em;color:#ffd21f;text-shadow:0 2px 0 #7a1013,0 0 3px rgba(0,0,0,.5)}
.th-guar .btn svg,.th-guar .gear svg{filter:drop-shadow(0 2px 0 #04491f)}
.layer.th-guar .btn.on,.layer.th-guar .gear.on{background:radial-gradient(ellipse 70% 38% at 50% 20%,rgba(255,255,255,.7),rgba(255,255,255,0) 70%),radial-gradient(circle at 28% 66%,rgba(255,255,255,.75) 0 2.2%,transparent 3%),radial-gradient(circle at 70% 74%,rgba(255,255,255,.6) 0 3%,transparent 3.8%),radial-gradient(circle at 60% 58%,rgba(255,255,255,.5) 0 1.6%,transparent 2.3%),radial-gradient(circle at 38% 82%,rgba(255,255,255,.55) 0 1.8%,transparent 2.6%),radial-gradient(circle at 78% 42%,rgba(255,255,255,.45) 0 1.4%,transparent 2.1%),radial-gradient(circle at 50% 40%,#fff6b0,#ffd21f 45%,#f39a00);box-shadow:0 0 0 calc(var(--bw) * 2.4) #d81f26,0 0 0 calc(var(--bw) * 3.6) #ffd21f,0 0 16px rgba(255,210,31,.8);transform:scale(.93)}
.layer.th-guar .btn.on .t,.layer.th-guar .gear.on .t{color:#d81f26;text-shadow:0 1px 0 #fff}
.layer.th-guar .btn.on svg{filter:invert(16%) sepia(90%) saturate(5000%) hue-rotate(350deg)}
.th-guar .stick{border:none;background:radial-gradient(circle at 28% 66%,rgba(255,255,255,.75) 0 2.2%,transparent 3%),radial-gradient(circle at 70% 74%,rgba(255,255,255,.6) 0 3%,transparent 3.8%),radial-gradient(circle at 60% 58%,rgba(255,255,255,.5) 0 1.6%,transparent 2.3%),radial-gradient(circle at 38% 82%,rgba(255,255,255,.55) 0 1.8%,transparent 2.6%),radial-gradient(circle at 78% 42%,rgba(255,255,255,.45) 0 1.4%,transparent 2.1%),radial-gradient(circle,rgba(36,179,79,.45),rgba(4,73,31,.75) 85%);box-shadow:0 0 0 calc(var(--bw) * 2.4) #ffd21f,0 0 0 calc(var(--bw) * 3.6) #d81f26,0 4px 10px rgba(0,0,0,.45)}
.layer.th-guar .stick.on{box-shadow:0 0 0 calc(var(--bw) * 2.4) #fff6b0,0 0 0 calc(var(--bw) * 3.6) #d81f26,0 0 18px rgba(255,210,31,.7)}
.th-guar .knob{border:none;background:radial-gradient(circle at 40% 32%,#ff7a7f,#e3262b 42%,#9e1015 80%) padding-box,repeating-conic-gradient(#b8141a 0 7.5deg,#ff5a5f 7.5deg 15deg) border-box;border:calc(var(--bw) * 3) solid transparent;box-shadow:0 4px 10px rgba(0,0,0,.55),inset 0 0 0 calc(var(--bw) * 1.5) rgba(255,255,255,.35)}
.th-guar .knob .t{color:#fff;text-shadow:0 1px 0 #7a1013;font-family:'Arial Black',system-ui,sans-serif;font-weight:900}
.th-guar .dpad{border-radius:50%;box-shadow:0 0 0 calc(var(--bw) * 2.4) #ffd21f,0 0 0 calc(var(--bw) * 3.6) #d81f26,0 4px 10px rgba(0,0,0,.5)}
.th-guar .dpad .bgc{fill:#0b7a36}
.th-guar .dpad circle.st{stroke:none}
.th-guar .dpad path.st{fill:#075a27;stroke:#ffd21f;stroke-width:2px}
.th-guar .dpad .ar{fill:#fff}
.th-guar .dpad .h.on{fill:#ffd21f;opacity:.75}
.wheel{inset:0;touch-action:none}
.wheel .fan{position:absolute;border-radius:50%;background:radial-gradient(circle closest-side,rgba(16,16,20,.95) 62%,rgba(16,16,20,.6) 82%,rgba(16,16,20,0));pointer-events:none}
.wheel .wi{position:absolute;width:76px;height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;border-radius:14px;font-size:12px;color:#d0d2e6}
.wheel .wi:active{background:rgba(255,255,255,.12)}
.wheel .wi svg{width:26px;height:26px}
`;
const XSVG = '<svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';

function mount() {
  if (host) return;
  host = D.createElement('bpad-overlay');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important';
  root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${CSS}</style><div class="layer"></div><div class="tester ui" hidden></div><div class="bar ui" hidden></div><div class="panel ui" hidden></div><div class="dlg ui" data-a="dlgclose" hidden></div><div class="toast ui" hidden></div><div class="hud ui" hidden></div><div class="drawov ui" hidden><span>Arraste o dedo para desenhar a área de deslize</span><div class="rect" hidden></div></div><div class="wheel ui" data-a="wheelclose" hidden></div>`;
  [layerEl, testerEl, barEl, panelEl, dlgEl, toastEl, hudEl, drawEl, wheelEl] = ['.layer', '.tester', '.bar', '.panel', '.dlg', '.toast', '.hud', '.drawov', '.wheel'].map(s => root.querySelector(s));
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
  if (!c.kb && c.btn === HIDE_BTN && !c.label) return S.visible ? ICON.home : ICON.homeoff;
  if (c.kb && !c.label) {
    const v = c.kb.slice(2);
    if (c.kb[0] === 'm') return ICON[(MOUSE.find(x => x[0] === v) || [])[2] || 'mleft'];
    const t2 = KEYNAME[v] || v;
    return `<span class="t" style="font-size:${Math.max(8, d * (t2.length <= 2 ? .32 : t2.length <= 4 ? .24 : 1 / t2.length))}px">${esc(t2)}</span>`;
  }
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
  THEMES.forEach(t => { if (t[2]) layerEl.classList.toggle(t[2], S.theme === t[0]); });   // tema dos botões (Ajustes › Geral)
  if (S.swipe && S.enabled && (S.visible || edit)) {
    const sw = D.createElement('div'); sw.className = 'swp';
    const R = S.swRect;
    sw.style.cssText = S.swArea === 'all' ? 'left:0;top:0;width:100%;height:100%' : S.swArea === 'custom' ? `left:${R.x * 100}%;top:${R.y * 100}%;width:${R.w * 100}%;height:${R.h * 100}%` : 'left:50%;top:0;width:50%;height:100%';
    if (edit) sw.textContent = 'Área de deslize da câmera';
    layerEl.appendChild(sw);
  }
  // analógicos flutuantes: tocar numa área vazia (LS: metade esquerda, RS: metade direita) traz o analógico para o dedo
  if (S.enabled && S.visible && !edit) [0, 1].forEach(side => {
    if (!fzOn(side) || !L().some(c => c.type === 'stick' && c.stick === side)) return;
    const z = D.createElement('div'); z.className = 'fzn'; z.dataset.fz = side;
    z.style.cssText = side ? 'left:50%;top:0;width:50%;height:100%' : 'left:0;top:0;width:50%;height:100%';
    layerEl.appendChild(z);
  });
  L().forEach((c, z) => {
    const d = c.size * m * (c.type === 'gear' ? 1 : S.scale);
    const bw = Math.max(1, d * .01);
    const el = D.createElement('div');
    el.className = 'c ' + (c.type === 'button' ? 'btn ring' : c.type === 'gear' ? 'gear ring' : c.type === 'stick' ? 'stick ring' : 'dpad');
    el.dataset.id = c.id;
    let op = c.opacity * (c.type === 'gear' ? 1 : S.opacity);
    if (edit) op = Math.max(.4, op);
    const bo = c.bg >= 0 ? c.bg : S.bgOp, bcol = bgRGB(c.bgc || S.bgColor);
    const wide = c.shape === 'pill' || c.shape === 'rect', dw = wide ? d * 1.9 : d;
    const rad = c.shape === 'square' ? d * .24 + 'px' : c.shape === 'rect' ? d * .16 + 'px' : c.shape === 'pill' ? d / 2 + 'px' : '50%';
    el.style.cssText = `width:${dw}px;height:${d}px;border-radius:${rad};--bw:${bw}px;opacity:${op};--sl:${edit ? 0 : d / 2 * S.slop}px;--bg:rgba(${bcol.join(',')},${c.type === 'gear' ? 0 : bo})`;
    if (bo >= .45 && c.type !== 'gear' && bcol[0] * .3 + bcol[1] * .59 + bcol[2] * .11 > 160) el.classList.add('lt');
    const keep = c.type === 'gear' || (c.type === 'button' && c.btn === HIDE_BTN);
    if (keep) el.classList.add('keep');
    const g = { c, el, cx: c.x * Wd, cy: c.y * Ht, r: d / 2, hw: dw / 2, hh: d / 2, box: c.shape !== 'circle', z, hidden: hide && !keep };
    if (keep && c.type === 'button' && !S.visible && !edit) el.classList.add('off');
    if (c.type === 'button' || c.type === 'gear') {
      el.innerHTML = labelHTML(c, d);
      // tema Boosteroid: gatilhos em trapézio e letras A/B/X/Y coloridas
      if (c.type === 'button' && !c.kb && !c.icon && !c.img) {
        if (c.btn >= 4 && c.btn <= 7) { el.classList.add('trig', c.x > .5 ? 'rside' : 'lside', c.btn >= 6 ? 'tt' : 'bb'); el.insertAdjacentHTML('afterbegin', '<i class="tz"></i>'); }
        else if (c.btn <= 3 && !c.label) el.classList.add('k' + c.btn);
      }
      const s = el.querySelector('svg'); if (s) { s.style.width = s.style.height = (d * (c.icon ? .54 : .46)) + 'px'; }
      const cv = el.querySelector('canvas'); if (cv) drawImg(cv, c, d - 2 * bw);
    } else if (c.type === 'dpad') el.innerHTML = dpadSVG();
    else {
      const k = d * c.knob;
      const kn = D.createElement('div'); kn.className = 'knob ring';
      kn.style.cssText = `width:${k}px;height:${k}px;left:${(d - k) / 2}px;top:${(d - k) / 2}px`;
      kn.innerHTML = `<span class="t" style="font-size:${k * .3}px">${c.stick ? 'RS' : 'LS'}</span>`;
      el.appendChild(kn); g.knob = kn;
      if (!edit && fzOn(c.stick) && !((touchN[c.id] || 0) > 0)) el.classList.add('fzh');   // flutuante: invisível até arrastar o dedo
    }
    place(g, g.cx, g.cy);
    if (c.id === sel && edit) el.classList.add('sel');
    layerEl.appendChild(el); geoms.push(g); els.set(c.id, g); vis(c.id);
  });
  // botões ocultos: ao lado do botão de controle aparecem o teclado (e-mail, senha, chat...) e o girar a tela
  if (hide && S.enabled && !HOST) {
    const extra = [];
    if (vkbOK()) extra.push(['__vkb', 'vkb', WI.teclado, vkbOpen()]);
    if (rotOK()) extra.push(['__rot', 'rot', ROT_ICON, isPortrait()]);
    const hb = geoms.find(g => g.c.type === 'button' && !g.c.kb && g.c.btn === HIDE_BTN);
    const d = hb ? hb.r * 2 * .92 : .1 * m;
    const side = !hb || hb.cx < Wd * .62 ? 1 : -1;
    extra.forEach(([id, kind, icon, act], i) => {
      const cx = hb ? hb.cx + side * (hb.r + d / 2 + d * .2 + i * d * 1.2) : Wd / 2 + (i - (extra.length - 1) / 2) * d * 1.2, cy = hb ? hb.cy : d * .7;
      const c = { id, type: 'button', [kind]: true, btn: -1, x: cx / Wd, y: cy / Ht, size: d / m, opacity: 1, shape: 'circle' };
      const el = D.createElement('div');
      el.className = 'c btn ring keep xb ' + kind + (act ? ' act' : '');
      el.dataset.id = id;
      el.style.cssText = `width:${d}px;height:${d}px;border-radius:50%;--bw:${Math.max(1, d * .01)}px;opacity:${S.opacity};--sl:0px;--bg:rgba(0,0,0,${S.bgOp})`;
      el.innerHTML = icon;
      const sv = el.querySelector('svg'); if (sv) sv.style.width = sv.style.height = (d * .5) + 'px';
      const g = { c, el, cx, cy, r: d / 2, hw: d / 2, hh: d / 2, box: false, z: geoms.length, hidden: false };
      place(g, cx, cy); layerEl.appendChild(el); geoms.push(g); els.set(id, g);
    });
  }
  hasHover = !edit && geoms.some(g => g.c.hover && !g.hidden);
  updWake();
  placeUI();
}
// teclado na tela do próprio Boosteroid (o mesmo do menu do site): manda as teclas certas para o jogo
function vkbOK() { try { return typeof KeyboardHandler !== 'undefined' && typeof KeyboardHandler.show === 'function'; } catch (e) { return false; } }   // eslint-disable-line no-undef
function vkbOpen() { try { return vkbOK() && !!KeyboardHandler.keyboard; } catch (e) { return false; } }   // eslint-disable-line no-undef
function vkbToggle(on) {
  try {
    if (!vkbOK()) return;
    if (on === undefined) on = !vkbOpen();
    if (on && !vkbOpen()) {
      if (!W.SimpleKeyboard) { toast('O teclado do Boosteroid não carregou. Recarregue a página.'); return; }
      KeyboardHandler.show();   // eslint-disable-line no-undef
      if (!vkbOpen()) toast('Não deu para abrir o teclado.');
    } else if (!on && vkbOpen()) KeyboardHandler.hide();   // eslint-disable-line no-undef
  } catch (e) {}
  vkbEnter();
  const g = els.get('__vkb'); if (g) g.el.classList.toggle('act', vkbOpen());
}
// Enter bem visível no teclado do Boosteroid (lá ele se chama "return" e some na tela de números)
function vkbEnter() {
  try {
    const k = vkbOpen() && KeyboardHandler.keyboard;   // eslint-disable-line no-undef
    if (!k || k.__bpad || !k.options || !k.setOptions) return; k.__bpad = true;
    const lay = JSON.parse(JSON.stringify(k.options.layout || {}));
    for (const n in lay) {
      const rows = lay[n];
      if (!Array.isArray(rows) || !rows.length || rows.some(r => /\{ent\}/.test(r))) continue;
      const i = Math.max(0, rows.length - 2); rows[i] += ' {ent}';
    }
    k.setOptions({ layout: lay, display: Object.assign({}, k.options.display, { '{ent}': 'Enter ↵' }),
      buttonTheme: (k.options.buttonTheme || []).concat([{ class: 'bpad-ent', buttons: '{ent}' }]) });
    if (!D.getElementById('bpad-kbcss')) {
      const st = D.createElement('style'); st.id = 'bpad-kbcss';
      st.textContent = '.simple-keyboard .hg-button.bpad-ent{background:#7c5cff!important;color:#fff!important;font-weight:700;flex-grow:1.6;min-width:72px}';
      (D.head || D.documentElement).appendChild(st);
    }
  } catch (e) {}
}
// girar a tela: no app, o próprio app gira; no navegador, só em tela cheia
const ROT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="3" width="8" height="14" rx="1.6"/><path d="M11 14.5h2"/><path d="M3.5 12a8.5 8.5 0 0 0 6 8.1"/><path d="M7.2 20.6l2.4-.5-.6-2.4"/><path d="M20.5 12a8.5 8.5 0 0 0-3-6.5"/></svg>';
let rotByUs = false;
const isPortrait = () => W.innerHeight > W.innerWidth;
function rotOK() { try { return !!(W.ControleApp && W.ControleApp.rotate) || !!(screen.orientation && screen.orientation.lock); } catch (e) { return false; } }
async function rotSet(portrait) {
  try { if (W.ControleApp && W.ControleApp.rotate) { W.ControleApp.rotate(!!portrait); rotByUs = !!portrait; return; } } catch (e) {}
  try {
    if (!D.fullscreenElement && D.documentElement.requestFullscreen) await D.documentElement.requestFullscreen();
    await screen.orientation.lock(portrait ? 'portrait' : 'landscape'); rotByUs = !!portrait;
  } catch (e) { toast('Este navegador não deixa girar a tela por aqui. Ligue a rotação automática e gire o celular.'); }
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
function place(g, cx, cy) { g.el.style.left = (cx - (g.hw || g.r)) + 'px'; g.el.style.top = (cy - (g.hh || g.r)) + 'px'; }
// distância "normalizada" até a borda do botão: 1 = na borda (círculo ou retângulo)
function nd(g, x, y) { return g.box ? Math.max(Math.abs(x - g.cx) / g.hw, Math.abs(y - g.cy) / g.hh) : Math.hypot(x - g.cx, y - g.cy) / g.r; }
const inside = (g, x, y, pad) => nd(g, x, y) <= 1 + (pad || 0) / (g.box ? Math.min(g.hw, g.hh) : g.r);
function vis(id) { const g = els.get(id); if (g) g.el.classList.toggle('on', (touchN[id] || 0) > 0 || !!latch[id]); }
function pressVis(id, d) { touchN[id] = Math.max(0, (touchN[id] || 0) + d); vis(id); }
// smooth: ao soltar, a bolinha desliza de volta ao centro (só a imagem: para o jogo o analógico volta ao centro na hora)
function setKnob(g, ox, oy, smooth) {
  if (!g.knob) return;
  g.knob.classList.toggle('ret', !!smooth);
  g.knob.style.transform = ox || oy ? `translate(${ox}px,${oy}px)` : '';
}
function buzz(rel) {
  const ms = rel ? (S.vibrel ? Math.min(14, S.vibms) : 0) : S.vibms;
  if (ms > 0 && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
}
let toastT = 0;
function toast(t) { if (!toastEl) return; toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2600); }

/* ---------- entrada: quem foi tocado ---------- */
function hitsAt(x, y) {
  const out = [];
  for (let i = geoms.length - 1; i >= 0; i--) { const g = geoms[i]; if (!g.hidden && inside(g, x, y, 3)) out.push(g); }
  // o botão de ajustes fica sempre por cima: nenhum botão colocado em cima dele pode tampá-lo
  const gi = out.findIndex(g => g.c.type === 'gear'); if (gi > 0) out.unshift(out.splice(gi, 1)[0]);
  if (!out.length && !edit && S.slop > 0) {
    let best = null, bd = Infinity;
    for (const g of geoms) { if (g.hidden) continue; const d = nd(g, x, y); if (d <= 1 + S.slop && d < bd) { bd = d; best = g; } }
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
  return s.sw ? { sens: s.raw ? 1 : S.swSens, anti: S.swAnti, curve: S.swCurve, win: Math.max(16, S.swSmooth * 2) }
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
    if (s.sw) { camTick(s, k, now); continue; }   // dedo e giroscópio: mira + anel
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
// ---------- câmera pelo deslize, usando o analógico: "mira + anel" ----------
// Feita para ser simples de entender (não imita o mouse):
// - Encostou o dedo: aparece um anel em volta dele.
// - Dentro do anel, a câmera anda junto com o dedo: dedo andando = câmera girando, dedo parado = câmera
//   parada. O anel vai atrás do dedo devagar, então mirar devagar nunca sai do anel.
// - Um puxão grande deixa o dedo fora do anel: aí a câmera continua girando para aquele lado enquanto o
//   dedo fica lá (como empurrar um analógico); quanto mais longe, mais rápido. Voltar para o anel para.
// - Soltar o dedo para tudo na hora.
const RING_LAG = .3;      // segundos que o anel leva para alcançar o dedo (dentro dele)
const RING_RAMP = .2;     // distância (fração da tela) entre a borda do anel e o giro máximo
const AIM_MAX = .85;      // mirando, o analógico vai no máximo até aqui (empurrado todo, GTA/Battlefield aceleram o giro)
function camTick(s, k, now) {
  const dt = Math.min(.05, Math.max(0, (now - s.last) / 1000)); s.last = now;
  const m = minDim(), q = s.q, b = q[q.length - 1];
  const R = S.swRing * m, Rs = RING_RAMP * m;
  let dx = b.x - s.ax, dy = b.y - s.ay, d = Math.hypot(dx, dy);
  if (d <= R) { if (!S.swRingFix) { const f = 1 - Math.exp(-dt / RING_LAG); s.ax += dx * f; s.ay += dy * f; } }   // anel fixo: fica onde o dedo encostou
  else if (d > R + Rs) { const f = (d - R - Rs) / d; s.ax += dx * f; s.ay += dy * f; }   // longe demais: o anel vem junto (voltar o dedo já freia)
  dx = b.x - s.ax; dy = b.y - s.ay; d = Math.hypot(dx, dy);
  const spin = S.swSpin > 0 && d > 1 ? clamp((d - R) / Rs, 0, 1) : 0;
  // mira: velocidade do dedo nos últimos ~40 ms (sem toque novo há 50 ms = dedo parado)
  const ads = holds[6] && holds[6].size > 0 ? S.swAds : 1;   // mirando (LT): sensibilidade própria
  const V = 1.5 * m / (k.sens * ads);
  let rx = 0, ry = 0;
  while (q.length > 2 && q[1].t < now - 250) q.shift();
  if (now - b.t <= 50 && q.length > 1) {
    const span = Math.max(16, Math.min(40, b.t - s.t0)), a = posAt(q, b.t - span), w = span / 1000;
    rx = (b.x - a.x) / w / V; ry = (b.y - a.y) / w / V;
  }
  if (spin) { rx += dx / d * spin * S.swSpin * Math.min(1, ads); ry += dy / d * spin * S.swSpin * Math.min(1, ads); }
  if (!s.raw) ry *= S.swSensY * (S.swInvY ? -1 : 1);   // o giroscópio tem as próprias opções
  const om = Math.hypot(rx, ry);
  let vx = 0, vy = 0;
  if (om > .004 && isFinite(om)) {
    let o = Math.pow(Math.min(1, om), 1 / k.curve);   // desfaz a curva de resposta do jogo
    o = k.anti + (1 - k.anti) * o;                    // pula a zona morta do jogo
    o = Math.min(o, spin ? Math.max(AIM_MAX, S.swSpin) : AIM_MAX);
    vx = rd(rx / om * o); vy = rd(ry / om * o);
  }
  setStick(s.i, s.tok, vx, vy);
  if (!s.raw) camRing(s, R, spin, b);
}
// o anel na tela (Ajustes › Câmera › Mostrar o anel)
function camRing(s, R, spin, b) {
  if (!S.swShow || !layerEl) { camRingDel(s); return; }
  if (!s.ring) {
    s.ring = D.createElement('div'); s.ring.className = 'cring';
    s.ring.innerHTML = '<i></i>';
  }
  if (!s.ring.isConnected) layerEl.appendChild(s.ring);
  const st = s.ring.style;
  st.width = st.height = (2 * R) + 'px';
  st.transform = `translate(${s.ax - R}px,${s.ay - R}px)`;
  st.setProperty('--sp', spin.toFixed(3));
  s.ring.classList.toggle('spin', spin > .02);
  const dot = s.ring.firstChild.style; dot.left = (b.x - s.ax + R) + 'px'; dot.top = (b.y - s.ay + R) + 'px';
}
function camRingDel(s) { if (s.ring) { s.ring.remove(); s.ring = null; } }
function engageDrag(g, i, tok, x, y, sw, raw) {
  const t0 = performance.now(), s = { i, tok, g, sw, t0, q: [{ t: t0, x, y }], ax: x, ay: y, last: t0, raw: !!raw };
  drags.add(s);
  if (!ticking) { ticking = true; requestAnimationFrame(tick); }
  return {
    g,
    move(x, y) {
      s.q.push({ t: performance.now(), x, y });
      if (s.q.length > 120) s.q.splice(0, s.q.length - 120);
    },
    up() { drags.delete(s); camRingDel(s); setStick(i, tok, null); if (g) setKnob(g, 0, 0, true); },   // soltou: para na hora
  };
}
function inSwipe(x, y) {
  if (!S.swipe || !S.enabled) return false;
  if (S.swArea === 'all') return true;
  if (S.swArea === 'custom') { const R = S.swRect, fx = x / W.innerWidth, fy = y / W.innerHeight; return fx >= R.x && fx <= R.x + R.w && fy >= R.y && fy <= R.y + R.h; }
  return x >= W.innerWidth / 2;
}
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
  // no app (por cima do app oficial): sempre o analógico direito. O app do Boosteroid não prende o mouse
  // (o mouse vira uma setinha) e o trackball anda aos trancos, só num eixo por vez
  if (HOST) return false;
  if (S.camMode === 'stick') return false;
  const b = bst(); if (!b) return false;
  return S.camMode === 'mouse' || bstRelative(b);
}
function engageMouse(x, y, raw) {
  const b = bst();
  try { if (!b.EH.isKeyboardAndMouseInitialized && typeof b.EH.initKeyboardAndMouse === 'function') b.EH.initKeyboardAndMouse(); } catch (e) {}
  let lx = x, ly = y, ax = 0, ay = 0, raf = 0;
  const carry = { x: 0, y: 0 };
  const flush = () => {
    raf = 0; if (!ax && !ay) return;
    let m = null; try { m = b.EH.getVideoSurfaceMetrics ? b.EH.getVideoSurfaceMetrics() : null; } catch (e) {}
    const k = ((m && m.movementScaleX) || W.devicePixelRatio || 1) * S.msSens;
    const mx = ax * k, my = ay * k * (raw ? 1 : S.swSensY * (S.swInvY ? -1 : 1)); ax = ay = 0;
    try {
      const p = { type: 'mouse', movementX: mx, movementY: my, surfaceWidth: m && m.surfaceWidth, surfaceHeight: m && m.surfaceHeight, syncLocalPosition: true };
      if (!bstRelative(b) && b.CM.cursorPosition && m && m.surfaceWidth) {   // menus: o dedo move o cursor como um touchpad
        p.X = clamp(b.CM.cursorPosition.X + mx / m.surfaceWidth, 0, 1); p.Y = clamp(b.CM.cursorPosition.Y + my / m.surfaceHeight, 0, 1);
      }
      const d = b.CH.buildMouseMoveData(p);
      // arredonda guardando o resto: movimentos lentos (menos de 1 unidade por quadro) não se perdem
      const fx = (d.offsetX || 0) + carry.x, fy = (d.offsetY || 0) + carry.y;
      d.offsetX = Math.round(fx); d.offsetY = Math.round(fy); carry.x = fx - d.offsetX; carry.y = fy - d.offsetY;
      if (!d.offsetX && !d.offsetY && !('X' in p)) return;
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
// ---------- giroscópio ----------
// Mira: girar o celular move a câmera (como mouse durante a partida, ou analógico direito).
// Volante: inclinar o celular para os lados vira o analógico esquerdo.
let gyroHoldN = 0, gyroSrc = null, gyroPos = { x: 0, y: 0 }, gyroLast = 0, gyroSeen = 0, gyroAngleNow = 0, gyroListening = false;
const scrAngle = () => { try { return (screen.orientation && screen.orientation.angle) || (+W.orientation || 0); } catch (e) { return 0; } };
function gyroActive() {
  if (!started || !S.enabled || S.gyro === 'off' || edit || D.hidden) return false;
  if (S.gyroWhen === 'hold') return gyroHoldN > 0;
  if (S.gyroWhen === 'ads') return holds[6].size > 0;
  return true;
}
// No app (Controle Sobreposto) quem lê o giroscópio é o próprio app (a página, por cima do jogo, quase não recebe o
// sensor): ele manda o giro de cada quadro para __bpadGyro, que move a câmera pelo mesmo sistema da câmera por
// analógico. O script só manda as configurações e diz quando ele deve estar ligado.
const gyroNativeOk = () => !!(HOST && W.ControleApp && typeof W.ControleApp.gyroCfg === 'function');
const gyroNative = () => gyroNativeOk() && S.gyro === 'aim' && !(S.gyroHz !== 'yaw' && S.gyroRollHold);
let gyroCfgSent = '';
function syncGyro() {
  if (!gyroNativeOk()) return;
  const on = started && gyroNative();
  const act = on && gyroActive() && !calib;
  if (on && !act) gyroStopAim();
  const c = on ? { on: true, act, k: 12 * S.gyroSens, ix: !!S.gyroInvX, iy: !!S.gyroInvY, hz: S.gyroHz, map: S.gyroMap, bias: S.gyroBias } : { on: false };
  const j = JSON.stringify(c);
  if (j !== gyroCfgSent) { gyroCfgSent = j; try { W.ControleApp.gyroCfg(j); } catch (e) {} }
}
// o app manda aqui o giro de cada quadro (em pixels de deslize): vira câmera como o dedo no deslize
W.__bpadGyro = (dx, dy) => {
  if (!started || !gyroNative() || !gyroActive() || calib) { gyroStopAim(); syncGyro(); return; }
  if (!gyroSrc) { gyroPos = { x: 0, y: 0 }; gyroSrc = engageSwipe('GY', 0, 0, true); }
  gyroPos.x += +dx || 0; gyroPos.y += +dy || 0; gyroSrc.move(gyroPos.x, gyroPos.y);
};
function gyroStopAim() { if (gyroSrc) { gyroSrc.up(); gyroSrc = null; } gyroTilt0 = null; }
let gyroTilt0 = null;
// inclinação "de volante" (graus): quanto a tela está girada em torno do eixo que sai dela
function tiltDeg(a, ang) {
  if (!a || a.x == null) return null;
  const d = ang === 90 ? Math.atan2(a.y, a.x) : ang === 270 ? Math.atan2(-a.y, -a.x) : ang === 180 ? Math.atan2(a.x, -a.y) : Math.atan2(-a.x, a.y);
  return d * 180 / Math.PI;
}
const wrap180 = t => t > 180 ? t - 360 : t < -180 ? t + 360 : t;
// ---------- calibração do giroscópio (aprende o desvio e os eixos do celular) ----------
let calib = null;
const AX = ['alpha', 'beta', 'gamma'];
// no app (Controle Sobreposto) a calibração usa o sensor lido pelo próprio app: a página quase não recebe o
// sensor quando está por cima do jogo (por isso o giro para a direita não era percebido)
const calibNat = () => { try { return calib && calib.nat ? JSON.parse(W.ControleApp.gyroCalibRead() || 'null') : null; } catch (e) { return null; } };
const calibNatReset = () => { try { if (calib && calib.nat) W.ControleApp.gyroCalibReset(); } catch (e) {} };
const calibNatOff = () => { try { if (gyroNativeOk() && typeof W.ControleApp.gyroCalib === 'function') W.ControleApp.gyroCalib(false); } catch (e) {} };
function calibFeed(e) {
  const r = e.rotationRate, c = calib; if (!r || r.alpha == null || !c.on || c.nat) return;
  const now = performance.now(), dt = c.last ? Math.min(.05, (now - c.last) / 1000) : 0; c.last = now;
  for (const k of AX) {
    if (c.step === 1) c.bias[k] += +r[k] || 0;
    else c.sum[k] += ((+r[k] || 0) - c.avg[k]) * dt;   // ângulo girado em cada eixo
  }
  c.n++;
}
function calibMsg(t, sub) {
  dlg('Calibrar giroscópio', `<p style="font-size:17px;color:#fff">${t}</p>${sub ? `<p>${sub}</p>` : ''}`, [['Cancelar', 'calibcancel']]);
}
function calibStart() {
  calib = { step: 1, on: false, bias: { alpha: 0, beta: 0, gamma: 0 }, sum: { alpha: 0, beta: 0, gamma: 0 }, n: 0, last: 0 };
  try { calib.nat = gyroNativeOk() && typeof W.ControleApp.gyroCalib === 'function' && !!W.ControleApp.gyroCalib(true); } catch (e) { calib.nat = false; }
  syncGyro();
  gyroStopAim(); gyroListen(); if (!gyroListening) { W.addEventListener('devicemotion', onMotion); gyroListening = true; }
  calibMsg('1 de 4 · Segure o celular parado, na posição de jogar.', 'Medindo o desvio do sensor…');
  calib.t = setTimeout(() => { calib.on = true; calibNatReset(); calib.t = setTimeout(calibNext, 1300); }, 500);
}
function calibPhase(step, title, sub) {
  const c = calib; c.step = step; c.on = false; c.last = 0; c.sum = { alpha: 0, beta: 0, gamma: 0 };
  calibMsg(title, sub);
  c.t = setTimeout(() => { if (calib !== c) return; c.on = true; calibNatReset(); calibMsg(title, 'Agora! Movendo…'); c.t = setTimeout(calibNext, 2200); }, 1200);
}
function calibNext() {
  const c = calib; if (!c) return; c.on = false;
  const nr = calibNat();
  if (nr && c.step === 1) { c.n = nr.n; for (const k of AX) c.bias[k] = nr.t > 0 ? nr[k] / nr.t * nr.n : 0; }   // vira média abaixo
  else if (nr) for (const k of AX) c.sum[k] = nr[k] - (c.avg ? c.avg[k] * nr.t : 0);
  if (c.step === 1) {
    if (c.n < 10) { calib = null; calibNatOff(); gyroListen(); return dlg('Calibrar giroscópio', '<p>O sensor não mandou dados. Este celular ou navegador pode não ter giroscópio disponível.</p>', [['Fechar', 'dlgclose']]); }
    c.avg = {}; for (const k of AX) c.avg[k] = c.bias[k] / c.n;
    return calibPhase(2, '2 de 4 · Gire o celular devagar para a DIREITA.', 'Como se virasse o corpo para a direita, mantendo a tela de frente para você.');
  }
  const best = (skip) => AX.filter(k => k !== skip).reduce((a, b) => Math.abs(c.sum[b]) > Math.abs(c.sum[a]) ? b : a);
  if (c.step === 2) {
    const k = best(); if (Math.abs(c.sum[k]) < 8) return calibPhase(2, '2 de 4 · Não percebi o giro. Gire para a DIREITA de novo, um pouco mais.', '');
    c.x = [k, Math.sign(c.sum[k])];
    return calibPhase(3, '3 de 4 · Incline o topo do celular para TRÁS, para longe de você.', 'Como quem aponta a câmera do celular para cima: a parte de cima da tela vai para longe de você.');
  }
  if (c.step === 3) {
    const k = best(c.x[0]); if (Math.abs(c.sum[k]) < 8) return calibPhase(3, '3 de 4 · Não percebi a inclinação. Incline o topo para TRÁS (para longe de você) de novo, um pouco mais.', '');
    c.y = [k, -Math.sign(c.sum[k])];
    return calibPhase(4, '4 de 4 · Incline o celular para a DIREITA, como se virasse um volante.', 'Mantenha a tela de frente para você.');
  }
  const k4 = AX.find(k => k !== c.x[0] && k !== c.y[0]);
  if (Math.abs(c.sum[k4]) < 8) return calibPhase(4, '4 de 4 · Não percebi. Incline para a DIREITA de novo, como um volante.', '');
  S.gyroMap = { x: c.x, y: c.y, r: [k4, Math.sign(c.sum[k4])], ang: ((scrAngle() % 360) + 360) % 360 };
  S.gyroBias = c.avg; S.gyroInvX = false; S.gyroInvY = false;
  calib = null; calibNatOff(); save(); gyroListen(); syncGyro();
  dlg('Calibrar giroscópio', '<p style="color:#fff">Pronto! O giroscópio aprendeu os movimentos do seu celular.</p><p>Se ainda andar sozinho, calibre de novo com o celular bem parado no passo 1.</p>', [['OK', 'dlgclose', 'pri']]);
  if (pmode) openPanel(pmode);
}
function calibCancel() { if (calib) { clearTimeout(calib.t); calib = null; } calibNatOff(); closeDlg(); gyroListen(); syncGyro(); }

function onMotion(e) {
  gyroSeen = performance.now();
  if (calib) { calibFeed(e); return; }
  const ang = ((scrAngle() % 360) + 360) % 360;
  if (S.gyro === 'wheel') {
    const deg = tiltDeg(e.accelerationIncludingGravity, ang); if (deg == null) return;
    gyroAngleNow = deg;
    if (!gyroActive()) { setStick(0, 'GYW', null); return; }
    let t = gyroAngleNow - S.gyroCenter; if (t > 180) t -= 360; if (t < -180) t += 360;
    if (S.gyroInvX) t = -t;
    const v = Math.abs(t) <= S.gyroDz ? 0 : clamp((Math.abs(t) - S.gyroDz) / Math.max(1, S.gyroAngle - S.gyroDz), 0, 1) * Math.sign(t);
    setStick(0, 'GYW', rd(v), 0);
    return;
  }
  if (S.gyro !== 'aim') return;
  syncGyro();
  if (gyroNative()) { gyroLast = 0; return; }   // o app lê o giroscópio e manda por __bpadGyro
  if (!gyroActive()) { gyroStopAim(); gyroLast = 0; return; }
  const r = e.rotationRate; if (!r || r.alpha == null) return;
  const now = performance.now(), dt = gyroLast ? Math.min(.05, (now - gyroLast) / 1000) : 0; gyroLast = now;
  if (!dt) return;
  // velocidade de giro (graus/s): rx > 0 = câmera para a direita, ry > 0 = câmera para baixo
  const Bi = S.gyroBias || {}, val = k => (+r[k] || 0) - (+Bi[k] || 0), M = S.gyroMap;
  let yaw, ry, roll;
  if (M && M.x && M.y) {
    // eixos aprendidos na calibração; com a tela virada 180°, os eixos do plano da tela trocam de sinal
    const flip = ((((ang - (M.ang || 0)) % 360) + 360) % 360) === 180 ? -1 : 1, f = k => k === 'alpha' ? 1 : flip;
    yaw = val(M.x[0]) * M.x[1] * f(M.x[0]); ry = val(M.y[0]) * M.y[1] * f(M.y[0]);
    if (M.r) roll = val(M.r[0]) * M.r[1] * f(M.r[0]);
    else { const k3 = AX.find(k => k !== M.x[0] && k !== M.y[0]); roll = k3 === 'alpha' ? -val('alpha') : 0; }
  } else {
    // sem calibração: como apontar a câmera do celular (topo para longe de você = olhar para cima)
    if (ang === 90) { yaw = -val('beta'); ry = -val('gamma'); }
    else if (ang === 270) { yaw = val('beta'); ry = val('gamma'); }
    else if (ang === 180) { yaw = val('gamma'); ry = -val('beta'); }
    else { yaw = -val('gamma'); ry = val('beta'); }
    roll = -val('alpha');   // inclinar para a direita (sentido horário) = câmera para a direita
  }
  const soft = t => { const a = Math.abs(t); return a < .7 ? 0 : Math.sign(t) * (a - .7); };   // tira o tremor sem dar tranco
  // para os lados: girar (como apontar uma câmera), inclinar (como um volante) ou os dois
  let rx = S.gyroHz === 'roll' ? 0 : soft(yaw);
  if (S.gyroHz !== 'yaw') {
    if (S.gyroRollHold) {
      // volante de verdade: inclinado, continua virando; reto (posição de quando a mira começou), para
      const td = tiltDeg(e.accelerationIncludingGravity, ang);
      if (td != null) {
        if (gyroTilt0 == null) gyroTilt0 = td;
        const t = wrap180(td - gyroTilt0), a2 = Math.abs(t);
        rx += a2 <= S.gyroDz ? 0 : clamp((a2 - S.gyroDz) / Math.max(1, S.gyroAngle - S.gyroDz), 0, 1) * Math.sign(t) * S.gyroTurn;
      }
    } else rx += soft(roll);
  }
  ry = soft(ry);
  const k = 12 * S.gyroSens * dt;   // 1 grau = 12 px de deslize (sensibilidade 1)
  const dx = rx * k * (S.gyroInvX ? -1 : 1), dy = ry * k * (S.gyroInvY ? -1 : 1);
  if (!gyroSrc) { gyroPos = { x: 0, y: 0 }; gyroSrc = engageSwipe('GY', 0, 0, true); }
  gyroPos.x += dx; gyroPos.y += dy; gyroSrc.move(gyroPos.x, gyroPos.y);
}
function gyroListen() {
  const want = started && S.gyro !== 'off';
  if (want && !gyroListening) { W.addEventListener('devicemotion', onMotion); gyroListening = true; }
  if (!want && gyroListening) { W.removeEventListener('devicemotion', onMotion); gyroListening = false; gyroStopAim(); setStick(0, 'GYW', null); }
}

// ---------- manter a tela ligada enquanto os botões estão na tela ----------
let wakeLock = null, wakePending = false, bridgeState = null;
const wakeWanted = () => started && S.keepOn && S.enabled && S.visible && !D.hidden;
function updWake() {
  const want = wakeWanted();
  try { if (W.ControleApp && W.ControleApp.keepScreenOn) { if (bridgeState !== want) { bridgeState = want; W.ControleApp.keepScreenOn(!!want); } return; } } catch (e) {}
  try {
    if (want && !wakeLock && !wakePending && navigator.wakeLock) {
      wakePending = true;
      navigator.wakeLock.request('screen').then(l => {
        wakePending = false; wakeLock = l;
        l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; });
        if (!wakeWanted()) { wakeLock = null; l.release().catch(() => {}); }
      }).catch(() => { wakePending = false; });
    }
    if (!want && wakeLock) { const l = wakeLock; wakeLock = null; l.release().catch(() => {}); }
  } catch (e) {}
}

// ---------- ping e FPS (lidos da conexão de vídeo do streaming) ----------
const pcs = new Set();
function hookPC() {
  const O = W.RTCPeerConnection;
  if (!O || O.__bpad) return;
  const P = function (...a) {
    const pc = new O(...a); pcs.add(pc);
    try { pc.addEventListener('track', e => lowLat(e.receiver)); } catch (e) {}
    return pc;
  };
  P.prototype = O.prototype; try { Object.setPrototypeOf(P, O); } catch (e) {}
  P.__bpad = true;
  try { W.RTCPeerConnection = P; if (W.webkitRTCPeerConnection) W.webkitRTCPeerConnection = P; } catch (e) {}
}
// O cliente web do Boosteroid deixa o buffer de recepção do vídeo (jitter buffer) no automático,
// que segura alguns quadros para evitar engasgos. Com "Reduzir atraso do vídeo", pedimos o mínimo.
function lowLat(r) {
  try {
    if (!r || !r.track || r.track.kind !== 'video') return;
    const v = S && S.lowLat ? 0 : null;
    if ('jitterBufferTarget' in r) { if (r.jitterBufferTarget !== v) r.jitterBufferTarget = v; }
    else if ('playoutDelayHint' in r) { if (r.playoutDelayHint !== v) r.playoutDelayHint = v; }
  } catch (e) {}
}
function lowLatAll() { for (const pc of pcs) { try { pc.getReceivers().forEach(lowLat); } catch (e) {} } }
// ---------- estatísticas do vídeo (uma leitura por segundo, usada pelo HUD e pelo anti-lag) ----------
const ST = { rtt: null, fps: null, buf: null, codec: null, res: null, mbps: null, loss: 0, lag: 0, hot: -1 };
let stPrev = null, stBusy = false;
// "celular atrasando": quanto as tarefas da página atrasam (celular quente ou sobrecarregado atrasa tudo,
// inclusive o envio dos comandos e a medição de ms do site)
let loopT = 0, loopMax = 0;
function loopBeat() { const n = performance.now(); if (loopT) loopMax = Math.max(loopMax, n - loopT - 200); loopT = n; }
async function statsTick() {
  if (stBusy) return; stBusy = true;
  try {
    let rtt = null, fps = null, codec = null, res = null, bytes = 0, lost = 0, got = 0, jd = 0, je = 0, fd = 0, has = false;
    for (const pc of [...pcs]) {
      if (pc.connectionState === 'closed') { pcs.delete(pc); continue; }
      try {
        const st = await pc.getStats();
        st.forEach(r => {
          if (r.type === 'candidate-pair' && r.currentRoundTripTime != null && (r.nominated || r.selected || r.state === 'succeeded')) rtt = Math.round(r.currentRoundTripTime * 1000);
          if (r.type !== 'inbound-rtp' || !(r.kind === 'video' || r.mediaType === 'video')) return;
          has = true;
          const c = r.codecId && st.get(r.codecId);
          if (c && c.mimeType) codec = c.mimeType.replace(/^video\//i, '').replace(/^h26([45])$/i, 'H.26$1').replace(/^hevc$/i, 'H.265');
          if (r.frameWidth && r.frameHeight) res = r.frameHeight + 'p';
          if (r.framesPerSecond != null) fps = Math.round(r.framesPerSecond);
          bytes += r.bytesReceived || 0; lost += r.packetsLost || 0; got += r.packetsReceived || 0;
          jd += r.jitterBufferDelay || 0; je += r.jitterBufferEmittedCount || 0; fd += r.framesDecoded || 0;
        });
      } catch (e) {}
    }
    const now = performance.now(), p = stPrev;
    ST.rtt = rtt; ST.codec = codec; ST.res = res;
    if (has) {
      if (p && now > p.t) {
        const dt = (now - p.t) / 1000;
        ST.mbps = bytes >= p.bytes ? (bytes - p.bytes) * 8 / dt / 1e6 : null;
        const dl = Math.max(0, lost - p.lost), dg = Math.max(0, got - p.got); ST.loss = dl + dg ? dl / (dl + dg) : 0;
        ST.buf = je > p.je ? Math.round((jd - p.jd) / (je - p.je) * 1000) : null;
        if (fps == null && fd >= p.fd) fps = Math.round((fd - p.fd) / dt);
      }
      stPrev = { t: now, bytes, lost, got, jd, je, fd };
    }
    ST.fps = fps;
    ST.lag = Math.max(0, Math.round(loopMax)); loopMax = 0;
    try { ST.hot = W.ControleApp && W.ControleApp.thermal ? +W.ControleApp.thermal() : -1; } catch (e) { ST.hot = -1; }
  } finally { stBusy = false; }
}
function updHud() {
  if (!hudEl) return;
  hudEl.hidden = !S.hud || !started; if (hudEl.hidden) return;
  const pos = { tl: 'left:8px;top:6px', tr: 'right:8px;top:6px', bl: 'left:8px;bottom:6px', br: 'right:8px;bottom:6px' }[S.hudPos] || 'left:8px;top:6px';
  hudEl.style.cssText = pos;
  const { rtt, fps, buf, codec, res, mbps } = ST;
  const ms = Math.max(rtt || 0, ABR.v || 0) || null;
  const col = ms == null ? '#888' : ms < 60 ? '#4ade80' : ms < 120 ? '#facc15' : '#f87171';
  const x = [];
  if (ABR.v != null && ABR.v > (rtt || 0) + 20) x.push('site ' + ABR.v + ' ms');   // o ms que o HUD do Boosteroid mostra
  if (ST.lag >= 40) x.push('celular atrasando ' + ST.lag + ' ms');
  if (ST.hot >= 2) x.push(ST.hot >= 3 ? 'celular muito quente' : 'celular quente');
  if (ST.loss > .005) x.push('perda ' + (ST.loss * 100).toFixed(1) + '%');
  if (S.antiLag && ABR.user && ABR.cap < ABR.user) x.push('anti-lag ' + String(ABR.cap).replace('.', ',') + '/' + ABR.user + ' Mbps');
  hudEl.innerHTML = `<i style="background:${col}"></i><span>${rtt == null ? 'Ping —' : 'Ping ' + rtt + ' ms'} · ${fps == null ? '— FPS' : fps + ' FPS'}${buf == null ? '' : ' · buffer ' + buf + ' ms'}${codec ? ' · ' + codec : ''}${res ? ' ' + res : ''}${mbps == null ? '' : ' · ' + mbps.toFixed(1) + ' Mbps'}${x.length ? ' · ' + x.join(' · ') : ''}</span>`;
}

// ---------- anti-lag: taxa do vídeo automática ----------
// No navegador o Boosteroid manda o vídeo numa taxa FIXA (a do menu dele; no celular, 7 Mbps se ninguém mexeu)
// e não tem ajuste automático no lado do navegador. Quando a imagem fica pesada (começo de partida,
// explosões, fumaça) e a taxa passa do que o Wi-Fi aguenta naquele momento, os pacotes fazem fila no
// roteador e o ms sobe junto (vídeo e comandos). O app oficial se ajusta sozinho. Aqui fazemos igual: a cada
// segundo lemos o ms que o próprio site mede (a "Latência" do HUD dele); se subir, pedimos ao servidor uma
// taxa menor (o mesmo pedido do controle de taxa do menu do site) e, com o ms normal, voltamos aos poucos.
// O "normal" é o menor ms dos últimos 10 minutos (um ms alto que dura não vira o normal).
// Só baixa a taxa quando o atraso é da rede (o ping da conexão de vídeo também subiu, ou está perdendo
// pacotes). Se o atraso é do celular (quente ou sobrecarregado), baixar a taxa não adianta: não mexe.
// Se baixou até o mínimo e o ms não caiu em 40 s, a causa não é a taxa: volta a taxa ao normal aos poucos.
const ABR = { ws: null, lat: [], hist: [], ice: [], cap: 0, user: 0, bad: 0, good: 0, lastDown: 0, lastUp: 0, floorAt: 0, giveUp: false, v: null, base: null, cause: '' };
const bglob = n => { try { return n === 'SessionHandler' ? (typeof SessionHandler !== 'undefined' ? SessionHandler : null) : (typeof menu !== 'undefined' ? menu : null); } catch (e) { return null; } };   // eslint-disable-line no-undef
function abrHookWS(sh) {
  const ws = sh && sh.controlWebsocket;
  if (!ws || ABR.ws === ws || typeof ws.addEventListener !== 'function') return;
  ABR.ws = ws;
  try {
    ws.addEventListener('message', e => {
      const d = e.data;
      if (typeof d !== 'string' || d.indexOf('"time"') < 0) return;
      try {
        const m = JSON.parse(d);
        if (m && m.time && ((m.type === 'stream' && m.action === 'bitrate') || m.type === 'controller' || m.type === 'mouse' || m.type === 'keyboard')) {
          const v = Date.now() - m.time; if (v >= 0 && v < 5000 && ABR.lat.length < 200) ABR.lat.push(v);
        }
      } catch (er) {}
    });
  } catch (e) {}
}
function userCap() {
  const mn = bglob('menu');
  try { if (mn && mn.resolveBitrateValue) { const v = +mn.resolveBitrateValue({ fallbackToMobileDefault: true, fallbackToMaxBitrate: true }); if (v > 0) return v; } } catch (e) {}
  return 0;
}
function abrSend(mbps) { const sh = bglob('SessionHandler'); try { if (sh && sh.sendEvents) sh.sendEvents({ type: 'stream', action: 'bitrate_max', value: Math.round(mbps * 1e6) }); } catch (e) {} }
const r1 = v => Math.round(v * 10) / 10;
const minOf = (a, t0) => { let m = Infinity; for (const h of a) if (h.t >= t0 && h.v < m) m = h.v; return m === Infinity ? null : m; };
function abrUp(now, step) {
  if (ABR.cap >= ABR.user) return;
  ABR.cap = Math.min(ABR.user, r1(ABR.cap + Math.max(step, ABR.cap * .1))); abrSend(ABR.cap); ABR.lastUp = now;
}
function abrTick() {
  const sh = bglob('SessionHandler'); if (!onBoost || !sh) { ABR.lat = []; return; }
  abrHookWS(sh);
  const now = Date.now();
  let v = null;
  if (ABR.lat.length) { const l = ABR.lat.sort((a, b) => a - b); v = l[l.length >> 1]; }
  ABR.lat = [];
  if (v != null) ABR.hist.push({ t: now, v });
  if (ST.rtt != null) ABR.ice.push({ t: now, v: ST.rtt });
  while (ABR.hist.length && ABR.hist[0].t < now - 600000) ABR.hist.shift();
  while (ABR.ice.length && ABR.ice[0].t < now - 600000) ABR.ice.shift();
  if (v != null) ABR.v = v;
  const user = userCap(); if (!user) return;
  if (user !== ABR.user) { ABR.user = user; ABR.cap = user; ABR.bad = ABR.good = 0; ABR.giveUp = false; }   // primeira vez, ou você mudou a taxa no menu do site
  if (!S.antiLag) { if (ABR.cap < ABR.user) { ABR.cap = ABR.user; abrSend(ABR.cap); } ABR.cause = ''; return; }
  if (v == null || ABR.hist.length < 5) return;
  const base = minOf(ABR.hist, 0); ABR.base = base;
  const hi = base + Math.max(25, base * .6), ok = base + Math.max(12, base * .3);
  if (v > hi) {
    // de onde vem o atraso?
    const iceBase = minOf(ABR.ice, 0);
    const iceUp = ST.rtt != null && iceBase != null && ABR.ice.length > 3 ? ST.rtt > iceBase + Math.max(20, iceBase * .5) : null;
    const net = iceUp === true || ST.loss > .02;
    ABR.cause = net || (iceUp === null && ST.lag < 40) ? 'rede' : ST.lag >= 40 || ST.hot >= 2 ? 'celular' : 'site';
    ABR.good = 0;
    if (ABR.cause !== 'rede' || ABR.giveUp) {   // baixar a taxa não resolve: volta devagar ao normal
      ABR.bad = 0; if (now - ABR.lastUp > 5000) abrUp(now, 1); return;
    }
    const floor = Math.max(2, r1(ABR.user * .35));
    if (ABR.cap <= floor) { if (!ABR.floorAt) ABR.floorAt = now; if (now - ABR.floorAt > 40000) ABR.giveUp = true; return; }
    if (++ABR.bad >= 2 && now - ABR.lastDown > 3000) {
      const n = Math.max(floor, r1(Math.min(ABR.cap * .7, ST.mbps > .5 ? ST.mbps * .8 : ABR.cap * .7)));
      if (n < ABR.cap - .3) { ABR.cap = n; abrSend(n); ABR.lastDown = now; ABR.bad = 0; if (n <= floor) ABR.floorAt = now; }
    }
  } else if (v <= ok) {   // ms normal: sobe a taxa de volta aos poucos (mais devagar logo depois de uma queda)
    ABR.bad = 0; ABR.cause = ''; ABR.floorAt = 0; ABR.giveUp = false;
    if (ABR.cap < ABR.user && ++ABR.good >= (now - ABR.lastDown < 30000 ? 10 : 5)) { abrUp(now, 1); ABR.good = 0; }
  } else { ABR.bad = 0; ABR.good = 0; }
}
function abrReset() { if (ABR.user && ABR.cap < ABR.user) abrSend(ABR.user); ABR.cap = ABR.user; }
// avisa o app (Controle na Tela) quantos quadros por segundo o jogo usa: a tela fica em 60 Hz para 60 FPS
// (120 Hz à toa só esquenta o celular)
let fpsSent = 0;
function tellFps() {
  try {
    if (!W.ControleApp || !W.ControleApp.setFps) return;
    const f = +(localStorage.getItem('fpsRateValue') || 60) || 60;
    if (f !== fpsSent) { fpsSent = f; W.ControleApp.setFps(f); }
  } catch (e) {}
}

// ---------- perfil automático por jogo ----------
let curGame = null;
function gameInfo() {
  try {
    if (typeof SessionHandler === 'undefined' || !SessionHandler.appID) return null;
    let name = null;
    try { const m = /^(.*?)\. Boosteroid Cloud Gaming/.exec((typeof Share !== 'undefined' && Share.defDescription) || ''); if (m) name = m[1]; } catch (e) {}
    return { id: String(SessionHandler.appID), name: name || 'Jogo ' + SessionHandler.appID };
  } catch (e) { return null; }
}
function checkGame() {
  const gi = gameInfo(); if (!gi || gi.id === curGame) return;
  curGame = gi.id;
  const p = S.autoProf[gi.id];
  if (p && DB.prof[p] && DB.cur !== p) { DB.cur = p; sel = null; hist = []; releaseAll(); render(); save(); toast('Perfil "' + p + '" para ' + gi.name); }
}

// ---------- roda do botão central (no app) ----------
const WI = {
  perfis: SV('<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9h17M8 13.5h8M8 16.5h5"/>'),
  giro: SV('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M3.5 11.5l6-.5M14.5 11l6 .5M12 14.5v6"/>'),
  teclado: SV('<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 9.5h1M9.5 9.5h1M13 9.5h1M16.5 9.5h1M6 12.5h1M9.5 12.5h1M13 12.5h1M16.5 12.5h1M8 15.5h8"/>'),
  mouse: SV('<path d="M6 3.5v14l3.8-3.4 2.6 6 2.6-1.2-2.6-5.8H17z"/>'),
  minimizar: SV('<path d="M5 19h14M12 4v10M7.5 9.5L12 14l4.5-4.5"/>'),
};
function wheelItems() {
  const it = [['edit', 'Personalizar', ICON.gear], ['perfis', 'Perfis', WI.perfis], ['giro', 'Giroscópio', WI.giro]];
  if (HOST && HOST.keyboard) it.push(['teclado', 'Teclado', WI.teclado]);
  if (HOST && HOST.mouse) it.push(['mouse', 'Mouse', WI.mouse]);
  it.push(['minimizar', HOST && HOST.minimize ? 'Minimizar' : S.visible ? 'Ocultar' : 'Mostrar', WI.minimizar]);
  ((HOST && HOST.extra) || []).forEach((x, i) => it.push(['x' + i, x[0], WI.perfis]));
  return it;
}
function openWheel(g) {
  if (!wheelEl) return;
  const it = wheelItems(), n = it.length, Ht = W.innerHeight;
  const R = Math.max(130, Math.min(210, minDim() * .42)), up = g.cy > Ht * .55;
  let h = `<div class="fan" style="left:${g.cx - R - 60}px;top:${g.cy - R - 60}px;width:${2 * R + 120}px;height:${2 * R + 120}px"></div>`;
  it.forEach(([k, t, ic], i) => {
    const a = (172 - i * (164 / Math.max(1, n - 1))) * Math.PI / 180 * (up ? -1 : 1);
    const x = g.cx + Math.cos(a) * R, y = g.cy + Math.sin(a) * R;
    h += `<div class="wi" data-a="wheel" data-v="${k}" style="left:${x - 38}px;top:${y - 32}px">${ic}<span>${esc(t)}</span></div>`;
  });
  wheelEl.innerHTML = h;
  wheelEl.hidden = false;
  hostUI();
}
function closeWheel() { if (wheelEl) { wheelEl.hidden = true; wheelEl.innerHTML = ''; } hostUI(); }
function wheelAction(v, el) {
  closeWheel();
  if (v === 'edit') return doAction('edit', el);
  if (v === 'perfis') { ptab.g = 'perfis'; return openPanel('g'); }
  if (v === 'giro') {
    ptab.g = 'cam'; openPanel('g');
    const sc = Array.from(panelEl.querySelectorAll('.sec')).find(e => e.textContent === 'Giroscópio');
    if (sc) panelEl.scrollTop = sc.offsetTop - 70;
    return;
  }
  if (v === 'teclado') return HOST.keyboard();
  if (v === 'mouse') return HOST.mouse();
  if (v === 'minimizar') { if (HOST && HOST.minimize) return HOST.minimize(); S.visible = !S.visible; save(); render(); return; }
  if (v[0] === 'x' && HOST && HOST.extra) { const x = HOST.extra[+v.slice(1)]; if (x) x[1](); }
}
/** Avisa o app quando um painel/edição está aberto (lá a janela precisa pegar o teclado para digitar). */
function hostUI() {
  if (!HOST || !HOST.ui) return;
  const o = !!(pmode || edit || (dlgEl && !dlgEl.hidden) || (drawEl && !drawEl.hidden));
  if (o !== hostOpen) { hostOpen = o; try { HOST.ui(o); } catch (e) {} }
}
function startDraw() { closePanel(); drawEl.hidden = false; drawEl.querySelector('.rect').hidden = true; hostUI(); }
function drawRect(x0, y0, x1, y1) {
  const r = drawEl.querySelector('.rect'); r.hidden = false;
  r.style.left = Math.min(x0, x1) + 'px'; r.style.top = Math.min(y0, y1) + 'px'; r.style.width = Math.abs(x1 - x0) + 'px'; r.style.height = Math.abs(y1 - y0) + 'px';
}
function finishDraw(x0, y0, x1, y1, cancel) {
  drawEl.hidden = true; hostUI();
  const Wd = W.innerWidth, Ht = W.innerHeight, w = Math.abs(x1 - x0) / Wd, h = Math.abs(y1 - y0) / Ht;
  if (cancel || w < .08 || h < .08) { toast('Área pequena demais. Tente de novo.'); openPanel('g'); return; }
  S.swRect = { x: rd(Math.min(x0, x1) / Wd), y: rd(Math.min(y0, y1) / Ht), w: rd(w), h: rd(h) }; S.swArea = 'custom'; S.swipe = true;
  save(); render(); openPanel('g'); toast('Área de deslize salva.');
}
const engageSwipe = (pid, x, y, raw) => useMouse() ? engageMouse(x, y, raw) : engageDrag(null, 1, 'SW:' + pid, x, y, true, raw);
function engage(g, pid, x, y, fl) {
  const c = g.c, tok = c.id + ':' + pid, d = +c.delay || 0, id = c.id;
  pressVis(id, 1);
  if (c.type === 'button') {
    buzz();
    if (c.vkb) { vkbToggle(); return { move() {}, up() { pressVis(id, -1); } }; }
    if (c.rot) return { move() {}, up() { pressVis(id, -1); rotSet(!isPortrait()); } };   // ao soltar: o navegador só deixa tela cheia depois de um toque completo
    if (!c.kb && c.btn === HIDE_BTN) {   // mostra/oculta os botões; escondidos, os toques vão direto para o jogo
      if (HOST && !edit) { openWheel(g); return { move() {}, up() { pressVis(id, -1); } }; }   // no app: abre a roda de opções
      if (!edit) { S.visible = !S.visible; if (S.visible) { vkbToggle(false); if (rotByUs && isPortrait()) rotSet(false); } save(); render(); }
      return { move() {}, up() { pressVis(id, -1); } };
    }
    // a função principal (com o atraso do botão) + "apertar junto" (cada uma com o seu atraso)
    const all = [[outOf(c), d, !!c.onRel]].concat((c.combo || []).map(x => [x.o, x.d, !!x.rel]));
    // itens "Só ao soltar": nada ao apertar; ao soltar dão um toque rápido (relMs)
    const outs = [], rels = [];
    all.forEach(([o, dd, r], i) => (r ? rels : outs).push([o, dd, i]));
    const gy = !!c.gyro; if (gy) { gyroHoldN++; syncGyro(); }
    const relTap = () => rels.forEach(([o, dd, i]) => later(dd, () => { const t = 'R:' + id + '#' + i + ':' + (++relSeq); outSet(o, t, true); setTimeout(() => outSet(o, t, false), c.relMs || 80); }));
    const done = () => { pressVis(id, -1); if (gy) { gyroHoldN = Math.max(0, gyroHoldN - 1); syncGyro(); } relTap(); };
    if (c.mode === 'toggle') {
      const st = latch[id] = !latch[id]; vis(id);
      outs.forEach(([o, dd, i]) => later(dd, () => outSet(o, 'L:' + id + '#' + i, st)));
      return { move() {}, up: done };
    }
    if (c.mode === 'turbo') {
      const ivs = [], per = Math.max(16, 500 / (c.turbo || 10));
      outs.forEach(([o, dd, i]) => later(dd, () => { let st = true; outSet(o, tok + '#' + i, true); ivs[i] = setInterval(() => { st = !st; outSet(o, tok + '#' + i, st); }, per); }));
      return { move() {}, up() { done(); outs.forEach(([o, dd, i]) => later(dd, () => { clearInterval(ivs[i]); outSet(o, tok + '#' + i, false); })); } };
    }
    outs.forEach(([o, dd, i]) => later(dd, () => outSet(o, tok + '#' + i, true)));
    return { move() {}, up() { done(); buzz(true); outs.forEach(([o, dd, i]) => later(dd, () => outSet(o, tok + '#' + i, false))); } };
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
  // flutuante (LS/RS flutuante ligado, ou vindo de área vazia / botão de câmera): o círculo vem para o dedo
  const flo = fl || c.smode === 'float' || fzOn(c.stick);
  const fzh = fzOn(c.stick);   // flutuante: fica invisível e só aparece quando o dedo começa a arrastar
  if (!fzh) g.el.classList.remove('fzh');
  if (c.smode === 'drag' && !fl && !fzh) {
    const h = engageDrag(g, i, tok, x, y, false);
    return { move: h.move, up() { h.up(); pressVis(id, -1); } };
  }
  // o analógico conta o movimento a partir de onde o dedo encostou (a bolinha não pula para o dedo);
  // no modo Flutuante o círculo também vai para onde o dedo encostou
  const cx = x, cy = y;
  g.el.classList.remove('ret');
  if (flo) place(g, x, y);
  const upd = (x, y) => {
    let dx = x - cx, dy = y - cy; const m = Math.hypot(dx, dy);
    if (fzh && m > 4) g.el.classList.remove('fzh');
    if (m > maxD) { dx *= maxD / m; dy *= maxD / m; }
    setKnob(g, dx, dy);
    const [vx, vy] = shape(dx / maxD, dy / maxD, c);
    setStick(i, tok, vx, vy);
  };
  upd(x, y);
  return { move: upd, up() {
    setStick(i, tok, null); setKnob(g, 0, 0, true);
    if (flo) { g.el.classList.add('ret'); place(g, g.cx, g.cy); }   // o círculo também volta deslizando
    pressVis(id, -1);
    if (fzh && !((touchN[id] || 0) > 0)) g.el.classList.add('fzh');
  } };
}

const fzOn = side => !!(side ? S.fzR : S.fzL);
// o analógico flutuante deste lado, se não estiver sendo usado por outro dedo
const fzStick = side => geoms.find(g => g.c.type === 'stick' && g.c.stick === side && !g.hidden && !((touchN[g.c.id] || 0) > 0)) || null;
const engageFloat = (g, pid, x, y) => Object.assign(engage(g, pid, x, y, true), { g });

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
  if (find(p, '.drawov')) { act.set(id, { k: 'draw', x0: x, y0: y }); drawRect(x, y, x, y); return; }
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
  const fz = !hits.length && find(p, '.fzn');
  if (fz) {
    if (!firstTouch && connected) { firstTouch = true; fire('gamepadconnected'); }
    const g = fzStick(+fz.dataset.fz);
    if (g) act.set(id, { k: 'play', items: [engageFloat(g, id, x, y)] });
    else if (inSwipe(x, y)) act.set(id, { k: 'play', items: [engageSwipe(id, x, y)] });   // o analógico já está com outro dedo
    return;
  }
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
  // com o RS flutuante ligado, o mesmo dedo vira o RS flutuante (o círculo aparece no dedo)
  if (chain.some(g => g.c.cam) || (chain[chain.length - 1].c.pass && inSwipe(x, y))) {
    const rg = S.fzR && fzStick(1);
    items.push(rg && !chain.includes(rg) ? engageFloat(rg, id, x, y) : engageSwipe(id, x, y));
  }
  act.set(id, { k: 'play', items });
}
// "ativar ao passar o dedo": qualquer dedo (mesmo um que está no analógico, na câmera
// ou que começou fora dos controles) aperta o botão enquanto passa por cima dele
function hoverUpd(r, pid, x, y) {
  if (!hasHover && !r.hov) return;
  const hv = r.hov || (r.hov = new Map()), now = new Set();
  if (hasHover) for (const g of geoms) {
    if (!g.c.hover || g.hidden || r.items.some(it => it.g === g)) continue;
    if (inside(g, x, y, 2)) now.add(g);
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
      if (nd(g0, x, y) > 1 + S.slop) {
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
  if (r.k === 'draw') { drawRect(r.x0, r.y0, x, y); return; }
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
    if (r.on) { save(); slTap = null; return; }
    // toque duplo rápido na barrinha: volta ao padrão
    const key = r.el.dataset.s + ':' + r.el.dataset.k, now = performance.now();
    if (!cancel && slTap && slTap.key === key && now - slTap.t < 400) { slTap = null; slReset(r.el); }
    else slTap = { key, t: now };
    return;
  }
  if (r.k === 'draw') { finishDraw(r.x0, r.y0, e.clientX, e.clientY, cancel); return; }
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
const FMT = { pct: v => Math.round(v * 100) + '%', ms: v => Math.round(v) + ' ms', x: v => (+v).toFixed(2).replace('.', ',') + '×', hz: v => Math.round(v) + ' por segundo', deg: v => (+v).toFixed(v % 1 ? 1 : 0).replace('.', ',') + '°', dps: v => Math.round(v) + '°/s', end: v => v >= 1000 ? 'até o fim' : v <= 0 ? 'para na hora' : Math.round(v) + ' ms' };
const btn = (t, a, cls, v) => `<div class="bt ${cls || ''}" data-a="${a}"${v != null ? ` data-v="${esc(v)}"` : ''}>${esc(t)}</div>`;
const help = t => t ? `<i class="q" data-a="help" data-v="${esc(t)}">?</i>` : '';
const row = (lab, inner, hint) => `<div class="row">${lab || hint ? `<div class="lab"><span>${esc(lab || '')}${help(hint)}</span></div>` : ''}${inner}</div>`;
const sl = (s, k, lab, min, max, step, v, f, hint, log) => `<div class="row"><div class="lab"><span>${esc(lab)}${help(hint)}</span><b class="num" data-a="num" data-v="${k}">${FMT[f](v)}</b></div><div class="sl" data-s="${s}" data-k="${k}" data-min="${min}" data-max="${max}" data-step="${step}" data-f="${f}" data-val="${v}"${log ? ' data-log="1"' : ''}><div class="tr"><div class="fi"></div></div><div class="th"></div></div></div>`;
const seg = (s, k, opts, v) => `<div class="seg">${opts.map(([val, t]) => `<span data-a="set" data-s="${s}" data-k="${k}" data-v="${val}" class="${String(val) === String(v) ? 'on' : ''}">${esc(t)}</span>`).join('')}</div>`;
const tog = (s, k, lab, v, hint) => `<div class="row"><div class="tg ${v ? 'on' : ''}" data-a="tog" data-s="${s}" data-k="${k}"><span>${esc(lab)}${help(hint)}</span><i class="sw"></i></div></div>`;
const sec = t => `<div class="sec">${esc(t)}</div>`;
const tabsHTML = (list, cur) => `<div class="tabs">${list.map(([v, t]) => `<span data-a="tab" data-v="${v}" class="${v === cur ? 'on' : ''}">${esc(t)}</span>`).join('')}</div>`;
const head = (t, tabs) => `<div class="top"><div class="ph"><span>${esc(t)}</span><div class="x" data-a="close">${XSVG}</div></div>${tabs || ''}</div>`;
const selC = () => L().find(c => c.id === sel);
let ptab = { c: '', g: 'geral' }, pkind = 'p', ckind = 'p', pSelPrev = null;
function nameOf(c) {
  if (c.type === 'gear') return 'Botão de ajustes';
  if (c.type === 'dpad') return 'Direcional (D-pad)';
  if (c.type === 'stick') return c.stick ? 'Analógico direito (RS)' : 'Analógico esquerdo (LS)';
  const n = c.kb ? outName(c.kb) : FN[c.btn][0];
  return c.label ? `"${c.label}" (${n})` : (c.kb ? n : 'Botão ' + n);
}
function fnGrid(kind, cur, act) {
  const items = kind === 'k' ? KEYS.map(([n, code]) => ['k:' + code, esc(n)])
    : kind === 'm' ? MOUSE.map(([v, n, ic]) => ['m:' + v, `<span class="mi">${ICON[ic]}</span>${esc(n)}`])
    : FN.map((f, i) => ['p:' + i, esc(f[0])]);
  return `<div class="grid${kind === 'm' ? ' wide' : ''}">${items.map(([v, t]) => `<div class="chip ${v === cur ? 'on' : ''}" data-a="${act}" data-v="${v}">${t}</div>`).join('')}</div>`;
}
const KINDS = [['p', 'Controle'], ['k', 'Teclado'], ['m', 'Mouse']];
function comboList(c) {
  const l = c.combo || [];
  if (!l.length) return '<div class="empty">Nenhum</div>';
  return l.map((x, i) => `<div class="cmb"><div class="cmbh"><span>${esc(outName(x.o))}</span><div class="x" data-a="cdel" data-v="${i}">${XSVG}</div></div>${sl('c', 'cd:' + i, 'Atraso', 0, 1000, 10, x.d, 'ms')}${tog('c', 'cr:' + i, 'Só ao soltar', x.rel)}</div>`).join('');
}
function panelControl(c) {
  const tabs = c.type === 'button' ? [['fn', 'Função'], ['vis', 'Visual'], ['touch', 'Toque']]
    : c.type === 'stick' ? [['an', 'Analógico'], ['vis', 'Visual']] : c.type === 'dpad' ? [['vis', 'Visual'], ['touch', 'Toque']] : [['vis', 'Visual']];
  if (!tabs.some(t => t[0] === ptab.c)) ptab.c = tabs[0][0];
  const T = ptab.c;
  let h = head(nameOf(c), tabs.length > 1 ? tabsHTML(tabs, T) : '');
  if (T === 'fn') {
    h += row('Tipo', `<div class="seg">${KINDS.map(([v, t]) => `<span data-a="kind" data-v="${v}" class="${pkind === v ? 'on' : ''}">${t}</span>`).join('')}</div>`,
      'Controle: botões do controle de Xbox. Teclado e Mouse: teclas e cliques enviados ao PC do Boosteroid, para jogos que não aceitam controle ou para atalhos. Teclado e mouse só funcionam dentro do Boosteroid.');
    h += row('', fnGrid(pkind, outOf(c), 'fn'));
    h += row('Apertar junto', comboList(c) + `<div class="bts" style="margin-top:8px">${btn('+ Adicionar', 'cadd')}</div>`,
      'Este botão aperta também os itens desta lista, cada um depois do atraso dele. Ex.: LB e RB juntos, ou X e, 100 ms depois, A.');
    h += sl('c', 'delay', 'Atraso', 0, 1000, 10, c.delay, 'ms', 'Tempo de espera antes de mandar a função principal para o jogo.');
    h += tog('c', 'onRel', 'Só ao soltar', c.onRel, 'A função principal não faz nada enquanto o dedo está no botão: quando você solta, ela dá um toque rápido. Cada item de "Apertar junto" tem a sua própria chave, para você escolher quais agem ao soltar. O Atraso passa a contar a partir de quando você solta.');
    if (c.onRel || (c.combo || []).some(x => x.rel)) h += sl('c', 'relMs', 'Duração do toque ao soltar', 20, 1000, 10, c.relMs, 'ms', 'Quanto tempo o botão fica apertado depois que você solta. Aumente se o jogo não perceber o toque.');
    h += row('Modo', seg('c', 'mode', [['normal', 'Normal'], ['toggle', 'Travar'], ['turbo', 'Turbo']], c.mode),
      'Travar: um toque segura o botão, outro solta. Turbo: aperta e solta sozinho enquanto o dedo estiver em cima.');
    if (c.mode === 'turbo') h += sl('c', 'turbo', 'Velocidade do turbo', 1, 30, 1, c.turbo, 'hz');
  }
  if (T === 'an') {
    h += row('Qual analógico', seg('c', 'stick', [[0, 'Esquerdo (LS)'], [1, 'Direito (RS)']], c.stick));
    h += tog('s', c.stick ? 'fzR' : 'fzL', 'Flutuante na área vazia', fzOn(c.stick), 'O analógico fica invisível. Ao arrastar o dedo numa área vazia, ele aparece onde o dedo encostou e some quando você solta. LS: metade esquerda da tela. RS: metade direita (lá ele fica no lugar do deslize da câmera), e os botões com "Girar a câmera enquanto segura" passam a usar o RS flutuante.');
    h += row('Modo', seg('c', 'smode', [['fixed', 'Fixo'], ['float', 'Flutuante'], ['drag', 'Arrastar']], c.smode),
      'Fixo: o círculo fica parado e a bolinha acompanha o dedo a partir de onde ele encostou, como no app. Flutuante: o círculo vai para onde o dedo encostou. Arrastar: o dedo funciona como mouse; a câmera gira conforme a velocidade do dedo.');
    if (c.smode !== 'drag') h += sl('c', 'dz', 'Zona morta', 0, .5, .01, c.dz, 'pct');
    h += sl('c', 'sens', 'Sensibilidade', .2, 40, .01, c.sens, 'x', '', true);
    h += sl('c', 'anti', 'Compensar zona morta do jogo', 0, .4, .01, c.anti, 'pct', 'Aumente se movimentos pequenos não fazem o jogo reagir.');
  }
  if (T === 'vis') {
    if (c.type === 'button') {
      h += row('Formato', seg('c', 'shape', [['circle', 'Círculo'], ['square', 'Quadrado'], ['pill', 'Pílula'], ['rect', 'Retângulo']], c.shape));
      h += row('Ícone', `<div class="grid ig">${['', ...Object.keys(GI)].map(k => `<div class="chip ${!c.img && (c.icon || '') === k ? 'on' : ''}" data-a="set" data-s="c" data-k="icon" data-v="${k}">${k ? GI[k][1] : 'Texto'}</div>`).join('')}</div>`);
      h += row('Imagem do celular', `<div class="bts">${btn(c.img ? 'Trocar imagem' : 'Escolher imagem', 'img')}${c.img ? btn('Remover', 'imgdel', 'dan') : ''}</div>`, 'PNG com fundo transparente fica no mesmo estilo dos ícones. A imagem vai junto no Exportar.');
      if (c.img) h += tog('c', 'imgFill', 'Imagem ocupa o botão todo', c.imgFill);
      if (!c.img && !c.icon) h += row('', btn(c.label ? `Texto: "${c.label}"` : 'Mudar o texto', 'label'));
    }
    h += sl('c', 'size', 'Tamanho', .04, .8, .005, c.size, 'pct');
    if (c.type === 'stick') h += sl('c', 'knob', 'Tamanho da bolinha', .15, .8, .01, c.knob, 'pct');
    h += sl('c', 'opacity', 'Opacidade', 0, 1, .01, c.opacity, 'pct', 'Com 0% o botão fica invisível na hora de jogar, mas continua funcionando.');
    if (c.type !== 'gear') {
      h += sl('c', 'bg', 'Fundo', 0, 1, .01, c.bg >= 0 ? c.bg : S.bgOp, 'pct', 'Sem mexer aqui, o botão usa o fundo geral (Ajustes › Geral).');
      h += row('Cor do fundo', colorChips('c', 'bgc', c.bgc, true));
      if (c.bg >= 0 || c.bgc) h += row('', btn('Usar o fundo geral', 'bgreset'));
    }
    h += row('Camada', `<div class="bts">${btn('Para frente', 'front')}${btn('Para trás', 'back')}</div>`, 'Quando dois controles se sobrepõem, o que está na frente recebe o toque.');
  }
  if (T === 'touch') {
    if (c.type === 'dpad') h += sl('c', 'delay', 'Atraso', 0, 1000, 10, c.delay, 'ms');
    h += row('Ativar ao passar o dedo', seg('c', 'hover', [['', 'Não'], ['over', 'Enquanto em cima'], ['hold', 'Até soltar']], c.hover),
      'Aperta quando qualquer dedo passa por cima, mesmo um que já está no analógico ou na câmera. "Até soltar" continua apertado depois que o dedo sai.');
    if (c.type === 'button') {
      h += tog('c', 'cam', 'Girar a câmera enquanto segura', c.cam, 'Segure o botão e arraste o mesmo dedo para mirar.');
      h += tog('c', 'gyro', 'Giroscópio enquanto segura', c.gyro, 'Com o giroscópio em "Segurando botão" (Ajustes › Câmera), ele só funciona enquanto você segura um botão com esta opção.');
    }
    h += tog('c', 'pass', 'Acionar o que estiver embaixo', c.pass, 'O mesmo toque aperta também o controle que estiver por baixo deste.');
  }
  h += `<div class="foot bts">${c.type !== 'gear' ? btn('Duplicar', 'dup') : ''}${c.base ? btn('Restaurar', 'reset1') : ''}${c.type !== 'gear' ? btn('Excluir', 'del', 'dan') : ''}</div>`;
  return h;
}
function panelGlobal() {
  const tabs = [['geral', 'Geral'], ['cam', 'Câmera'], ['tela', 'Tela'], ['perfis', 'Perfis']].filter(t => !HOST || t[0] !== 'tela');
  if (HOST && ptab.g === 'tela') ptab.g = 'geral';
  const T = ptab.g;
  let h = head('Controle na tela', tabsHTML(tabs, T));
  if (T === 'geral') {
    h += row('', edit ? btn('Concluir edição', 'done', 'pri') : btn('Editar layout', 'edit', 'pri'));
    h += tog('s', 'enabled', 'Controle virtual ligado', S.enabled);
    h += tog('s', 'visible', 'Mostrar os botões', S.visible, 'Desligado: só o botão de controle do topo e o de ajustes ficam na tela, e os toques vão direto para o jogo.');
    h += sl('s', 'opacity', 'Opacidade geral', .05, 1, .01, S.opacity, 'pct');
    h += sl('s', 'scale', 'Tamanho geral', .5, 1.6, .01, S.scale, 'pct');
    h += sl('s', 'bgOp', 'Fundo dos botões', 0, 1, .01, S.bgOp, 'pct', 'Preenche o interior dos botões. Cada botão também pode ter o seu (Editar layout).');
    h += row('Cor do fundo', colorChips('s', 'bgColor', S.bgColor, false));
    h += row('Tema dos botões', `<div class="grid thg">${THEMES.map(([v, n, cl]) => `<div class="chip ${S.theme === v ? 'on' : ''}" data-a="set" data-s="s" data-k="theme" data-v="${v}"><span class="thp ${cl}"><span class="c btn ring k0"><span class="t">A</span></span><span class="c btn ring k1"><span class="t">B</span></span></span>${esc(n)}</div>`).join('')}</div>`,
      'Controle na Tela: o visual do controle de tela do Boosteroid no navegador. Boosteroid: botões pretos brilhantes, gatilhos em trapézio e direcional metálico, como no app Boosteroid Gamepad. O layout e as opções não mudam.');
    h += row('Efeito ao tocar', seg('s', 'press', [['fill', 'Boosteroid'], ['glow', 'Brilho'], ['scale', 'Afundar']], S.press));
    h += sl('s', 'vibms', 'Vibração ao tocar', 0, 80, 1, S.vibms, 'ms', '0 desliga. Se não vibrar, veja se o celular não está no silencioso.');
    h += tog('s', 'vibrel', 'Vibrar também ao soltar', S.vibrel);
    h += tog('s', 'rumble', 'Vibrar junto com o jogo', S.rumble);
    h += sec('Analógicos flutuantes');
    h += tog('s', 'fzL', 'LS flutuante (esquerdo)', S.fzL, 'O analógico fica invisível. Ao arrastar o dedo numa área vazia, ele aparece onde o dedo encostou e some quando você solta. LS: metade esquerda da tela. RS: metade direita (lá ele fica no lugar do deslize da câmera), e os botões com "Girar a câmera enquanto segura" passam a usar o RS flutuante.');
    h += tog('s', 'fzR', 'RS flutuante (direito)', S.fzR, 'O analógico fica invisível. Ao arrastar o dedo numa área vazia, ele aparece onde o dedo encostou e some quando você solta. LS: metade esquerda da tela. RS: metade direita (lá ele fica no lugar do deslize da câmera), e os botões com "Girar a câmera enquanto segura" passam a usar o RS flutuante.');
    h += tog('s', 'slide', 'Deslizar entre botões', S.slide, 'Arrastar o dedo de um botão para outro troca o botão apertado, sem tirar o dedo.');
    h += sl('s', 'slop', 'Área de toque extra', 0, .5, .01, S.slop, 'pct', 'Aceita toques um pouco fora de cada botão.');
  }
  if (T === 'cam') {
    h += sec('Deslizar na tela');
    h += tog('s', 'swipe', 'Deslizar vira a câmera', S.swipe, 'Deslize onde não há botão para girar a câmera. Com o analógico: aparece um anel em volta do dedo. Dentro dele a câmera anda junto com o dedo e para quando o dedo para. Para virar muito, dê um puxão até fora do anel e segure: a câmera continua girando para aquele lado, mais rápido quanto mais longe. Soltar para na hora.');
    if (S.swipe) {
      h += row('Onde', seg('s', 'swArea', [['right', 'Metade direita'], ['all', 'Tela toda'], ['custom', 'Desenhada']], S.swArea) + `<div class="bts" style="margin-top:8px">${btn('Desenhar a área', 'swdraw')}</div>`, 'Desenhada: toque em "Desenhar a área" e arraste o dedo na tela para marcar o retângulo onde deslizar vira a câmera.');
      const b = bst(), cm = HOST ? 'stick' : S.camMode;
      if (HOST) { /* no app a câmera é sempre pelo analógico direito */ }
      else h += row('Funciona como', seg('s', 'camMode', [['auto', 'Automático'], ['mouse', 'Mouse'], ['stick', 'Analógico']], S.camMode),
        'Mouse é o mais parecido com jogo de celular: a câmera gira o quanto o dedo anda e para junto. Automático usa mouse durante a partida e analógico nos menus. Agora: '
        + (b ? (bstRelative(b) ? 'usando mouse.' : 'jogo sem capturar o mouse (usando analógico).') : 'cliente do Boosteroid não detectado (usando analógico).'));
      if (cm !== 'stick') h += sl('s', 'msSens', 'Sensibilidade (mouse)', .1, 40, .01, S.msSens, 'x', '', true);
      if (cm !== 'mouse') {
        h += sl('s', 'swSens', 'Sensibilidade da mira', .2, 40, .01, S.swSens, 'x', 'Quanto a câmera gira para o mesmo tanto de dedo (dentro do anel). Toque duas vezes na barra para voltar ao padrão.', true);
        h += sl('s', 'swAds', 'Sensibilidade mirando (LT)', .2, 2, .01, S.swAds, 'x', 'Enquanto o LT (mirar) está apertado, a sensibilidade da câmera é multiplicada por isto. Menos que 100%: mira mais fina com a arma apontada. Vale também para o giroscópio.');
      }
      h += sl('s', 'swSensY', 'Sensibilidade vertical', .2, 2, .05, S.swSensY, 'x');
      h += tog('s', 'swInvY', 'Inverter vertical', S.swInvY);
      if (cm !== 'mouse') {
        h += sl('s', 'swAnti', 'Compensar zona morta do jogo', 0, .4, .01, S.swAnti, 'pct', 'Se deslizes pequenos não mexem a câmera, aumente. Se a mira anda sozinha, diminua.');
        h += sl('s', 'swCurve', 'Curva de resposta do jogo', 1, 3, .05, S.swCurve, 'x', 'Deixe 1 e ponha a curva de mira do jogo em Linear. Sem essa opção no jogo, aumente se os movimentos lentos parecerem fracos.');
        h += sl('s', 'swRing', 'Tamanho do anel', .12, .5, .01, S.swRing, 'pct', 'Dentro do anel a câmera anda junto com o dedo e para quando ele para. Anel maior: mais espaço para mirar antes de começar a girar sem parar.');
        h += sl('s', 'swSpin', 'Giro fora do anel', 0, 1, .01, S.swSpin, 'pct', 'Velocidade máxima do giro contínuo quando o dedo fica fora do anel (100% = analógico todo empurrado). 0 desliga: aí o dedo fora do anel só mira, como dentro.');
        h += tog('s', 'swRingFix', 'Anel fixo', S.swRingFix, 'Ligado: o anel fica parado onde o dedo encostou (não vai atrás do dedo), como um analógico flutuante. Dentro dele a câmera anda junto com o dedo; fora dele, gira sem parar para aquele lado.');
        h += tog('s', 'swShow', 'Mostrar o anel', S.swShow, 'Desenha o anel em volta do dedo. Ele fica roxo quando a câmera está girando sozinha.');
      }
    }
    h += sec('Giroscópio');
    h += row('Usar como', seg('s', 'gyro', [['off', 'Desligado'], ['aim', 'Mira'], ['wheel', 'Volante']], S.gyro),
      'Mira: girar o celular move a câmera, como nos jogos de tiro de celular. Volante: inclinar o celular para os lados vira o analógico esquerdo, para jogos de corrida.');
    if (S.gyro !== 'off') {
      h += row('Quando', seg('s', 'gyroWhen', [['always', 'Sempre'], ['hold', 'Segurando botão'], ['ads', 'Mirando (LT)']], S.gyroWhen),
        'Segurando botão: só enquanto você segura um botão com "Giroscópio enquanto segura" ligado (aba Toque do botão). Mirando: só enquanto o LT estiver apertado.');
      if (S.gyro === 'aim') {
        h += row('Calibração', `<div class="bts">${btn(S.gyroMap ? 'Calibrar de novo' : 'Calibrar giroscópio', 'gyrocalib', S.gyroMap ? '' : 'pri')}${S.gyroMap ? btn('Desfazer', 'gyroreset') : ''}</div>`,
          'Ensina o controle a ler o seu celular em 4 passos: parado (tira a câmera andando sozinha), girar para a direita, inclinar para trás e inclinar como volante (acerta os eixos e as direções).');
        h += sl('s', 'gyroSens', 'Sensibilidade', .1, 20, .01, S.gyroSens, 'x', '', true);
        h += tog('s', 'gyroInvX', 'Inverter horizontal', S.gyroInvX);
        h += tog('s', 'gyroInvY', 'Inverter vertical', S.gyroInvY);
        h += row('Para os lados', seg('s', 'gyroHz', [['yaw', 'Girar'], ['roll', 'Inclinar'], ['both', 'Os dois']], S.gyroHz),
          'Girar: como apontar uma câmera (virar o celular para a direita e a esquerda). Inclinar: como um volante (inclinar o celular para a direita e a esquerda, com a tela de frente para você).');
        if (S.gyroHz !== 'yaw') {
          h += tog('s', 'gyroRollHold', 'Continuar virando enquanto inclinado', S.gyroRollHold,
            'Desligado: a câmera vira enquanto você inclina e para quando o celular para. Ligado: funciona como um volante: inclinado, a câmera continua virando, mais rápido quanto mais inclinado; reto, para. O "reto" é a posição de quando a mira começa.');
          if (S.gyroRollHold) {
            h += sl('s', 'gyroAngle', 'Inclinação para a velocidade máxima', 10, 90, 1, S.gyroAngle, 'deg');
            h += sl('s', 'gyroDz', 'Zona morta', 0, 15, .5, S.gyroDz, 'deg');
            h += sl('s', 'gyroTurn', 'Velocidade máxima', 30, 600, 5, S.gyroTurn, 'dps');
          }
        }
      } else {
        h += sl('s', 'gyroAngle', 'Inclinação para virar tudo', 10, 90, 1, S.gyroAngle, 'deg');
        h += sl('s', 'gyroDz', 'Zona morta', 0, 15, .5, S.gyroDz, 'deg');
        h += tog('s', 'gyroInvX', 'Inverter direção', S.gyroInvX);
        h += row('Volante reto', btn('Calibrar o centro', 'gyrocal'), 'Segure o celular na posição de "volante reto" e toque aqui.');
      }
      h += `<div class="empty">Sensor: ${performance.now() - gyroSeen < 1500 ? 'funcionando' : 'sem dados ainda (mexa o celular)'}</div>`;
    }
  }
  if (T === 'tela') {
    h += row('Tela do jogo', seg('s', 'screen', [['contain', 'Original'], ['cover', 'Preencher'], ['fill', 'Esticar']], S.screen),
      'Tira as faixas pretas dos lados (no navegador, use também a Tela cheia). Preencher dá zoom e corta um pouco em cima e embaixo. Esticar estica a imagem.');
    h += row('', btn('Tela cheia', 'fs'));
    h += tog('s', 'lowLat', 'Reduzir atraso do vídeo', S.lowLat, 'O cliente do Boosteroid no navegador guarda alguns quadros num buffer para evitar engasgos, o que atrasa a imagem. Ligado, o buffer fica no mínimo: menos atraso, mas pode engasgar mais em Wi-Fi ruim. Com "Mostrar ping e FPS" dá para ver quanto o buffer está atrasando.');
    if (onBoost) h += tog('s', 'antiLag', 'Anti-lag automático', S.antiLag, 'No navegador o Boosteroid manda o vídeo numa taxa fixa. Quando a imagem fica pesada (começo de partida, explosões) e passa do que o Wi-Fi aguenta, forma fila e o ms sobe. Ligado, quando o ms sobe acima do normal da sua conexão, o controle pede ao servidor uma taxa menor por alguns segundos e depois volta aos poucos para a taxa escolhida no menu do Boosteroid, como o app oficial faz. Com "Mostrar ping, FPS e qualidade" aparece "anti-lag" quando ele está agindo.' + (ABR.v != null ? ' Agora: ' + ABR.v + ' ms (normal desta conexão: ' + ABR.base + ' ms), taxa ' + String(ABR.cap).replace('.', ',') + ' de ' + ABR.user + ' Mbps.' : ''));
    if (onBoost) h += row('Resolução do jogo', seg('s', 'maxRes', [['auto', 'Automática'], ['1080', '1080p'], ['720', '720p'], ['screen', 'Tela inteira']], S.maxRes),
      'No celular o site pede a resolução inteira da tela (por exemplo 2400×1080). Decodificar isso por muito tempo esquenta o celular, e celular quente atrasa tudo: o ms sobe depois de uns minutos e não desce. Automática: no celular, no máximo 1080p (como o app oficial); no computador, a tela inteira. 720p esquenta menos ainda. Vale a partir do próximo jogo.');
    if (onBoost) h += tog('s', 'h265', 'Imagem melhor (H.265)', S.h265, 'O site do Boosteroid só usa H.265 no navegador quando ele passa em testes muito rígidos; no celular quase sempre cai para H.264, que dá imagem pior com a mesma internet. Ligado, usamos o H.265 do celular como o app oficial faz. Se a imagem não aparecer, o site volta sozinho para H.264. Vale a partir do próximo jogo (ou recarregue a página).' + (codecCheck ? ' Teste deste aparelho: WebRTC ' + (codecCheck.webrtc ? 'sim' : 'não') + ', decodificador ' + (codecCheck.supported ? 'sim' : 'não') + (codecCheck.liberado ? ' (liberado por nós).' : '.') : ''));
    h += tog('s', 'keepOn', 'Manter a tela ligada', S.keepOn, 'Enquanto os botões estiverem na tela, o celular não apaga sozinho.');
    h += tog('s', 'hud', 'Mostrar ping, FPS e qualidade', S.hud, 'Mostra também o codec (H.264/H.265/AV1), a resolução e a taxa de dados do vídeo que está chegando.');
    if (S.hud) h += row('Posição', seg('s', 'hudPos', [['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']], S.hudPos));
    h += tog('s', 'tester', 'Painel de teste', S.tester, 'Mostra o que o controle está enviando e quantas vezes por segundo o jogo lê o controle.');
  }
  if (T === 'perfis') {
    h += row('Perfil', `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">${Object.keys(DB.prof).map(n => `<div class="chip ${n === DB.cur ? 'on' : ''}" data-a="prof" data-v="${esc(n)}">${esc(n)}</div>`).join('')}</div><div class="bts" style="margin-top:8px">${btn('Novo', 'pnew')}${btn('Renomear', 'pren')}${btn('Excluir', 'pdel')}</div>`);
    const gi = gameInfo(), linked = gi && S.autoProf[gi.id];
    if (!HOST) h += row('Jogo aberto', gi ? `<div class="gm">${esc(gi.name)}</div><div class="bts" style="margin-top:8px">${linked ? btn('Desvincular "' + linked + '"', 'autolink') : btn('Usar "' + DB.cur + '" sempre neste jogo', 'autolink', 'pri')}</div>` : '<div class="empty">Nenhum jogo identificado</div>',
      'Com um perfil vinculado, ele é escolhido sozinho sempre que esse jogo abrir.');
    h += row('Modelos prontos', `<div class="bts">${Object.keys(TPL).map(n => btn(n, 'tpl', '', n)).join('')}</div>`, 'Cria um perfil novo com o modelo. Os outros perfis não mudam.');
    h += row('Backup', `<div class="bts">${btn('Exportar', 'exp')}${btn('Importar', 'imp')}</div>`);
    h += row('', `<div class="bts">${btn('Reconectar controle', 'reconnect')}${btn('Restaurar padrão', 'resetall', 'dan')}</div>`, 'Restaurar padrão volta o layout deste perfil para o original.');
    h += `<div class="empty">Versão ${VER}</div>`;
  }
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
  if (mode === 'c') { const c = selC(); if (!c) return closePanel(); if (sel !== pSelPrev) { pSelPrev = sel; pkind = c.kb ? c.kb[0] : 'p'; } panelEl.innerHTML = panelControl(c); cx = c.x; }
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
  hostUI();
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
let slTap = null;
// valor padrão de uma barrinha: o dos ajustes, o do botão no layout padrão, ou o padrão de cada tipo de controle
function slDefault(s, k) {
  if (s === 's') return SDEF[k];
  const c = selC(); if (!c) return undefined;
  if (k.startsWith('cd:')) return 0;
  const d0 = c.base && DEF.find(x => x.id === c.base);
  if (d0) { const n = norm(d0); if (k in n) return n[k]; }
  if (c.type === 'stick' && k in KDEF) return KDEF[k];
  if (k in CDEF) return CDEF[k];
  if (k === 'size') return .116;
  return undefined;
}
function slReset(el) {
  const s = el.dataset.s, k = el.dataset.k, v = slDefault(s, k);
  if (typeof v !== 'number') return;
  if (s === 'c') pushHist();
  setVal(s, k, v);
  toast('Voltou ao padrão.');
}
function slideF(el, f) {
  f = clamp(f, 0, 1);
  const min = +el.dataset.min, max = +el.dataset.max, st = +el.dataset.step;
  const v = el.dataset.log ? +clamp(Math.round(min * Math.pow(max / min, f) / st) * st, min, max).toFixed(4)
    : +(min + Math.round((max - min) * f / st) * st).toFixed(4);
  setThumb(el, v); setVal(el.dataset.s, el.dataset.k, v, true);
}
function setVal(s, k, v, quiet) {
  if (s === 'c') {
    const c = selC(); if (!c) return;
    if (k.startsWith('cd:')) { const it = c.combo && c.combo[+k.slice(3)]; if (it) it.d = v; }
    else if (k.startsWith('cr:')) { const it = c.combo && c.combo[+k.slice(3)]; if (it) { if (v) it.rel = true; else delete it.rel; } }
    else { c[k] = v; if (k === 'icon') delete c.img; }
  }
  else {
    S[k] = v;
    if (k === 'enabled') { if (v) connect(); else disconnect(); }
    if (k === 'screen') applyFit();
    if (k === 'tester') updTester();
    if (k === 'gyroHz' || k === 'gyroRollHold') gyroTilt0 = null;
    if (k === 'gyro') { gyroListen(); if (v === 'off') { gyroStopAim(); setStick(0, 'GYW', null); } if (v === 'aim' && !S.gyroMap) toast('Dica: toque em "Calibrar giroscópio" para acertar as direções no seu celular.'); }
    if (k === 'hud') updHud();
    if (k === 'keepOn') updWake();
    if (k === 'lowLat') lowLatAll();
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
  hostUI();
}
const dlgIn = () => dlgEl.querySelector('.in');
function comboDlg() {
  dlg('Apertar junto', `<div class="seg" style="margin-bottom:10px">${KINDS.map(([k, t]) => `<span data-a="ckind" data-v="${k}" class="${ckind === k ? 'on' : ''}">${t}</span>`).join('')}</div>${fnGrid(ckind, '', 'caddx')}<div style="height:12px"></div>`, [['Cancelar', 'dlgclose']]);
}
function closeDlg() { dlgEl.hidden = true; dlgEl.innerHTML = ''; hostUI(); }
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
    case 'wheelclose': return closeWheel();
    case 'wheel': return wheelAction(v, el);
    case 'set': if (el.dataset.s === 'c') pushHist(); return setVal(el.dataset.s, el.dataset.k, num(v));
    case 'tog': {
      if (el.dataset.s === 'c') pushHist();
      const k = el.dataset.k, cur = el.dataset.s === 'c' ? (c && (k.startsWith('cr:') ? c.combo && c.combo[+k.slice(3)] && c.combo[+k.slice(3)].rel : c[k])) : S[k];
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
    case 'help': return dlg('Ajuda', `<p>${esc(v)}</p>`, [['Entendi', 'dlgclose', 'pri']]);
    case 'tab': ptab[pmode === 'c' ? 'c' : 'g'] = v; openPanel(pmode); panelEl.scrollTop = 0; return;
    case 'kind': pkind = v; return openPanel('c');
    case 'fn': {
      if (!c) return; pushHist();
      if (v[0] === 'p') { c.btn = +v.slice(2); delete c.kb; } else c.kb = v;
      render(); save(); return openPanel('c');
    }
    case 'cadd': ckind = 'p'; return comboDlg();
    case 'ckind': ckind = v; return comboDlg();
    case 'caddx': {
      if (!c) return closeDlg(); pushHist();
      c.combo = (c.combo || []).concat([{ o: v, d: 0 }]).slice(0, 8);
      closeDlg(); render(); save(); return openPanel('c');
    }
    case 'cdel': { if (!c || !c.combo) return; pushHist(); c.combo.splice(+v, 1); if (!c.combo.length) delete c.combo; render(); save(); return openPanel('c'); }
    case 'swdraw': return startDraw();
    case 'gyrocalib': closePanel(); return calibStart();
    case 'calibcancel': return calibCancel();
    case 'gyroreset': S.gyroMap = null; S.gyroBias = { alpha: 0, beta: 0, gamma: 0 }; save(); openPanel('g'); return toast('Calibração desfeita.');
    case 'gyrocal': S.gyroCenter = rd(gyroAngleNow); save(); return toast('Centro do volante calibrado.');
    case 'autolink': {
      const gi = gameInfo(); if (!gi) return;
      if (S.autoProf[gi.id]) delete S.autoProf[gi.id]; else S.autoProf[gi.id] = DB.cur;
      save(); openPanel('g'); return toast(S.autoProf[gi.id] ? 'Perfil vinculado a ' + gi.name + '.' : 'Vínculo removido.');
    }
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
      for (const g of Object.keys(S.autoProf)) if (S.autoProf[g] === DB.cur) S.autoProf[g] = n;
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
    case 'pdelok': for (const g of Object.keys(S.autoProf)) if (S.autoProf[g] === DB.cur) delete S.autoProf[g]; delete DB.prof[DB.cur]; DB.cur = Object.keys(DB.prof)[0]; closeDlg(); releaseAll(); render(); save(); openPanel('g'); return;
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
  testerEl.textContent = `Controle: ${connected ? 'conectado (#' + gpIndex + ')' : 'desligado'} · jogo lendo ${pps}×/s\nBotões: ${pr}\nLS ${f(g.axes[0])} ${f(g.axes[1])}   RS ${f(g.axes[2])} ${f(g.axes[3])}\nCâmera por deslize: ${S.swipe ? (useMouse() ? 'mouse' : 'analógico') : 'desligada'} · mouse: ${mouseSent} · teclado/clique: ${kmSent}`;
}

/* ================= início ================= */
let started = false, timers = [], rzT = 0;
const onResize = () => { clearTimeout(rzT); rzT = setTimeout(() => { render(); applyFit(); if (pmode) openPanel(pmode); }, 120); };
const onHide = () => { if (D.hidden) releaseAll(); updWake(); };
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
  hookPC();
  if (S.enabled) connect(true);
  W.addEventListener('resize', onResize); D.addEventListener('visibilitychange', onHide);
  D.addEventListener('fullscreenchange', onFS, true); D.addEventListener('webkitfullscreenchange', onFS, true);
  const boot = () => {
    if (!started) return;
    mount(); render(); updTester(); patchFrames();
    if (AUTO) toast('Controle na tela ativo · v' + VER);
    gyroListen(); updWake();
    timers.push(setTimeout(() => connected && fire('gamepadconnected'), 700));
  };
  if (D.documentElement) ready(boot); else D.addEventListener('readystatechange', () => ready(boot), { once: true });
  if (D.readyState !== 'complete') W.addEventListener('load', () => timers.push(setTimeout(() => connected && fire('gamepadconnected'), 1500)), { once: true });
  timers.push(setInterval(() => {
    pps = polls; polls = 0; if (host && !host.isConnected) placeHost(); patchFrames(); applyFit();
    // ligado pelo vídeo do jogo: se o jogo fechar (sem recarregar a página), desliga e volta a esperar
    checkGame(); lowLatAll(); updWake(); gyroListen(); tellFps(); syncGyro();
    statsTick().then(() => { updHud(); abrTick(); });
    if (byWait) { if (streamURL() || liveVideo()) miss = 0; else if (++miss >= 5) { miss = 0; byWait = false; stop(); waitStream(); } }
  }, 1000));
  timers.push(setInterval(() => { if (S.tester) updTester(); }, 150));
  loopT = 0; timers.push(setInterval(loopBeat, 200));
}
function stop() {
  if (!started) return; started = false;
  syncGyro();
  abrReset();
  updWake(); gyroListen();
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
if (!MANUAL) { if (onBoost) hookPC(); if (WAIT) waitStream(); else start(); }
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
