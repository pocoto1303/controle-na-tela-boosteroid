package io.github.pocoto1303.controlebt;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * O controle do primeiro projeto (o script da extensão "Controle na Tela"), rodando numa página
 * invisível. O script continua igualzinho: só que, em vez de mandar os comandos para o site do
 * Boosteroid, eles vêm para cá e saem pelo controle virtual (controle, teclado e mouse).
 */
final class WebPad {
    /** Para onde vão os comandos. */
    interface Out {
        void pad(byte[] report);
        void keyboard(byte[] report);
        void mouse(byte[] report);
        void vibrate(int ms);
        default void keyboardUi() { }
        default void mouseUi() { }
        default void minimize() { }
        default void ui(boolean open) { }
        default void extra(int i) { }
        /** O script mexeu o mouse (câmera em modo Mouse). */
        default void mouseMoved() { }
        /** câmera pelo mouse sem setinha (trackball); false = não deu, usa o mouse comum */
        default boolean trackball(int dx, int dy) { return false; }
        /** giroscópio lido pelo próprio app (JSON com as configurações do script) */
        default void gyroCfg(String json) { }
        /** calibração do giroscópio pelo sensor do app */
        default boolean gyroCalib(boolean on) { return false; }
        default void gyroCalibReset() { }
        default String gyroCalibRead() { return null; }
    }

    static final String ASSET = "boosteroid-controle.user.js";
    static final String REMOTE =
            "https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js";
    private static final String BASE = "https://controle-na-tela.app/";
    private static final String PAGE = "<!doctype html><html><head><meta charset=utf-8>"
            + "<meta name=viewport content='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no'>"
            + "<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}</style></head><body></body></html>";

