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
# o emulador do GitHub trava com o efeito de desfoque de janelas
adb shell wm disable-blur true
# esconde janelas de "app não está respondendo" do próprio emulador (ele fica lento logo depois de ligar)
adb shell settings put global hide_error_dialogs 1
sleep 20
adb shell settings put global disable_window_blurs 1
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
# o app fica deitado: largura = o lado maior da tela
read W H <<< "$(adb shell wm size | tail -1 | grep -o '[0-9]*x[0-9]*' | python3 -c 'import sys; a,b=map(int,sys.stdin.read().split("x")); print(max(a,b), min(a,b))')"
echo "tela $W x $H"
D=$(adb shell wm density | tail -1 | tr -dc '0-9'); DP=$(python3 -c "print($D/160)")
px() { python3 -c "import math; W=$W; H=$H; print(int($1))"; }
start() { adb shell am force-stop $P; adb shell am start -n $P/.MainActivity "$@"; sleep 6; }
# item do menu central: 0 = personalizar, 1 = teclado, 2 = mouse
menuItem() { A=$(python3 -c "print([172,131,90,49,8][$1])"); adb shell input tap $(px "W*.502") $(px "H*.366"); sleep 1
  adb shell input tap $(px "W*.502+math.cos(math.radians($A))*H*.0765*2.1") $(px "H*.366+math.sin(math.radians($A))*H*.0765*2.1"); }

start
shot 01-inicio
CFG=$(python3 - <<'PY'
import json, base64
c = {"app": "controle-bluetooth", "v": 2, "cfg": {"vibMs": 30, "theme": 1, "gyro": 1},
     "layout": [
        {"id": "a", "x": .824, "y": .41, "s": .134, "label": "A", "outs": [{"o": "p:0", "d": 0}, {"o": "k:26", "d": 100}]},
        {"id": "b", "x": .874, "y": .296, "s": .134, "label": "B", "relMs": 150, "outs": [{"o": "p:1", "d": 0, "r": True}]},
        {"id": "x", "x": .773, "y": .296, "s": .134, "label": "X", "cam": True, "outs": [{"o": "p:3", "d": 0}]},
        {"id": "areaT", "custom": True, "kind": 5, "x": .5, "y": .62, "s": .3, "aspect": 2.2, "sens": 1},
        {"id": "cT", "custom": True, "kind": 0, "x": .35, "y": .62, "s": .134, "label": "W+M1",
         "outs": [{"o": "k:26", "d": 0}, {"o": "m:1", "d": 50}]}]}
print(base64.urlsafe_b64encode(json.dumps(c).encode()).decode())
PY
)
start --ez semleds true --es config "$CFG" --es abrir editar; shot 16-personalizar-com-area
start --ez semleds true --es config "$CFG" --es abrir funcao; shot 17-funcao
adb shell input swipe $(px "W*.5") $(px "H*.75") $(px "W*.5") $(px "H*.25") 400; shot 18-funcao-rolada
start --ez semleds true --es config "$CFG" --es abrir giroscopio; shot 22-giroscopio
start --ez semleds true --es abrir jogadores; shot 23-jogadores
start --ez semleds true --es config "$CFG" --es abrir opcoes; shot 19-opcoes
adb shell input swipe $(px "W*.5") $(px "H*.8") $(px "W*.5") $(px "H*.15") 400; shot 20-opcoes-rolada
adb shell input swipe $(px "W*.5") $(px "H*.8") $(px "W*.5") $(px "H*.15") 400; shot 21-opcoes-fim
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

# ---- configuração de teste: várias funções, atraso, "só ao soltar", área de câmera, câmera segurando, giroscópio ----
adb logcat -c
start --es config "$CFG" --ez log true
shot 15-config
ev() { adb shell input motionevent "$1" $(px "$2") $(px "$3"); }
echo "== A (A + W 100 ms depois)"; ev DOWN "W*.824" "H*.41"; sleep 0.6; ev UP "W*.824" "H*.41"; sleep 0.5
echo "== B (só ao soltar, 150 ms)"; ev DOWN "W*.874" "H*.296"; sleep 0.5; ev UP "W*.874" "H*.296"; sleep 0.5
echo "== área de câmera"; ev DOWN "W*.46" "H*.58"; ev MOVE "W*.48" "H*.60"; ev MOVE "W*.50" "H*.62"; ev UP "W*.50" "H*.62"; sleep 0.5
echo "== X com câmera"; ev DOWN "W*.773" "H*.296"; ev MOVE "W*.79" "H*.31"; ev MOVE "W*.81" "H*.32"; ev UP "W*.81" "H*.32"; sleep 0.5
echo "== botão novo W+M1"; ev DOWN "W*.35" "H*.62"; sleep 0.4; ev UP "W*.35" "H*.62"; sleep 0.5
echo "== giroscópio"; adb emu sensor set gyroscope 0:1.5:0; sleep 0.4; adb emu sensor set gyroscope 0:0:0; sleep 0.3
timeout 30 adb logcat -d -s CtrlTeste:D > prints/registro.txt
cat prints/registro.txt
timeout 60 adb logcat -d -t 20000 > prints/logcat.txt
grep -A40 "FATAL EXCEPTION" prints/logcat.txt && echo "ERRO: o app travou" || echo "sem travamentos"
grep -iE "hid|controlebt" prints/logcat.txt | tail -60 > prints/bluetooth.txt
cat prints/bluetooth.txt
# ===== tipo de aparelho do Bluetooth (classe): o Android aplica o valor da configuração ao religar? =====
{
  echo "== classe antes: $(adb shell settings get global bluetooth_class_of_device)"
  adb shell dumpsys bluetooth_manager | grep -iE "class of device|ClassOfDevice|cod[^e]|bluetoothClass" | head -5
  adb shell settings put global bluetooth_class_of_device 9480
  adb shell cmd bluetooth_manager disable; sleep 4; adb shell cmd bluetooth_manager enable; sleep 8
  echo "== classe depois (esperado 2508 = controle pronto para parear): $(adb shell settings get global bluetooth_class_of_device)"
  adb shell cmd bluetooth_manager wait-for-state:STATE_ON 2>/dev/null; sleep 2
  echo "== linhas que o app lê:"; adb shell dumpsys bluetooth_manager | grep -iE "BluetoothClass|scan ?mode" | head -8
  adb shell dumpsys bluetooth_manager | grep -iE "class of device|ClassOfDevice|cod[^e]|bluetoothClass" | head -5
  adb shell dumpsys bluetooth_manager | grep -iE "^ *(name|address|state|class)" | head -10
  adb shell settings delete global bluetooth_class_of_device
} 2>&1 | tee prints/classe.txt
true
