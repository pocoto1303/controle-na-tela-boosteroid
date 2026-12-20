package io.github.pocoto1303.controlebt;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothHidDevice;
import android.bluetooth.BluetoothHidDeviceAppQosSettings;
import android.bluetooth.BluetoothHidDeviceAppSdpSettings;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Controle Bluetooth: o celular vira um controle Bluetooth comum (HID), que a TV, o TV box ou o PC
 * reconhecem como qualquer outro controle. Por isso funciona com o app oficial do Boosteroid na TV.
 */
public class MainActivity extends Activity implements PadView.Host {

    private static final int REQ_PERM = 1, REQ_ENABLE = 2, REQ_VISIBLE = 3, REQ_EXPORT = 4, REQ_IMPORT = 5, REQ_SCAN = 6;
    private TvFinder finder;
    private static final String P_LAYOUT = "layout", P_LAST = "ultimo";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private PadView pad;
    private final Cfg cfg = new Cfg();
    private Gyro gyro;
    private Vibrator vib;
    private BluetoothAdapter adapter;
    private BluetoothHidDevice hid;
    private BluetoothDevice host;
    private boolean registered, starting;
    private byte[] last;
    private String error;

    // ---------- ciclo de vida ----------

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("controle", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getAttributes().layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        vib = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        cfg.load(prefs);
        pad = new PadView(this, this);
        pad.cfg = cfg;
        try { pad.fromJson(new JSONArray(prefs.getString(P_LAYOUT, "[]"))); } catch (Exception ignored) { }
        gyro = new Gyro(this, pad, this::displayRotation, (bt, mx, my) -> onMouse(bt, mx, my, 0));
        setContentView(pad);
        // só para os prints de teste automático
        if (getIntent().getBooleanExtra("demo", false)) pad.postDelayed(pad::demo, 800);
        if (getIntent().getBooleanExtra("semleds", false)) cfg.ledAnim = false;
        testHooks(getIntent());
        immersive();
        setStatus();
        if (useBluetooth()) {
            if (hasPerms()) startBt(); else askPerms();
            // o Bluetooth religou (por exemplo depois de mudar o tipo de aparelho): prepara o controle de novo
            registerReceiver(btState, new android.content.IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED));
            try { rikka.shizuku.Shizuku.addRequestPermissionResultListener(shizukuPerm); } catch (Throwable ignored) { }
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        immersive();
        if (useBluetooth() && hid == null && !starting && hasPerms()) startBt();
        gyro.update();
    }

    @Override
    protected void onPause() {
        super.onPause();
        pad.releaseAll();   // nada fica apertado se o app sair da tela
        gyro.stop();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (finder != null) finder.stop();
        if (useBluetooth()) {
            try { unregisterReceiver(btState); } catch (Exception ignored) { }
            try { rikka.shizuku.Shizuku.removeRequestPermissionResultListener(shizukuPerm); } catch (Throwable ignored) { }
        }
        try {
            if (hid != null) {
                hid.unregisterApp();
                adapter.closeProfileProxy(BluetoothProfile.HID_DEVICE, hid);
            }
        } catch (Exception ignored) { }
    }

