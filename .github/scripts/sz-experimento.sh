#!/bin/bash
# Experimento: o Android deixa o usuário "shell" (o mesmo nível do Shizuku) criar um controle virtual com a ferramenta "hid"?
set -x
adb shell id
adb shell getprop ro.build.version.release
adb shell ls -l /dev/uhid /dev/uinput
adb shell which hid uinput
adb push .github/scripts/sz-hid-teste.txt /data/local/tmp/hid.txt
# grava o que o kernel recebe enquanto o controle virtual existe
(timeout 9 adb shell getevent -l > /tmp/eventos.txt 2>&1) &
sleep 1
(adb shell hid /data/local/tmp/hid.txt > /tmp/hid-saida.txt 2>&1) &
sleep 2.2
echo "===== dumpsys input (controle virtual) ====="
adb shell dumpsys input | grep -B1 -A22 "Controle na Tela" | head -80
sleep 8
echo "===== saída do hid ====="
cat /tmp/hid-saida.txt | head -30
echo "===== eventos do kernel ====="
grep -vE "^\s*$" /tmp/eventos.txt | grep -E "add device|name:|EV_KEY|EV_ABS|EV_REL" | head -60
true
