package io.github.pocoto1303.controlebt;

import android.Manifest;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import rikka.shizuku.Shizuku;

/**
 * Controle Sobreposto (experimental): o controle do primeiro projeto (o script da extensão), com o
 * fundo do Controle Bluetooth. Cria um controle virtual no próprio celular (pelo Shizuku) e desenha
 * os botões por cima do app oficial do Boosteroid. Esta tela serve para ligar, personalizar e testar.
 */
public class SzActivity extends MainActivity {
    private static final int REQ_SHIZUKU = 77, REQ_FILE = 78;
    private AlertDialog setup;
    private WebPad web;
    private ValueCallback<Uri[]> fileCb;

    private final Shizuku.OnRequestPermissionResultListener permListener = (code, result) -> runOnUiThread(() -> {
        setStatus();
        if (setup != null && setup.isShowing()) { setup.dismiss(); showSetup(); }
    });
    private final Shizuku.OnBinderReceivedListener binderListener = () -> runOnUiThread(this::setStatus);
    private final Shizuku.OnBinderDeadListener deadListener = () -> runOnUiThread(this::setStatus);

    @Override
    protected boolean useBluetooth() { return false; }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        // o fundo (com os LEDs) embaixo e o controle do script por cima
        PadView frame = pad();
        frame.frameOnly = true;
        ((ViewGroup) frame.getParent()).removeView(frame);
        Vibrator vib = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        web = new WebPad(this, new WebPad.Out() {
            @Override public void pad(byte[] r) { }
            @Override public void keyboard(byte[] r) { }
            @Override public void mouse(byte[] r) { }
            @Override public void vibrate(int ms) {
                if (vib != null && ms > 0) try { vib.vibrate(VibrationEffect.createOneShot(Math.min(ms, 1500), VibrationEffect.DEFAULT_AMPLITUDE)); } catch (Exception ignored) { }
            }
            @Override public void extra(int i) { showSetup(); }
        }, false, "Ligar sobreposto");
        web.view.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try { startActivityForResult(p.createIntent(), REQ_FILE); } catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.addView(frame, new FrameLayout.LayoutParams(-1, -1));
        root.addView(web.view, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        // versão nova do controle no GitHub: entra na hora nesta tela (e o controle sobreposto relê ao voltar)
        WebPad.checkUpdate(this, () -> { if (web != null) web.reload(); toast("Controle atualizado para a versão " + WebPad.versionOf(this) + "."); });
        try {
            Shizuku.addRequestPermissionResultListener(permListener);
            Shizuku.addBinderReceivedListenerSticky(binderListener);
            Shizuku.addBinderDeadListener(deadListener);
        } catch (Throwable ignored) { }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 5);
        if (b == null && getIntent().getStringExtra("abrir") == null && !getIntent().getBooleanExtra("iniciar", false))
            pad().postDelayed(this::showSetup, 600);
    }

    @Override
    protected void onDestroy() {
        try {
            Shizuku.removeRequestPermissionResultListener(permListener);
            Shizuku.removeBinderReceivedListener(binderListener);
            Shizuku.removeBinderDeadListener(deadListener);
        } catch (Throwable ignored) { }
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE) {
            if (fileCb != null) fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCb = null;
            return;
        }
        super.onActivityResult(code, result, data);
    }

    private boolean firstResume = true;

    @Override
    protected void onResume() {
        super.onResume();
        if (!firstResume && web != null) web.reload();   // pega o que foi personalizado no controle sobreposto
        firstResume = false;
        // enquanto esta tela está aberta, o controle sobreposto some (senão ficaria por cima dela)
        if (OverlayService.running) startService(new Intent(this, OverlayService.class).setAction(OverlayService.ACTION_PAUSE));
        setStatus();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (OverlayService.running) startService(new Intent(this, OverlayService.class).setAction(OverlayService.ACTION_RESUME));
    }

    @Override
    protected void onNewIntent(Intent it) {
        super.onNewIntent(it);
        setIntent(it);
        testHooks(it);
    }

    @Override
    protected void testHooks(Intent it) {
        super.testHooks(it);
        if ("sobreposto".equals(it.getStringExtra("abrir"))) pad().postDelayed(this::showSetup, 300);
        if (it.getBooleanExtra("pedirshizuku", false)) pad().postDelayed(this::askShizuku, 800);
        if (it.getBooleanExtra("iniciar", false)) pad().postDelayed(() -> startOverlay(false), 800);
    }

    @Override
    protected void setStatus() {
        PadView p = pad();
        if (p == null) return;
        if (OverlayService.running) { p.status = 2; p.statusText = "Sobreposto ligado"; }
        else if (VirtualPad.shizukuGranted()) { p.status = 1; p.statusText = "Toque ⌃ para ligar"; }
        else { p.status = 0; p.statusText = VirtualPad.shizukuRunning() ? "Permita o Shizuku" : "Shizuku desligado"; }
        p.invalidate();
    }

    /** Aba de baixo e "Jogadores": a tela de ligar o controle sobreposto. */
    @Override
    public void onConnect() { showSetup(); }

    @Override
    public void onPlayers() { showSetup(); }

    private void askShizuku() {
        try {
            if (!VirtualPad.shizukuRunning()) { toast("Inicie o Shizuku primeiro."); return; }
            if (Shizuku.isPreV11()) { toast("Atualize o Shizuku."); return; }
            Shizuku.requestPermission(REQ_SHIZUKU);
        } catch (Throwable t) { toast("Não deu para pedir a permissão: " + t.getMessage()); }
    }

    private void startOverlay(boolean leave) {
        if (!VirtualPad.shizukuGranted()) { toast("Falta a permissão do Shizuku."); showSetup(); return; }
        if (!Settings.canDrawOverlays(this)) { toast("Falta a permissão de aparecer sobre outros apps."); showSetup(); return; }
        startForegroundService(new Intent(this, OverlayService.class));
        setStatus();
        if (leave) moveTaskToBack(true);
    }

    private void stopOverlay() {
        startService(new Intent(this, OverlayService.class).setAction(OverlayService.ACTION_STOP));
        pad().postDelayed(this::setStatus, 400);
    }

    private void showSetup() {
        if (setup != null && setup.isShowing()) setup.dismiss();
        boolean run = VirtualPad.shizukuRunning(), perm = VirtualPad.shizukuGranted(),
                ov = Settings.canDrawOverlays(this), on = OverlayService.running;
        AlertDialog.Builder b = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
        Ui ui = new Ui(b);
        LinearLayout root = ui.col();
        root.addView(ui.note("Experimental. Cria um controle virtual no próprio celular e desenha os botões por cima do app "
                + "oficial do Boosteroid. Para o Boosteroid, é como se um controle estivesse conectado."));

        root.addView(ui.title((run ? "✓ " : "✗ ") + "1. Shizuku ligado"));
        if (!run) {
            root.addView(ui.note("Como ligar (só a primeira vez dá mais trabalho):\n"
                    + "• Instale o app Shizuku (Play Store ou shizuku.rikka.app).\n"
                    + "• Ative as Opções do desenvolvedor: Configurações › Sobre o telefone › toque 7 vezes em \"Número da versão\".\n"
                    + "• Ligue o Wi-Fi e, nas Opções do desenvolvedor, ligue a \"Depuração sem fio\".\n"
                    + "• Abra o Shizuku › \"Iniciar com depuração sem fio\" › Parear (siga as instruções) › Iniciar.\n"
                    + "Depois que o celular reinicia, é preciso abrir o Shizuku e tocar em Iniciar de novo."));
            root.addView(ui.row(ui.button("Abrir o Shizuku", this::openShizuku), ui.button("Verificar de novo", this::showSetup)));
        }
        root.addView(ui.title((perm ? "✓ " : "✗ ") + "2. Permissão do Shizuku para este app"));
        if (run && !perm) root.addView(ui.button("Permitir", this::askShizuku));
        root.addView(ui.title((ov ? "✓ " : "✗ ") + "3. Aparecer sobre outros apps"));
        if (!ov) root.addView(ui.button("Permitir", () -> {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { toast("Abra Configurações › Apps › Controle Sobreposto › Aparecer sobre outros apps."); }
        }));

        root.addView(ui.title("Controle sobreposto: " + (on ? "ligado" : "desligado")));
        root.addView(ui.toggle("Mostrar sozinho quando voltar ao jogo", getSharedPreferences("controle", MODE_PRIVATE).getBoolean("autoMostrar", true),
                v -> getSharedPreferences("controle", MODE_PRIVATE).edit().putBoolean("autoMostrar", v).apply()));
        root.addView(ui.note("O controle começa minimizado (só uma bolinha). Ele minimiza sozinho quando você vai para a tela inicial, "
                + "os apps recentes, outro app ou deixa o celular em pé, e volta sozinho quando você volta ao jogo com o celular deitado."));
        if (on) root.addView(ui.button("Desligar", () -> { stopOverlay(); if (setup != null) setup.dismiss(); }));
        else root.addView(ui.button("Ligar e sair para abrir o Boosteroid", () -> { if (setup != null) setup.dismiss(); startOverlay(true); }));
        root.addView(ui.note("Com ele ligado, abra o app do Boosteroid, entre no jogo e toque na bolinha. A abinha \"Ocultar\" embaixo "
                + "esconde o controle (a bolinha dá para arrastar). Botão central › Personalizar abre este app para mudar os botões. "
                + "Para desligar: notificação \"Controle sobreposto ligado\" › Desligar.\n\n"
                + "Se o Boosteroid não reagir aos botões, me conte: pode ser que ele ignore controles virtuais."));
        setup = b.setTitle("Controle sobreposto").setView(ui.scroll(root)).setPositiveButton("Fechar", null).show();
    }

    private void openShizuku() {
        Intent i = getPackageManager().getLaunchIntentForPackage("moe.shizuku.privileged.api");
        if (i == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://shizuku.rikka.app/download/"));
        try { startActivity(i); } catch (Exception e) { toast("Instale o Shizuku pela Play Store."); }
    }
}
