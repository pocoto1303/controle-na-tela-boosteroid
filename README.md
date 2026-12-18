# Controle na tela para o Boosteroid

Controle virtual na tela, totalmente personalizável, para jogar **Boosteroid** no celular sem controle físico.
O jogo recebe um controle de Xbox de verdade (e, na câmera por deslize, um mouse), sem mexer no app oficial.

## Instalar

| Jeito | Para quem | Link |
|---|---|---|
| **App Android** (recomendado) | Qualquer Android 7+ | [Baixar o APK](https://github.com/pocoto1303/controle-na-tela-boosteroid/releases/latest/download/controle-na-tela.apk) |
| Extensão | Lemur, Quetta, Kiwi, Chrome/Edge do PC | [Baixar o .zip](https://github.com/pocoto1303/controle-na-tela-boosteroid/releases/latest/download/boosteroid-controle-extensao.zip) |
| Userscript | Firefox + Violentmonkey/Tampermonkey | [Instalar o script](https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js) |
| Favorito do Chrome | Chrome sem extensões | `dist/favorito-instalar-github.txt` e `dist/favorito-curto.txt` |

### App Android
1. Baixe o APK e abra o arquivo (o Android pode pedir para permitir instalar apps desta fonte).
2. Entre na sua conta do Boosteroid com **e-mail e senha**. Login com Google não funciona dentro de apps desse tipo; se a sua conta é pelo Google, crie uma senha em "esqueci a senha" no site.
3. Abra o jogo: os botões aparecem sozinhos, em tela cheia, já cobrindo a área da câmera frontal, e a tela não apaga.

## Controle Bluetooth (jogar na TV)

App separado que transforma o celular num **controle Bluetooth** comum. A TV, o TV box ou o PC veem o celular como qualquer controle sem fio, então ele funciona com o **app oficial do Boosteroid na TV**, sem depender do sistema do Boosteroid Gamepad.

- [Baixar o controle-bluetooth.apk](https://github.com/pocoto1303/controle-na-tela-boosteroid/releases/latest/download/controle-bluetooth.apk) (Android 9 ou mais novo).
- Visual no estilo do app de gamepad oficial: botões pretos brilhantes, gatilhos em trapézio, direcional metálico, LEDs roxos/rosa andando nas linhas e anel colorido nos botões apertados. Vibra a cada toque.
- Botões de controle de Xbox: A, B, X, Y, LB, RB, LT, RT, View, Menu, LTS, RTS, direcional e os dois analógicos. Os analógicos **aparecem onde o dedo encosta** em cada metade da tela (ou ficam fixos, nas Opções).
- Botão central: abre **Personalizar**, **Teclado** (com Shift/Ctrl/Alt e setas, dá para segurar teclas), **Mouse** (touchpad, cliques e rolagem), **Giroscópio** e **Jogadores**.
- **Jogar com amigos:** cada celular com o app é um controle Bluetooth separado na mesma TV; a TV numera os jogadores na ordem em que conectam (a tela Jogadores ajuda a escolher a ordem).
- **Personalizar:** arraste para mover, use a pinça (ou − / +) para mudar o tamanho e oculte o que não usa.
  - **Função** de cada botão: várias funções juntas (controle, teclado ou mouse), cada uma com seu **atraso** e a opção **Só ao soltar**; "Mover a câmera enquanto segura"; "Liga o giroscópio enquanto segura".
  - **Adicionar:** botão novo, cópia de um botão ou **área de câmera** (deslizar o dedo nela move a câmera como mouse, exato e parando na hora).
- **Opções:** vibração (padrão 50 ms), transparência, analógico fixo ou flutuante, **temas dos LEDs** (roxo e rosa, azul, verde, vermelho, dourado, branco, arco-íris) e **importar/exportar** a configuração (arquivo ou copiar e colar).
- **Conectar:** aba ⌃ embaixo › "Ficar visível" e parear pela TV (Configurações › Controles/Bluetooth), ou parear pelo celular e escolher a TV em "Conectar a uma TV ou aparelho". Depois, o app reconecta sozinho na última TV. O status aparece na aba de cima.
- Funciona melhor em Android TV, Google TV, Fire TV, TV box e PC. Alguns celulares não permitem virar controle Bluetooth; nesse caso o app avisa. Deixe o app aberto enquanto joga.

## Controle Sobreposto (experimental, com Shizuku)

Para usar **o controle da extensão** (o mesmo do primeiro projeto: botões, layout, câmera deslizando, perfis, modelos, giroscópio e todas as opções) **por cima do app oficial do Boosteroid**, no próprio celular. Com o [Shizuku](https://shizuku.rikka.app/) (ativado pela Depuração sem fio, sem root), o app cria um **controle virtual de verdade** pela ferramenta `hid` do próprio Android: para o sistema e para o Boosteroid, é um controle conectado. O script roda numa camada invisível por cima do jogo, e tudo o que ele faz sai pelo controle virtual (controle, teclado e mouse).

- [Baixar o controle-sobreposto.apk](https://github.com/pocoto1303/controle-na-tela-boosteroid/releases/latest/download/controle-sobreposto.apk) (Android 9 ou mais novo).
- Botão em forma de controle (no topo) › **roda**: Personalizar, Perfis, Giroscópio, Teclado, Mouse e **Minimizar**.
- **Tema dos botões** (Ajustes › Geral): "Controle na Tela" (padrão) ou "Boosteroid" (botões pretos brilhantes, gatilhos em trapézio, direcional metálico). O layout não muda.
- **Câmera deslizando** na metade direita (ou na tela toda, ou numa área desenhada), em Ajustes › Câmera. No app ela usa o analógico direito; o modo Mouse existe, mas o Android mostra a setinha do mouse.
- Começa **minimizado** (uma bolinha arrastável). Minimiza sozinho no Início, nos Recentes, em outro app ou com o celular em pé, e volta sozinho quando você volta ao jogo deitado.
- O controle se atualiza sozinho pelo GitHub, como o app Controle na Tela.
- Depois que o celular reinicia, é preciso iniciar o Shizuku de novo.

## Atualização automática

Tudo sai deste repositório. Quando o arquivo `dist/boosteroid-controle.user.js` muda na branch `main`:
- **App:** baixa a versão nova ao abrir (se o GitHub demorar mais de 3 s, usa a última que tem e atualiza na próxima).
- **Extensão:** baixa a versão nova em segundo plano (no máximo uma vez por hora) e usa a partir da próxima abertura do jogo.
- **Userscript:** o Tampermonkey/Violentmonkey atualiza pelo `@updateURL`.
- **Favorito:** usar o favorito "Instalar controle" de novo baixa a versão nova.

Um APK novo só é necessário quando o próprio app muda. A cada envio, o GitHub Actions monta o APK e publica tudo em **Releases**.

## O que dá para fazer

- Mover, redimensionar, duplicar e excluir botões; trocar a função de qualquer botão; texto, ícones prontos ou imagem do celular; fundo e cor.
- Opacidade, atraso, turbo, travar, "acionar o que estiver embaixo", "ativar ao passar o dedo", "girar a câmera enquanto segura".
- Analógicos fixo, flutuante e arrastar; câmera por deslize como nos jogos de celular (como **mouse** durante a partida).
- Perfis por jogo, modelo pronto do Battlefield 6, exportar/importar, desfazer, restaurar padrão.
- Tela sem faixas pretas (preencher/esticar), tela cheia, vibração ao tocar e junto com o jogo.
- Botões de **teclado e mouse** (teclas, cliques e roda) e **combinações**: um botão aperta vários, cada um com o seu atraso.
- **Só ao soltar**: o botão (ou só alguns itens da combinação) age quando você tira o dedo, com duração do toque ajustável.
- **Formatos** de botão (círculo, quadrado, pílula, retângulo) e ícone de controle riscado quando os botões estão ocultos.
- **Giroscópio**: mira (girar o celular move a câmera) ou volante (inclinar vira o analógico esquerdo), sempre, segurando um botão ou mirando.
- **Área de deslize desenhada** com o dedo, **tela ligada** enquanto os botões estão à mostra, **ping e FPS** na tela e **perfil automático** por jogo.

## Estrutura

- `web/src/boosteroid-controle.user.js`: o controle (é o único código que precisa mudar na maioria das atualizações).
- `web/build.js`: gera `dist/` e a cópia que vai dentro do app (`cd web && npm install && node build.js`).
- `web/test/`: testes com Playwright (toques simulados).
- `android/app/`: o app Controle na Tela (um navegador embutido em tela cheia que injeta o controle antes de a página carregar).
- `android/bt/`: o app Controle Bluetooth (o celular vira controle HID para a TV).
- `.github/workflows/bt-teste.yml`: abre o Controle Bluetooth num emulador e guarda prints no branch `prints-teste`.
- `.github/workflows/apk.yml`: monta o APK e publica em Releases.

A chave `android/app/controle.keystore` assina o APK sempre com a mesma assinatura, para uma versão nova instalar por cima da antiga sem perder o login. Ela é pública neste repositório: instale APKs só daqui.

Projeto pessoal, sem ligação com a Boosteroid.
