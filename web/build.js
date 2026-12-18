// Gera tudo a partir de src/boosteroid-controle.user.js:
//  ../dist/  userscript, extensão (.zip, com atualização automática), favoritos, página de instalação
//  ../android/app/src/main/assets/  cópia do controle que vai dentro do app
const fs = require('fs'), path = require('path');
const { minify } = require('terser');
const archiver = require('archiver');
const ROOT = path.join(__dirname, '..'), SRC = p => path.join(__dirname, 'src', p), DIST = p => path.join(ROOT, 'dist', p || '');
const URL = 'https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js';
(async () => {
  const src = fs.readFileSync(SRC('boosteroid-controle.user.js'), 'utf8');
  const ver = src.match(/@version\s+(\S+)/)[1];
  if (src.includes('</script')) throw new Error('script contém </script');
  fs.rmSync(DIST(), { recursive: true, force: true }); fs.mkdirSync(DIST('extensao'), { recursive: true });
  fs.writeFileSync(DIST('boosteroid-controle.user.js'), src);
  fs.writeFileSync(DIST('versao.txt'), ver + '\n');
  const min = (await minify(src, { compress: { passes: 2 }, mangle: true, format: { comments: false, ascii_only: true } })).code;
  const bm = 'javascript:' + min.replace(/%/g, '%25').replace(/#/g, '%23').replace(/\r?\n/g, ' ');
  fs.writeFileSync(DIST('favorito-chrome.txt'), bm);
  const code = min.replace(/\r?\n/g, ' ');
  fs.writeFileSync(DIST('codigo-para-colar.txt'), code);
  const mini = async f => (await minify(f, { compress: { passes: 2 }, mangle: { toplevel: true } })).code;
  const loader = await mini(fs.readFileSync(SRC('loader.js'), 'utf8'));
  const inst = await mini(fs.readFileSync(SRC('installer.js'), 'utf8'));
  const instGh = await mini(fs.readFileSync(SRC('installer-github.js'), 'utf8').replace('%%URL%%', URL));
  if (/[%#]/.test(loader + inst + instGh)) throw new Error('favorito com % ou #');
  fs.writeFileSync(DIST('favorito-curto.txt'), 'javascript:' + loader);
  fs.writeFileSync(DIST('favorito-instalar.txt'), 'javascript:' + inst);
  fs.writeFileSync(DIST('favorito-instalar-github.txt'), 'javascript:' + instGh);
  // extensão: carregador com atualização automática + cópia do controle
  const ext = fs.readFileSync(SRC('ext-loader.js'), 'utf8').replace('%%URL%%', URL).replace('%%VER%%', ver).replace('%%CORE%%', () => src);
  fs.writeFileSync(DIST('extensao/content.js'), ext);
  fs.writeFileSync(DIST('extensao/manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'Boosteroid – controle na tela', version: ver,
    description: 'Controle virtual na tela personalizável para o Boosteroid no navegador. Atualiza sozinho pelo GitHub.',
    homepage_url: 'https://github.com/pocoto1303/controle-na-tela-boosteroid',
    content_scripts: [{ matches: ['https://cloud.boosteroid.com/*', 'https://*.boosteroid.com/*'], js: ['content.js'], run_at: 'document_start', world: 'MAIN', all_frames: true }],
  }, null, 2));
  await new Promise((res, rej) => { const out = fs.createWriteStream(DIST('boosteroid-controle-extensao.zip')); const z = archiver('zip'); out.on('close', res); z.on('error', rej); z.pipe(out); z.directory(DIST('extensao/'), false); z.finalize(); });
  // app Android
  const assets = path.join(ROOT, 'android/app/src/main/assets'); fs.mkdirSync(assets, { recursive: true });
  fs.writeFileSync(path.join(assets, 'boosteroid-controle.user.js'), src);
  // o Controle Sobreposto (app com Shizuku) usa o mesmo controle
  const szAssets = path.join(ROOT, 'android/sz/src/main/assets'); fs.mkdirSync(szAssets, { recursive: true });
  fs.writeFileSync(path.join(szAssets, 'boosteroid-controle.user.js'), src);
  // página de instalação
  const tpl = fs.readFileSync(SRC('install.html'), 'utf8');
  const html = tpl.replace('%%CORE%%', () => src).replace('%%BM%%', () => JSON.stringify({ fav: 'javascript:' + loader, inst: 'javascript:' + inst, instGh: 'javascript:' + instGh, code }).replace(/</g, '\\u003c')).replace(/%%VER%%/g, ver);
  fs.writeFileSync(DIST('index.html'), html);
  console.log('ok', ver, '| userscript', src.length, '| extensão', ext.length, '| favorito GitHub', instGh.length + 11, '| página', html.length);
})();