    @Override
    public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) immersive();
    }

    @Override
    public void onBackPressed() {
        if (pad.mode() == PadView.EDIT) { pad.setMode(PadView.PLAY); onEditDone(); return; }
        if (pad.mode() != PadView.PLAY) { pad.setMode(PadView.PLAY); return; }
        super.onBackPressed();
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    // ---------- permissões ----------

    private String[] perms() {
        if (Build.VERSION.SDK_INT >= 31)
            return new String[] { Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE };
        return new String[0];
    }

    private boolean hasPerms() {
        for (String p : perms()) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    private void askPerms() {
        String[] p = perms();
        if (p.length > 0) requestPermissions(p, REQ_PERM);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code == REQ_SCAN) { if (scanPerms()) findTv(); else toast("Sem essa permissão o celular não consegue procurar a TV."); return; }
        if (code != REQ_PERM) return;
        if (hasPerms()) startBt();
        else { error = "Permita o Bluetooth para usar o controle"; setStatus(); }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_ENABLE) { starting = false; if (adapter != null && adapter.isEnabled()) startBt(); }
        if (code == REQ_EXPORT && result == RESULT_OK && data != null && data.getData() != null) {
            try (OutputStream o = getContentResolver().openOutputStream(data.getData())) {
                o.write(configJson().getBytes(StandardCharsets.UTF_8));
                toast("Configuração exportada.");
            } catch (Exception e) { toast("Não deu para salvar o arquivo."); }
        }
        if (code == REQ_IMPORT && result == RESULT_OK && data != null && data.getData() != null) {
            try (InputStream in = getContentResolver().openInputStream(data.getData())) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0 && buf.size() < 2_000_000) buf.write(b, 0, n);
                importJson(buf.toString("UTF-8"));
            } catch (Exception e) { toast("Não deu para ler o arquivo."); }
        }
    }

    // ---------- Bluetooth ----------

    @SuppressWarnings("MissingPermission")
    private void startBt() {
        if (starting || hid != null) return;
        BluetoothManager bm = (BluetoothManager) getSystemService(BLUETOOTH_SERVICE);
        adapter = bm == null ? null : bm.getAdapter();
        if (adapter == null) { error = "Este celular não tem Bluetooth"; setStatus(); return; }
        if (!adapter.isEnabled()) {
            starting = true;
            error = "Ligue o Bluetooth";
            setStatus();
            try { startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), REQ_ENABLE); }
            catch (Exception e) { starting = false; }
            return;
        }
        starting = true;
        boolean ok = adapter.getProfileProxy(this, new BluetoothProfile.ServiceListener() {
            @Override
            public void onServiceConnected(int profile, BluetoothProfile proxy) {
                hid = (BluetoothHidDevice) proxy;
                starting = false;
                register();
            }

            @Override
            public void onServiceDisconnected(int profile) {
                hid = null; host = null; registered = false; starting = false;
                setStatus();
            }
        }, BluetoothProfile.HID_DEVICE);
        if (!ok) {
            starting = false;
            error = "Este celular não permite virar controle Bluetooth";
            setStatus();
        }
    }

    @SuppressWarnings("MissingPermission")
    private void register() {
        // "só controle": se apresenta como um controle de jogo comum (sem teclado e mouse juntos), para TVs como as LG,
        // que recebem o aparelho combinado mas não o reconhecem como controle
        boolean po = padOnly();
        BluetoothHidDeviceAppSdpSettings sdp = new BluetoothHidDeviceAppSdpSettings(
                "Controle na Tela", "Controle de jogo", "Controle na Tela",
                po ? BluetoothHidDevice.SUBCLASS2_GAMEPAD : (byte) (BluetoothHidDevice.SUBCLASS1_COMBO | BluetoothHidDevice.SUBCLASS2_GAMEPAD),
                po ? Hid.PAD_DESCRIPTOR : Hid.DESCRIPTOR);
        clog("controle preparado: " + (po ? "só controle" : "controle + teclado e mouse"));
        // pede ao Bluetooth do celular o menor atraso possível no envio dos toques
        BluetoothHidDeviceAppQosSettings qos = new BluetoothHidDeviceAppQosSettings(
                BluetoothHidDeviceAppQosSettings.SERVICE_BEST_EFFORT, 800, 9, 0, 11250,
                BluetoothHidDeviceAppQosSettings.MAX);
        boolean ok;
        try { ok = hid.registerApp(sdp, null, qos, getMainExecutor(), callback); }
        catch (Exception e) { ok = false; }
        if (!ok) { error = "O Bluetooth do celular recusou virar controle"; setStatus(); return; }
        // se em 4 s não confirmou, o celular provavelmente não suporta
        ui.postDelayed(() -> {
            if (!registered && hid != null) { error = "O Bluetooth do celular não aceitou virar controle"; setStatus(); }
        }, 4000);
    }

    private final BluetoothHidDevice.Callback callback = new BluetoothHidDevice.Callback() {
        @Override
        public void onAppStatusChanged(BluetoothDevice plugged, boolean reg) {
            registered = reg;
            if (reg) {
                error = null;
                if (plugged != null) hid.connect(plugged);
                else reconnect();
            } else host = null;
            setStatus();
        }

        @Override
        public void onConnectionStateChanged(BluetoothDevice device, int state) {
            clog((state == BluetoothProfile.STATE_CONNECTED ? "conectado como controle a " : state == BluetoothProfile.STATE_CONNECTING ? "conectando como controle a "
                    : state == BluetoothProfile.STATE_DISCONNECTING ? "desconectando de " : "desconectado de ") + name(device));
            if (state == BluetoothProfile.STATE_CONNECTED) {
                host = device;
                connectAsked = 0;
                prefs.edit().putString(P_LAST, device.getAddress()).apply();
                last = null;
                send(true);
                toast("Conectado como controle a " + name(device));
            } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                if (device.equals(host)) host = null;
                // pediu para conectar e a TV derrubou sem aceitar: ela não aceita o celular como controle (ou não por esse caminho)
                else if (connectAsked > 0 && SystemClock.uptimeMillis() - connectAsked < 15000) {
                    connectAsked = 0;
                    toast(name(device) + " não aceitou o celular como controle.");
                }
            }
            setStatus();
        }

        @Override
        public void onGetReport(BluetoothDevice device, byte type, byte id, int size) {
            if (type != BluetoothHidDevice.REPORT_TYPE_INPUT) hid.reportError(device, BluetoothHidDevice.ERROR_RSP_INVALID_RPT_ID);
            else if (id == Hid.KEYBOARD_ID && !padOnly()) hid.replyReport(device, type, id, Hid.keyboard(0, new int[0]));
            else if (id == Hid.MOUSE_ID && !padOnly()) hid.replyReport(device, type, id, Hid.mouse(0, 0, 0, 0));
            else hid.replyReport(device, type, (byte) Hid.REPORT_ID, current());
        }

        @Override
        public void onSetReport(BluetoothDevice device, byte type, byte id, byte[] data) {
            hid.reportError(device, BluetoothHidDevice.ERROR_RSP_SUCCESS);
        }
    };

    @SuppressWarnings("MissingPermission")
    private void reconnect() {
        String a = prefs.getString(P_LAST, null);
        if (a == null || hid == null || adapter == null) return;
        try {
            for (BluetoothDevice d : adapter.getBondedDevices())
                if (d.getAddress().equals(a)) { hid.connect(d); return; }
        } catch (Exception ignored) { }
    }

    private byte[] cur;

    private byte[] current() { return cur != null ? cur : new Hid().report(); }

    @Override
    public void onPad(Hid state) {
        cur = state.report();
        if (testLog) { String h = hex(cur); if (!h.equals(lastPadLog)) { lastPadLog = h; tlog("pad " + h); } }
        send(false);
    }

    @SuppressWarnings("MissingPermission")
    private void send(boolean force) {
        if (hid == null || host == null) return;
        byte[] r = current();
        if (!force && Hid.same(r, last)) return;
        last = r;
        try { hid.sendReport(host, Hid.REPORT_ID, r); } catch (Exception ignored) { }
    }

    private byte[] lastKeys;

    @Override
    @SuppressWarnings("MissingPermission")
    public void onKeyboard(int mods, int[] keys) {
        byte[] r = Hid.keyboard(mods, keys);
        if (Hid.same(r, lastKeys)) return;
        lastKeys = r;
        tlog("teclado " + hex(r));
        if (hid == null || host == null) return;
        if (padOnly()) { kbmWarn(); return; }
        try { hid.sendReport(host, Hid.KEYBOARD_ID, r); } catch (Exception ignored) { }
    }

    @Override
    @SuppressWarnings("MissingPermission")
    public void onMouse(int buttons, int dx, int dy, int wheel) {
        tlog("mouse " + buttons + " " + dx + " " + dy + " " + wheel);
        if (hid == null || host == null) return;
        if (padOnly()) { kbmWarn(); return; }
        // movimentos grandes vão em pedaços de no máximo 127
        do {
            int sx = Math.max(-127, Math.min(127, dx)), sy = Math.max(-127, Math.min(127, dy));
            try { hid.sendReport(host, Hid.MOUSE_ID, Hid.mouse(buttons, sx, sy, wheel)); } catch (Exception ignored) { }
            dx -= sx; dy -= sy; wheel = 0;
        } while (dx != 0 || dy != 0);
    }

    @SuppressWarnings("MissingPermission")
    private String name(BluetoothDevice d) {
        try { String n = d.getName(); return n == null || n.isEmpty() ? d.getAddress() : n; }
        catch (Exception e) { return "aparelho"; }
    }

    /** A versão sobreposta (Shizuku) usa a mesma tela, sem Bluetooth. */
    protected boolean useBluetooth() { return true; }

    protected PadView pad() { return pad; }

    @SuppressWarnings("deprecation")
    int displayRotation() { return getWindowManager().getDefaultDisplay().getRotation(); }

    protected void setStatus() {
        ui.post(() -> {
            if (host != null) { pad.status = 2; pad.statusText = name(host); }
            else if (error != null) { pad.status = 0; pad.statusText = error; }
            else if (registered) { pad.status = 1; pad.statusText = "Toque ⌃ para conectar"; }
            else { pad.status = 0; pad.statusText = "Preparando…"; }
            pad.invalidate();
        });
    }

    // ---------- menu ----------

    /** Aba de baixo: conexão com a TV. */
    @Override
    public void onConnect() {
        pad.releaseAll();
        buzz(1);
        List<String> items = new ArrayList<>();
        List<Runnable> acts = new ArrayList<>();
        if (host != null) { items.add("Desconectar de " + name(host)); acts.add(this::disconnect); }
        items.add("Conectar a uma TV ou aparelho"); acts.add(this::pickDevice);
        items.add("Procurar a TV pelo celular e parear"); acts.add(this::findTv);
        if (GamepadIdentity.isOn(prefs)) {
            items.add("Ver como o celular aparece no Bluetooth"); acts.add(this::checkIdentity);
            items.add("Voltar o Bluetooth do celular ao normal"); acts.add(() -> gamepadIdentity(false));
        }
        else { items.add("Aparecer para a TV como controle (TVs LG e outras · precisa do Shizuku)"); acts.add(() -> gamepadIdentity(true)); }
        items.add("Ficar visível para a TV encontrar"); acts.add(this::visible);
        if (padOnly()) { items.add("Modo: só controle ✓ (tocar para voltar a ter teclado e mouse)"); acts.add(() -> setPadOnly(false)); }
        else { items.add("Modo \"só controle\" (para TVs LG e outras que não reconhecem)"); acts.add(() -> setPadOnly(true)); }
        items.add("O que aconteceu na conexão"); acts.add(this::showConnLog);
        items.add("Como conectar na TV"); acts.add(this::help);
        String title = host != null ? "Conectado a " + name(host)
                : error != null ? error : registered ? "Não conectado" : "Preparando o Bluetooth…";
        dialog().setTitle(title)
                .setItems(items.toArray(new String[0]), (d, i) -> acts.get(i).run())
                .setNegativeButton("Fechar", null)
                .show();
    }

    /** Opções (botão "Opções" do modo personalizar). */
    @Override
    public void onOptions() { OptionsDialog.show(this); }

    Cfg cfg() { return cfg; }

    @Override
    public void onGyroMenu() { GyroDialog.show(this); }

    @Override
    public void onPlayers() { PlayersDialog.show(this); }

    String hostName() { return host != null ? name(host) : null; }

    void disconnectNow() {
        if (host == null) { toast("Já está desconectado."); return; }
        disconnect();
        toast("Desconectado.");
    }

    /** Conecta de novo na última TV usada (para escolher a ordem dos jogadores). */
    void reconnectNow() {
        if (hid == null || !registered) { toast(error != null ? error : "O Bluetooth ainda está preparando, tente de novo."); return; }
        if (prefs.getString(P_LAST, null) == null) { pickDevice(); return; }
        toast("Conectando…");
        reconnect();
    }

    void openBtSettingsNow() { openBtSettings(); }

    Gyro gyro() { return gyro; }

    /** Salva as opções e aplica na hora. */
    void applyCfg() {
        cfg.save(prefs);
        gyro.update();
        pad.invalidate();
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert);
    }

    // ---------- botões: função, adicionar, excluir ----------

    @Override
    public void onFunction(PadView.El e) {
        if (e.kind == PadView.El.AREA) FuncDialog.area(this, e, () -> { onEditChanged(); pad.invalidate(); });
        else FuncDialog.show(this, e, () -> { onEditChanged(); pad.invalidate(); });
    }

    @Override
    public void onAdd(PadView.El selected) {
        boolean canCopy = selected != null && (selected.kind == PadView.El.ROUND || selected.kind == PadView.El.TRIG);
        List<String> items = new ArrayList<>();
        List<Runnable> acts = new ArrayList<>();
        items.add("Botão novo"); acts.add(() -> FuncDialog.pick(this, code -> {
            PadView.El e = pad.addButton(null);
            e.outs.clear();
            e.outs.add(new PadView.Out(code, 0, false));
            e.label = Outs.shortLabel(code);
            onEditChanged();
            pad.invalidate();
            toast("Botão adicionado. Arraste para o lugar; em Função dá para pôr mais teclas.");
        }));
        if (canCopy) { items.add("Copiar o botão escolhido"); acts.add(() -> pad.addButton(selected)); }
        items.add("Área de câmera (mouse)"); acts.add(() -> {
            pad.addArea();
            toast("Área adicionada. Arraste para mover e use a pinça para mudar o tamanho.");
        });
        dialog().setTitle("Adicionar")
                .setItems(items.toArray(new String[0]), (d, i) -> acts.get(i).run())
                .setNegativeButton("Cancelar", null).show();
    }

    @Override
    public void onDeleteAsk(PadView.El e) {
        dialog().setTitle(e.kind == PadView.El.AREA ? "Excluir esta área de câmera?" : "Excluir este botão?")
                .setPositiveButton("Excluir", (d, w) -> pad.remove(e))
                .setNegativeButton("Cancelar", null).show();
    }

    // ---------- teste automático (só usado pelo emulador do GitHub) ----------

    private boolean testLog;
    private String lastPadLog;
    private final long testT0 = System.currentTimeMillis();

    protected void testHooks(Intent it) {
        String c = it.getStringExtra("config");
        if (c != null) {
            try { importJson(new String(Base64.decode(c, Base64.URL_SAFE), StandardCharsets.UTF_8)); } catch (Exception ignored) { }
        }
        testLog = it.getBooleanExtra("log", false);
        String open = it.getStringExtra("abrir");
        if ("opcoes".equals(open)) pad.postDelayed(this::onOptions, 1200);
        if ("funcao".equals(open)) pad.postDelayed(() -> { pad.setMode(PadView.EDIT); PadView.El e = pad.el("a"); if (e != null) onFunction(e); }, 1200);
        if ("giroscopio".equals(open)) pad.postDelayed(this::onGyroMenu, 1200);
        if ("jogadores".equals(open)) pad.postDelayed(this::onPlayers, 1200);
        if ("editar".equals(open)) pad.postDelayed(() -> pad.setMode(PadView.EDIT), 1200);
    }

    private void tlog(String s) {
        if (testLog) Log.d("CtrlTeste", (System.currentTimeMillis() - testT0) + " " + s);
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x & 0xFF));
        return s.toString();
    }

    // ---------- importar / exportar ----------

    private String configJson() {
        try {
            JSONObject o = new JSONObject();
            o.put("app", "controle-bluetooth");
            o.put("v", 2);
            o.put("cfg", cfg.toJson());
            o.put("layout", pad.toJson());
            return o.toString(2);
        } catch (Exception e) { return "{}"; }
    }

    private void importJson(String text) {
        try {
            JSONObject o = new JSONObject(text.trim());
            if (!"controle-bluetooth".equals(o.optString("app"))) throw new Exception();
            cfg.fromJson(o.optJSONObject("cfg"));
            JSONArray l = o.optJSONArray("layout");
            if (l != null) pad.fromJson(l);
            onEditChanged();
            applyCfg();
            toast("Configuração importada.");
        } catch (Exception e) { toast("Esse texto/arquivo não é uma configuração deste app."); }
    }

    void exportFile() {
        try {
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("application/json");
            i.putExtra(Intent.EXTRA_TITLE, "controle-bluetooth.json");
            startActivityForResult(i, REQ_EXPORT);
        } catch (Exception e) { copyConfig(); }
    }

    void importFile() {
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            startActivityForResult(i, REQ_IMPORT);
        } catch (Exception e) { toast("Não deu para abrir os arquivos."); }
    }

    void copyConfig() {
        ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        if (cm == null) return;
        cm.setPrimaryClip(ClipData.newPlainText("Controle Bluetooth", configJson()));
        toast("Configuração copiada. Cole onde quiser guardar ou mandar.");
    }

    void pasteConfig() {
        ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        ClipData clip = cm == null ? null : cm.getPrimaryClip();
        if (clip == null || clip.getItemCount() == 0) { toast("Não tem nada copiado."); return; }
        CharSequence t = clip.getItemAt(0).coerceToText(this);
        importJson(t == null ? "" : t.toString());
    }

    @SuppressWarnings("MissingPermission")
    private void pickDevice() {
        if (hid == null || !registered) { toast(error != null ? error : "O Bluetooth ainda está preparando, tente de novo."); return; }
        Set<BluetoothDevice> set;
        try { set = adapter.getBondedDevices(); } catch (Exception e) { set = null; }
        if (set == null || set.isEmpty()) {
            dialog().setTitle("Nenhum aparelho pareado")
                    .setMessage("Primeiro pareie o celular com a TV. O jeito mais fácil: deixe a TV na tela de parear Bluetooth e toque em \"Procurar a TV\".")
                    .setPositiveButton("Procurar a TV", (d, w) -> findTv())
                    .setNeutralButton("Como conectar", (d, w) -> help())
                    .setNegativeButton("Fechar", null).show();
            return;
        }
        List<BluetoothDevice> list = new ArrayList<>(set);
        String[] names = new String[list.size()];
        String lastAddr = prefs.getString(P_LAST, "");
        for (int i = 0; i < names.length; i++)
            names[i] = name(list.get(i)) + (list.get(i).getAddress().equals(lastAddr) ? "  (último usado)" : "");
        dialog().setTitle("Conectar a…")
                .setItems(names, (d, i) -> {
                    BluetoothDevice dev = list.get(i);
                    if (host != null && !host.equals(dev)) hid.disconnect(host);
                    toast("Conectando a " + name(dev) + "…");
                    connectAsked = SystemClock.uptimeMillis();
                    boolean ok2 = hid.connect(dev);
                    clog("pedido para conectar como controle a " + name(dev) + (ok2 ? "" : " (o celular recusou o pedido)"));
                    if (!ok2) toast("Não deu para conectar. A TV está ligada e com o Bluetooth ativo?");
                })
                .setNeutralButton("Parear novo", (d, w) -> findTv())
                .setNegativeButton("Fechar", null).show();
    }

    @SuppressWarnings("MissingPermission")
    private void disconnect() {
        if (hid != null && host != null) hid.disconnect(host);
    }

    private void visible() {
        try {
            Intent i = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
            i.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 120);
            startActivityForResult(i, REQ_VISIBLE);
            toast("Agora procure dispositivos Bluetooth na TV e escolha este celular.");
        } catch (Exception e) { toast("Não deu para ficar visível."); }
    }

    // ---------- modo "só controle" ----------

    private static final String P_PADONLY = "soControle";
    private long kbmWarnAt;

    boolean padOnly() { return prefs != null && prefs.getBoolean(P_PADONLY, false); }

    private void kbmWarn() {
        long now = SystemClock.uptimeMillis();
        if (now - kbmWarnAt > 8000) { kbmWarnAt = now; toast("Teclado e mouse estão desligados no modo \"só controle\" (aba ⌃)."); }
    }

    @SuppressWarnings("MissingPermission")
    private void setPadOnly(boolean on) {
        prefs.edit().putBoolean(P_PADONLY, on).apply();
        clog("modo trocado para: " + (on ? "só controle" : "controle + teclado e mouse"));
        // prepara o controle de novo com a nova forma
        try { if (hid != null) { if (host != null) hid.disconnect(host); hid.unregisterApp(); } } catch (Exception ignored) { }
        registered = false; host = null; setStatus();
        ui.postDelayed(() -> { if (hid != null) register(); }, 1200);
        dialog().setTitle(on ? "Modo \"só controle\" ligado" : "Modo completo ligado")
                .setMessage((on ? "Agora o celular se apresenta como um controle de jogo comum, sem teclado e mouse juntos.\n\n"
                                : "Agora o celular volta a ser controle + teclado e mouse.\n\n")
                        + "A TV guarda a forma do controle quando pareia, então é preciso parear de novo:\n"
                        + "1. No celular: Configurações › Bluetooth › a TV › Esquecer (ou Desparear).\n"
                        + "2. Na TV: remova o celular da lista de aparelhos Bluetooth, se ele estiver lá.\n"
                        + "3. Aqui: aba ⌃ › \"Procurar a TV pelo celular e parear\" (ou pela tela de controles da TV).")
                .setPositiveButton("Abrir o Bluetooth do celular", (d, w) -> openBtSettings())
                .setNegativeButton("Depois", null).show();
    }

    // ---------- registro da conexão (para saber o que a TV fez) ----------

    private long connectAsked;
    private final java.util.ArrayDeque<String> connLog = new java.util.ArrayDeque<>();

    private void clog(String s) {
        String t = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date());
        synchronized (connLog) { connLog.addLast(t + "  " + s); while (connLog.size() > 25) connLog.removeFirst(); }
        Log.i("CtrlBluetooth", s);
    }

    @SuppressWarnings("MissingPermission")
    private void showConnLog() {
        StringBuilder sb = new StringBuilder();
        synchronized (connLog) { for (String l : connLog) sb.append(l).append('\n'); }
        if (sb.length() == 0) sb.append("Nada ainda. Tente conectar e volte aqui.\n");
        sb.append("\nControle registrado no Bluetooth do celular: ").append(registered ? "sim" : "não");
        sb.append("\nConectado como controle agora: ").append(host != null ? name(host) : "não");
        try {
            if (hid != null) for (BluetoothDevice d : hid.getConnectedDevices()) sb.append("\nO sistema vê como controle ligado a: ").append(name(d));
        } catch (Exception ignored) { }
        sb.append("\n\n\"Pareado\" não é o mesmo que \"conectado como controle\": a TV pode parear (até tocar o som do celular) e "
                + "mesmo assim recusar o controle. Se aparecer \"desconectado\" logo depois de \"conectando\", a TV recusou.");
        dialog().setTitle("O que aconteceu na conexão").setMessage(sb.toString())
                .setPositiveButton("Conectar de novo", (d, w) -> pickDevice())
                .setNegativeButton("Fechar", null).show();
    }

    // ---------- aparecer para a TV como controle (Shizuku) ----------

    private boolean visibleAfterRestart;

    private final android.content.BroadcastReceiver btState = new android.content.BroadcastReceiver() {
        @Override public void onReceive(android.content.Context c, Intent i) {
            int st = i.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR);
            if (st == BluetoothAdapter.STATE_OFF) { hid = null; host = null; registered = false; starting = false; setStatus(); }
            if (st == BluetoothAdapter.STATE_ON && hid == null && !starting && hasPerms()) {
                ui.postDelayed(() -> {
                    startBt();
                    if (visibleAfterRestart) { visibleAfterRestart = false; ui.postDelayed(MainActivity.this::visible, 2500); }
                }, 800);
            }
        }
    };

    private final rikka.shizuku.Shizuku.OnRequestPermissionResultListener shizukuPerm = (code, result) -> {
        if (code == 77 && result == PackageManager.PERMISSION_GRANTED) ui.post(() -> gamepadIdentity(true));
    };

    private void gamepadIdentity(boolean on) {
        if (!GamepadIdentity.running()) {
            dialog().setTitle("Precisa do Shizuku")
                    .setMessage("Para o celular aparecer para a TV como controle, o Shizuku precisa estar ligado "
                            + "(o mesmo usado no Controle Sobreposto). Abra o Shizuku, toque em Iniciar e volte aqui.")
                    .setPositiveButton("OK", null).show();
            return;
        }
        if (!GamepadIdentity.granted()) {
            try { rikka.shizuku.Shizuku.requestPermission(77); } catch (Throwable t) { toast("Não deu para pedir a permissão do Shizuku."); }
            return;
        }
        toast(on ? "Mudando o celular para aparecer como controle… o Bluetooth vai reiniciar." : "Voltando o Bluetooth ao normal… ele vai reiniciar.");
        visibleAfterRestart = false;
        new Thread(() -> {
            boolean ok = GamepadIdentity.set(prefs, on);
            try { Thread.sleep(6000); } catch (InterruptedException ignored) { }   // espera o Bluetooth religar
            String[] st = ok ? GamepadIdentity.status() : null;
            ui.post(() -> {
                if (!ok) { visibleAfterRestart = false; toast("Não deu para mudar (o Shizuku recusou o comando)."); return; }
                if (!on) { toast("Pronto: o Bluetooth do celular voltou ao normal."); return; }
                showIdentity(st, true);
            });
        }).start();
    }

    /** Mostra como o celular está se anunciando por Bluetooth (lido do sistema pelo Shizuku). */
    private void showIdentity(String[] st, boolean justChanged) {
        String cls = st == null ? null : st[0], mode = st == null ? null : st[1];
        boolean pad = GamepadIdentity.looksGamepad(cls);
        boolean vis = mode != null && mode.toUpperCase().contains("DISCOVERABLE") && !mode.toUpperCase().contains("NONE");
        String msg = "Tipo de aparelho agora: " + (cls == null ? "não deu para ler" : "0x" + cls.replace("0x", "")
                + (pad ? " (controle de jogo ✓)" : " (não é controle ✗)")) + "\n"
                + "Visível para a TV: " + (mode == null ? "não deu para ler" : (vis ? "sim ✓" : "não — toque em \"Ficar visível\"")) + "\n\n";
        if (cls != null && !pad) msg += "O Android deste celular não aceitou mudar o tipo de aparelho (alguns fabricantes bloqueiam). "
                + "Tente o outro caminho: aba ⌃ › \"Procurar a TV pelo celular e parear\".\n\n";
        else msg += "Na TV LG: Configurações › Todas as configurações › Geral › Dispositivos externos › Conectar controle Bluetooth › "
                + "Dispositivos conectáveis. O celular precisa estar visível enquanto a TV procura (toque em \"Ficar visível\" e aceite; "
                + "dura 2 minutos).\n\nSe com o tipo certo e visível a TV ainda não mostrar o celular, a LG está filtrando por outra coisa "
                + "(só aceita os controles da lista dela).\n\n";
        msg += "Enquanto isso estiver ligado, outros aparelhos (carro, fones) podem não reconhecer o celular como telefone. "
                + "Para desfazer: aba ⌃ › \"Voltar o Bluetooth do celular ao normal\".";
        dialog().setTitle(justChanged ? "Mudança feita" : "Como o celular aparece no Bluetooth")
                .setMessage(msg)
                .setPositiveButton("Ficar visível", (d2, w) -> visible())
                .setNeutralButton("Aplicar de novo", (d2, w) -> gamepadIdentity(true))
                .setNegativeButton("Fechar", null).show();
    }

    private void checkIdentity() {
        if (!GamepadIdentity.granted()) { gamepadIdentity(true); return; }
        new Thread(() -> { String[] st = GamepadIdentity.status(); ui.post(() -> showIdentity(st, false)); }).start();
    }

    // ---------- procurar a TV pelo celular ----------

    private String[] scanPermList() {
        return Build.VERSION.SDK_INT >= 31 ? new String[] { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT }
                : new String[] { Manifest.permission.ACCESS_FINE_LOCATION };
    }

    private boolean scanPerms() {
        for (String p : scanPermList()) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    /** O celular procura a TV, pareia e conecta como controle (para TVs que não acham o celular). */
    private void findTv() {
        if (hid == null || !registered || adapter == null) { toast(error != null ? error : "O Bluetooth ainda está preparando, tente de novo."); return; }
        if (!scanPerms()) { requestPermissions(scanPermList(), REQ_SCAN); return; }
        if (finder == null) finder = new TvFinder(this, new TvFinder.Host() {
            @Override public AlertDialog.Builder finderDialog() { return dialog(); }
            @Override public void toast(String s) { MainActivity.this.toast(s); }
            @Override public void connectTo(BluetoothDevice d) { MainActivity.this.connectTo(d); }
        }, adapter);
        finder.start();
    }

    @SuppressWarnings("MissingPermission")
    private void connectTo(BluetoothDevice dev) {
        if (hid == null) return;
        if (host != null && !host.equals(dev)) hid.disconnect(host);
        // logo depois de parear, a TV às vezes ainda não está pronta: tenta de novo se não conectar
        ui.postDelayed(() -> {
            if (hid == null) return;
            connectAsked = SystemClock.uptimeMillis();
            boolean ok = hid.connect(dev);
            clog("pedido para conectar como controle a " + name(dev) + (ok ? "" : " (o celular recusou o pedido)"));
            if (!ok) toast("Não deu para conectar. A TV está ligada e com o Bluetooth ativo?");
            ui.postDelayed(() -> { if (hid != null && (host == null || !host.equals(dev))) hid.connect(dev); }, 4000);
        }, 800);
    }

    private void openBtSettings() {
        try { startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (Exception ignored) { }
    }

    private void help() {
        dialog().setTitle("Como conectar na TV")
                .setMessage("Jeito 1 (pelo celular, o que mais funciona):\n"
                        + "1. Na TV: abra a tela de parear Bluetooth (Configurações › Bluetooth, Controles e acessórios ou Dispositivos externos › Adicionar/Parear).\n"
                        + "2. No celular: aba ⌃ embaixo › \"Procurar a TV pelo celular e parear\".\n"
                        + "3. Toque na TV na lista e confirme o código nos dois aparelhos. O app conecta como controle sozinho.\n\n"
                        + "Por que a TV às vezes não acha o celular: um celular se anuncia por Bluetooth como \"telefone\" "
                        + "(o Android não deixa nenhum app mudar isso), e muitas TVs, quando procuram controles, só mostram o que se "
                        + "anuncia como controle. Pareando pelo celular, a TV não precisa achá-lo.\n\n"
                        + "Jeito 2 (pela TV):\n"
                        + "1. No celular: aba ⌃ › \"Ficar visível para a TV encontrar\".\n"
                        + "2. Na TV, procure na lista GERAL de aparelhos Bluetooth (não na de controles) e escolha este celular.\n\n"
                        + "Depois da primeira vez, é só abrir este app: ele reconecta sozinho na última TV.\n\n"
                        + "Se você já tinha pareado uma versão antiga deste app, desfaça o pareamento na TV e pareie de novo "
                        + "(esta versão também tem teclado e mouse).\n\n"
                        + "Deixe este app aberto enquanto joga. Funciona em TVs e TV box com Android/Google TV, "
                        + "Fire TV e PCs; em algumas TVs de outras marcas pode não aparecer como controle.")
                .setPositiveButton("Entendi", null).show();
    }

    // ---------- edição ----------

    @Override
    public void onEditChanged() { prefs.edit().putString(P_LAYOUT, pad.toJson().toString()).apply(); }

    @Override
    public void onEditDone() { onEditChanged(); pad.invalidate(); }

    @Override
    public void onResetAsk() {
        dialog().setTitle("Voltar ao layout padrão?")
                .setPositiveButton("Restaurar", (d, w) -> pad.resetLayout())
                .setNegativeButton("Cancelar", null).show();
    }

    @Override
    public void buzz(int strength) {
        int ms = strength >= 2 ? cfg.vibMs : cfg.vibMs / 2;
        if (vib == null || ms <= 0) return;
        try { vib.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)); } catch (Exception ignored) { }
    }

    void toast(String s) { ui.post(() -> Toast.makeText(this, s, Toast.LENGTH_SHORT).show()); }
}
