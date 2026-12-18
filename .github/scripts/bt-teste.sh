#!/bin/bash
# Abre o Controle Bluetooth no emulador, mexe nele e tira prints (pasta prints/).
set -x
P=io.github.pocoto1303.controlebt
mkdir -p prints
shot() { sleep 1.5; adb exec-out screencap -p > "prints/$1.png"; }
# acha um texto na tela (diálogos do Android) e toca nele
tapText() {
  adb shell rm -f /sdcard/ui.xml; timeout 40 adb shell uiautomator dump /sdcard/ui.xml; timeout 20 adb pull /sdcard/ui.xml prints/ui.xml >/dev/null || return
  python3 - "$1" <<'PY' > /tmp/xy
import re, sys
t = sys.argv[1]; s = open('prints/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).startswith(t):
        x1, y1, x2, y2 = map(int, m.groups()[1:]); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
  read X Y < /tmp/xy; [ -n "$X" ] && adb shell input tap $X $Y
}
adb logcat -c
adb install -r android/bt/build/outputs/apk/debug/bt-debug.apk
adb shell pm grant $P android.permission.BLUETOOTH_CONNECT
adb shell pm grant $P android.permission.BLUETOOTH_ADVERTISE
adb shell svc bluetooth enable
# o aviso "Viewing full screen" do Android (só aparece na 1ª vez) cobriria a tela
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
# o app fica deitado: largura = o lado maior da tela
read W H <<< "$(adb shell wm size | tail -1 | grep -o '[0-9]*x[0-9]*' | python3 -c 'import sys; a,b=map(int,sys.stdin.read().split("x")); print(max(a,b), min(a,b))')"
echo "tela $W x $H"
D=$(adb shell wm density | tail -1 | tr -dc '0-9'); DP=$(python3 -c "print($D/160)")
px() { python3 -c "import math; W=$W; H=$H; print(int($1))"; }
start() { adb shell am force-stop $P; adb shell am start -n $P/.MainActivity "$@"; sleep 6; }
# item do menu central: 0 = personalizar, 1 = teclado, 2 = mouse
menuItem() { A=$(python3 -c "print([165,118,62][$1])"); adb shell input tap $(px "W*.502") $(px "H*.366"); sleep 1
  adb shell input tap $(px "W*.502+math.cos(math.radians($A))*H*.0765*1.95") $(px "H*.366+math.sin(math.radians($A))*H*.0765*1.95"); }

start
shot 01-inicio
# A, RT, direcional para baixo e analógico direito apertados (igual à 3ª print)
start --ez demo true
shot 02-apertados
start
# analógico aparece onde o dedo encosta
adb shell input motionevent DOWN $(px "W*.30") $(px "H*.70")
adb shell input motionevent MOVE $(px "W*.30+40*$DP") $(px "H*.70-25*$DP"); shot 03-analogico-flutuante
adb shell input motionevent UP $(px "W*.30+40*$DP") $(px "H*.70-25*$DP")
# menu do botão central
adb shell input tap $(px "W*.502") $(px "H*.366"); shot 04-menu-central
adb shell input tap $(px "W*.502") $(px "H*.366"); sleep 1
menuItem 1; shot 05-teclado
adb shell input motionevent DOWN $(px "W*.5") $(px "H*.55"); shot 06-teclado-tecla; adb shell input motionevent UP $(px "W*.5") $(px "H*.55")
adb shell input keyevent KEYCODE_BACK; sleep 1
menuItem 2; shot 07-mouse
adb shell input motionevent DOWN $(px "W*.2") $(px "H*.82"); shot 08-mouse-clique; adb shell input motionevent UP $(px "W*.2") $(px "H*.82")
adb shell input keyevent KEYCODE_BACK; sleep 1
menuItem 0; shot 09-personalizar
adb shell input tap $(px "W*.824") $(px "H*.41"); shot 10-A-escolhido
adb shell input swipe $(px "W*.824") $(px "H*.41") $(px "W*.70") $(px "H*.62") 900; shot 11-A-movido
adb shell input keyevent KEYCODE_BACK; sleep 1
# aba de baixo: conexão (LEDs parados para a leitura dos textos da tela funcionar)
start --ez semleds true
adb shell input tap $(px "W*.5") $(px "H*.93"); shot 12-conexao
tapText "Como conectar"; shot 13-ajuda
adb shell input keyevent KEYCODE_BACK
# reabre: o layout tem que continuar salvo
start; shot 14-reaberto
timeout 60 adb logcat -d -t 20000 > prints/logcat.txt
grep -A40 "FATAL EXCEPTION" prints/logcat.txt && echo "ERRO: o app travou" || echo "sem travamentos"
grep -iE "hid|controlebt" prints/logcat.txt | tail -60 > prints/bluetooth.txt
cat prints/bluetooth.txt
true