    final WebView view;
    private final Context ctx;
    private final Out out;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final boolean overlay;
    private final String[] extras;

    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    WebPad(Context c, Out out, boolean overlay, String... extras) {
        this.ctx = c; this.out = out; this.overlay = overlay; this.extras = extras;
        view = new WebView(c);
        view.setBackgroundColor(Color.TRANSPARENT);
        view.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        view.addJavascriptInterface(new Bridge(), "ControleApp");
        view.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript(shim() + "\n" + script(ctx), null);
            }
        });
        load();
    }

    void load() { view.loadDataWithBaseURL(BASE, PAGE, "text/html", "utf-8", null); }

    /** Lê de novo o layout e as opções (depois de personalizar em outra tela). */
    void reload() { load(); }

    void destroy() {
        try { view.destroy(); } catch (Exception ignored) { }
    }

    /** As peças que o script procura no site do Boosteroid, feitas aqui para mandar tudo ao app. */
    private String shim() {
        StringBuilder ex = new StringBuilder("[");
        for (int i = 0; i < extras.length; i++)
            ex.append(i > 0 ? "," : "").append("[").append(JSONObject.quote(extras[i])).append(",function(){A.extra(").append(i).append(")}]");
        ex.append("]");
        return "(function(){if(window.__bpadShim)return;window.__bpadShim=1;var A=window.ControleApp;"
                + "window.__BPAD_HOST={ui:function(o){A.ui(!!o)},extra:" + ex
                + (overlay ? ",keyboard:function(){A.keyboard()},mouse:function(){A.mouse()},minimize:function(){A.minimize()}" : "") + "};"
                + "window.EventHandler={isKeyboardAndMouseInitialized:true,initKeyboardAndMouse:function(){},flushPendingMouseMoveImmediately:function(){},"
                + "sendRttEvent:function(d){try{A.rtt(JSON.stringify(d))}catch(e){}}};"
                + "window.CursorHandler={buildMouseMoveData:function(p){return{type:'mouse',action:'move',offsetX:p.movementX||0,offsetY:p.movementY||0}}};"
                // câmera no automático = analógico (o mouse faria o Android mostrar a setinha)
                + "window.CursorModeManager={transportMode:'absolute'};"
                + "try{Object.defineProperty(navigator,'vibrate',{configurable:true,value:function(p){A.vibrate(Array.isArray(p)?(+p[0]||0):(+p||0));return true}})}catch(e){}"
                + "var last='';function loop(){try{var s=window.__bpad&&window.__bpad.state&&window.__bpad.state();"
                + "var g=s&&s.connected?s.gamepad:null,m=0,a=[0,0,0,0];"
                + "if(g){for(var i=0;i<g.buttons.length;i++)if(g.buttons[i].pressed)m|=(1<<i);a=g.axes}"
                + "var k=m+','+a[0].toFixed(3)+','+a[1].toFixed(3)+','+a[2].toFixed(3)+','+a[3].toFixed(3);"
                + "if(k!==last){last=k;A.pad(m,a[0],a[1],a[2],a[3])}}catch(e){}requestAnimationFrame(loop)}requestAnimationFrame(loop);})();";
    }

    // ---------- ponte: chamada pelo script ----------

    private final Set<Integer> keys = new LinkedHashSet<>();
    private int mods, mouseBits;

    private final class Bridge {
        @JavascriptInterface
        public void pad(int m, double lx, double ly, double rx, double ry) {
            int[] map = { Hid.A, Hid.B, Hid.X, Hid.Y, Hid.LB, Hid.RB, Hid.LT, Hid.RT, Hid.VIEW, Hid.MENU, Hid.L3, Hid.R3 };
            Hid h = new Hid();
            for (int i = 0; i < map.length; i++) if ((m >> i & 1) != 0) h.buttons |= 1 << map[i];
            if ((m >> 16 & 1) != 0) h.buttons |= 1 << Hid.HOME;
            if ((m >> 12 & 1) != 0) h.dpad |= Hid.UP;
            if ((m >> 13 & 1) != 0) h.dpad |= Hid.DOWN;
            if ((m >> 14 & 1) != 0) h.dpad |= Hid.LEFT;
            if ((m >> 15 & 1) != 0) h.dpad |= Hid.RIGHT;
            h.lx = (float) lx; h.ly = (float) ly; h.rx = (float) rx; h.ry = (float) ry;
            out.pad(h.report());
        }

        /** Mensagens de teclado e mouse no formato do Boosteroid (tecla = código do Windows). */
        @JavascriptInterface
        public void rtt(String json) {
            try {
                JSONObject d = new JSONObject(json);
                if ("keyboard".equals(d.optString("type"))) {
                    int vk = d.optInt("code"), mod = vkMod(vk);
                    boolean on = d.optBoolean("isPressed");
                    synchronized (keys) {
                        if (mod != 0) { if (on) mods |= mod; else mods &= ~mod; }
                        else {
                            int u = vkHid(vk);
                            if (u == 0) return;
                            if (on) keys.add(u); else keys.remove(u);
                        }
                        int[] a = new int[Math.min(6, keys.size())];
                        int i = 0;
                        for (int k : keys) { if (i >= a.length) break; a[i++] = k; }
                        out.keyboard(Hid.keyboard(mods, a));
                    }
                    return;
                }
                String action = d.optString("action");
                if ("button".equals(action)) {
                    int b = d.optInt("btn"), bit = b == 0 ? 1 : b == 1 ? 4 : 2;
                    if (d.optBoolean("isPressed")) mouseBits |= bit; else mouseBits &= ~bit;
                    out.mouse(Hid.mouse(mouseBits, 0, 0, 0));
                } else if ("wheel".equals(action)) {
                    out.mouse(Hid.mouse(mouseBits, 0, 0, d.optInt("deltaY") < 0 ? 1 : -1));
                } else {
                    int dx = (int) Math.round(d.optDouble("offsetX", 0)), dy = (int) Math.round(d.optDouble("offsetY", 0));
                    if (out.trackball(dx, dy)) return;
                    out.mouseMoved();
                    while (dx != 0 || dy != 0) {
                        int sx = Math.max(-127, Math.min(127, dx)), sy = Math.max(-127, Math.min(127, dy));
                        out.mouse(Hid.mouse(mouseBits, sx, sy, 0));
                        dx -= sx; dy -= sy;
                    }
                }
            } catch (Exception ignored) { }
        }

        @JavascriptInterface public void vibrate(int ms) { out.vibrate(ms); }
        @JavascriptInterface public void gyroCfg(String json) { out.gyroCfg(json); }
        @JavascriptInterface public boolean gyroCalib(boolean on) { return out.gyroCalib(on); }
        @JavascriptInterface public void gyroCalibReset() { out.gyroCalibReset(); }
        @JavascriptInterface public String gyroCalibRead() { return out.gyroCalibRead(); }
        @JavascriptInterface public void keyboard() { ui.post(out::keyboardUi); }
        @JavascriptInterface public void mouse() { ui.post(out::mouseUi); }
        @JavascriptInterface public void minimize() { ui.post(out::minimize); }
        @JavascriptInterface public void ui(boolean open) { ui.post(() -> out.ui(open)); }
        @JavascriptInterface public void extra(int i) { ui.post(() -> out.extra(i)); }
    }

    // ---------- teclas do Windows (como o Boosteroid manda) para teclas HID ----------

    private static int vkMod(int vk) {
        switch (vk) {
            case 0x10: case 0xA0: case 0xA1: return Hid.M_SHIFT;
            case 0x11: case 0xA2: case 0xA3: return Hid.M_CTRL;
            case 0x12: case 0xA4: case 0xA5: return Hid.M_ALT;
            default: return 0;
        }
    }

    static int vkHid(int vk) {
        if (vk >= 0x41 && vk <= 0x5A) return 0x04 + (vk - 0x41);          // A-Z
        if (vk >= 0x31 && vk <= 0x39) return 0x1E + (vk - 0x31);          // 1-9
        if (vk == 0x30) return 0x27;                                       // 0
        if (vk >= 0x70 && vk <= 0x7B) return 0x3A + (vk - 0x70);          // F1-F12
        switch (vk) {
            case 13: return 0x28; case 27: return 0x29; case 8: return 0x2A; case 9: return 0x2B; case 32: return 0x2C;
            case 20: return 0x39; case 45: return 0x49; case 36: return 0x4A; case 33: return 0x4B; case 46: return 0x4C;
            case 35: return 0x4D; case 34: return 0x4E; case 39: return 0x4F; case 37: return 0x50; case 40: return 0x51;
            case 38: return 0x52; case 189: return 0x2D; case 187: return 0x2E; case 219: return 0x2F; case 221: return 0x30;
            case 220: return 0x31; case 186: return 0x33; case 222: return 0x34; case 192: return 0x35; case 188: return 0x36;
            case 190: return 0x37; case 191: return 0x38;
            default: return 0;
        }
    }

    // ---------- o código do controle: embutido no app ou mais novo, baixado do GitHub ----------

    /** A versão mais nova que o app tem agora (lida de novo a cada vez que o controle carrega). */
    static synchronized String script(Context c) {
        String asset = null, file = readFile(cacheFile(c));
        try (InputStream in = c.getAssets().open(ASSET)) { asset = readAll(in); } catch (Exception ignored) { }
        String b = best(file, asset);
        return b == null ? "" : b;
    }

    /** Confere no GitHub se saiu versão nova do controle; se saiu, guarda e chama onNewer (na tela principal). */
    static void checkUpdate(Context c, Runnable onNewer) {
        Context app = c.getApplicationContext();
        new Thread(() -> {
            String local = script(app), remote = download();
            if (valid(remote) && cmp(version(remote), version(local)) > 0) {
                synchronized (WebPad.class) { writeFile(cacheFile(app), remote); }
                if (onNewer != null) new Handler(Looper.getMainLooper()).post(onNewer);
            }
        }).start();
    }

    static String versionOf(Context c) { return version(script(c)); }

    private static File cacheFile(Context c) { return new File(c.getFilesDir(), "controle.js"); }

    private static String readFile(File f) {
        if (!f.exists()) return null;
        try (InputStream in = new java.io.FileInputStream(f)) { return readAll(in); } catch (Exception e) { return null; }
    }

    private static void writeFile(File f, String text) {
        try {
            File tmp = new File(f.getPath() + ".tmp");
            try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
            if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f); }
        } catch (Exception ignored) { }
    }

    private static String readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) buf.write(b, 0, n);
        return buf.toString("UTF-8");
    }

    private static String download() {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(REMOTE).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return null;
            try (InputStream in = c.getInputStream()) { return readAll(in); }
        } catch (Exception e) { return null; } finally { if (c != null) c.disconnect(); }
    }

    private static boolean valid(String t) { return t != null && t.contains("__bpad") && t.contains("bpad.v1"); }

    private static String version(String t) {
        if (t == null) return "0";
        Matcher m = Pattern.compile("@version\\s+([\\d.]+)").matcher(t);
        return m.find() ? m.group(1) : "0";
    }

    private static int cmp(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < 3; i++) {
            int p = i < x.length ? num(x[i]) : 0, q = i < y.length ? num(y[i]) : 0;
            if (p != q) return p - q;
        }
        return 0;
    }

    private static int num(String s) { try { return Integer.parseInt(s); } catch (Exception e) { return 0; } }

    private static String best(String... cands) {
        String b = null;
        for (String c : cands) if (valid(c) && (b == null || cmp(version(c), version(b)) > 0)) b = c;
        return b;
    }
}
