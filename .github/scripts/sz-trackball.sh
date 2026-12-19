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
adb shell setprop debug.hwui.renderer skiagl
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

# ===== experimento: o que a tela recebe do trackball (comando "input" x injeção direta pelo Shizuku) =====
adb shell input keyevent KEYCODE_BACK
for ROT in 1 3; do
  adb shell settings put system user_rotation $ROT; sleep 2
  adb logcat -c
  adb shell am start -n $P/$A.TesteActivity; sleep 4
  echo "### rotação $ROT: comando input" | tee -a prints/tb-log.txt
  adb shell input trackball roll 8 0; sleep 1
  adb shell input trackball roll 0 8; sleep 1
  for V in 0 1 2; do
    adb shell am start -n $P/$A.TesteActivity --es tb "$V,8,0"; sleep 2.5
    adb shell am start -n $P/$A.TesteActivity --es tb "$V,0,8"; sleep 2.5
  done
  adb shell am start -n $P/$A.TesteActivity --es tb "0,40,-25"; sleep 2.5
  shot tb-rot$ROT
  adb logcat -d -s CtrlTeste:D | grep -E "trackball|injetado|tecla" | tee -a prints/tb-log.txt
done
# ===== giroscópio do app: gira o sensor do emulador e vê o trackball chegar =====
adb shell settings put system user_rotation 1; sleep 2
adb logcat -c
adb shell am start -n $P/$A.TesteActivity --ez gyro true; sleep 2
echo "### giroscópio: 0,5 rad/s no eixo y (gamma) por ~1 s, depois 0,5 rad/s no eixo x (beta)" | tee -a prints/tb-log.txt
adb emu sensor status | tee -a prints/tb-log.txt
adb emu sensor set gyroscope 0:0.5:0; sleep 1; adb emu sensor set gyroscope 0:0:0; sleep 1.5
adb emu sensor set gyroscope 0.5:0:0; sleep 1; adb emu sensor set gyroscope 0:0:0; sleep 6
adb logcat -d -s CtrlTeste:D CtrlSobreposto:* AndroidRuntime:E | tail -60 | tee -a prints/tb-log.txt
adb emu sensor get gyroscope | tee -a prints/tb-log.txt
adb logcat -d -s CtrlTeste:D | grep -c "trackball recebido" | sed 's/^/eventos de trackball: /' | tee -a prints/tb-log.txt
