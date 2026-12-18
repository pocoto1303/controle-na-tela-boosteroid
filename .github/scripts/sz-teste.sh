#!/bin/bash
# Testa o Controle Sobreposto: Shizuku de verdade + controle virtual + botões desenhados por cima de outra tela.
set -x
P=io.github.pocoto1303.controlesz
A=io.github.pocoto1303.controlebt
mkdir -p prints
shot() { sleep 1.5; adb exec-out screencap -p > "prints/sz-$1.png"; }
tapText() {
  adb shell rm -f /sdcard/ui.xml; timeout 40 adb shell uiautomator dump /sdcard/ui.xml; timeout 20 adb pull /sdcard/ui.xml prints/ui.xml >/dev/null || return
  python3 - "$1" <<'PY' > /tmp/xy
import re, sys
t = sys.argv[1].lower(); s = open('prints/ui.xml', encoding='utf-8').read()
for m in re.finditer(r'text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s):
    if m.group(1).lower().startswith(t):
        x1, y1, x2, y2 = map(int, m.groups()[1:]); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
  read X Y < /tmp/xy; [ -n "$X" ] && adb shell input tap $X $Y
}
adb shell settings put secure immersive_mode_confirmations confirmed
# o emulador do GitHub trava com o efeito de desfoque de janelas
adb shell wm disable-blur true
# esconde janelas de "app não está respondendo" do próprio emulador (ele fica lento logo depois de ligar)
adb shell settings put global hide_error_dialogs 1
sleep 20
adb shell settings put global disable_window_blurs 1
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
read W H <<< "$(adb shell wm size | tail -1 | grep -o '[0-9]*x[0-9]*' | python3 -c 'import sys; a,b=map(int,sys.stdin.read().split("x")); print(max(a,b), min(a,b))')"
D=$(adb shell wm density | tail -1 | tr -dc '0-9'); DP=$(python3 -c "print($D/160)")
px() { python3 -c "import math; W=$W; H=$H; DP=$DP; print(int($1))"; }
ev() { adb shell input motionevent "$1" $(px "$2") $(px "$3"); }

python3 -m pip install --quiet pillow
# ---- Shizuku ----
adb install -r shizuku.apk
SH=$(adb shell pm path moe.shizuku.privileged.api | head -1 | tr -d '\r' | sed 's/package://;s/base.apk$//')
echo "Shizuku em $SH"
adb shell ls -R "$SH" | head -30
adb shell am start -n moe.shizuku.privileged.api/moe.shizuku.manager.MainActivity; sleep 4
adb shell ls /sdcard/Android/data/moe.shizuku.privileged.api/ 2>&1 | head
for f in lib/x86_64/libshizuku.so lib/x86/libshizuku.so; do adb shell "[ -f $SH$f ] && $SH$f"; done
adb shell "[ -f /sdcard/Android/data/moe.shizuku.privileged.api/start.sh ] && sh /sdcard/Android/data/moe.shizuku.privileged.api/start.sh"
sleep 3
adb shell ps -A | grep -i shizuku
adb shell am force-stop moe.shizuku.privileged.api

# ---- nosso app ----
adb install -r android/sz/build/outputs/apk/debug/sz-debug.apk
adb shell appops set $P SYSTEM_ALERT_WINDOW allow
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell am start -n $P/$A.SzActivity --ez semleds true --es abrir sobreposto; sleep 5
shot 01-tela-de-ligar
adb shell am start -n $P/$A.SzActivity --ez semleds true --ez pedirshizuku true; sleep 4
shot 02-pedido-shizuku
tapText "wait"; sleep 1
tapText "allow all"; sleep 2
shot 03-depois-de-permitir
adb shell am start -n $P/$A.SzActivity --ez semleds true --es abrir sobreposto; sleep 4
shot 04-tudo-pronto
adb shell input keyevent KEYCODE_BACK
adb shell am start -n $P/$A.SzActivity --ez semleds true --ez iniciar true; sleep 5
adb shell am start -n $P/$A.TesteActivity; sleep 4
shot 05-comeca-minimizado
# toca na bolinha para abrir o controle (acha a bolinha pela cor roxa da borda no print)
tapBubble() {
  adb exec-out screencap -p > /tmp/tela.png
  python3 - <<'PY' > /tmp/xy
from PIL import Image
im = Image.open('/tmp/tela.png').convert('RGB'); w, h = im.size; px = im.load()
xs, ys = [], []
for y in range(0, h, 2):
    for x in range(0, w, 2):
        r, g, b = px[x, y]
        if r > 140 and b > 180 and g < 80: xs.append(x); ys.append(y)
print((min(xs) + max(xs)) // 2 if xs else '', (min(ys) + max(ys)) // 2 if ys else '')
PY
  read X Y < /tmp/xy; echo "bolinha em $X $Y"; [ -n "$X" ] && adb shell input tap $X $Y
}
tapBubble; sleep 2
shot 05b-aberto-pela-bolinha
echo "===== controle virtual no Android ====="
adb shell dumpsys input | grep -A12 "^    [0-9]*: Controle na Tela" | head -40
echo "===== toques no controle sobreposto ====="
ev DOWN "W*.824" "H*.41"; sleep 0.4; ev UP "W*.824" "H*.41"; sleep 0.4                       # A
ev DOWN "W*.9425" "H*.192"; sleep 0.4; ev UP "W*.9425" "H*.192"; sleep 0.4                   # RT
ev DOWN "W*.183" "H*.306+H*.12"; sleep 0.4; ev UP "W*.183" "H*.306+H*.12"; sleep 0.4         # direcional baixo
ev DOWN "W*.75" "H*.75"; ev MOVE "W*.75+90" "H*.75-60"; sleep 0.4; ev UP "W*.75+90" "H*.75-60"; sleep 0.4   # analógico direito
shot 06-depois-dos-toques
# teclado pelo botão central
adb shell input tap $(px "W*.502") $(px "H*.366"); sleep 1
adb shell input tap $(px "W*.502+math.cos(math.radians(131))*H*.0765*2.1") $(px "H*.366+math.sin(math.radians(131))*H*.0765*2.1"); sleep 1.5
shot 07-teclado
ev DOWN "W*.5" "H*.55"; sleep 0.3; ev UP "W*.5" "H*.55"; sleep 0.5
adb shell input keyevent KEYCODE_BACK; sleep 1
echo "===== minimizar e mostrar sozinho ====="
adb shell input keyevent KEYCODE_HOME; sleep 3
shot 08-inicio-minimizado
adb shell am start -n $P/$A.TesteActivity; sleep 3
shot 09-voltou-ao-jogo
adb shell input keyevent KEYCODE_APP_SWITCH; sleep 3
shot 10-recentes-minimizado
adb shell input keyevent KEYCODE_HOME; sleep 1
echo "===== o que a tela de teste recebeu ====="
timeout 30 adb logcat -d -s CtrlTeste:D CtrlSobreposto:I | tail -70
timeout 60 adb logcat -d -t 20000 > prints/sz-logcat.txt
grep -A30 "FATAL EXCEPTION" prints/sz-logcat.txt && echo "ERRO: o app travou" || echo "sem travamentos"
true
