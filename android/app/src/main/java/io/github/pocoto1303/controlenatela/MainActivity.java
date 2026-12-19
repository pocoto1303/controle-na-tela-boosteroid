package io.github.pocoto1303.controlenatela;

import android.app.Activity;
import android.content.Context;
import android.net.wifi.WifiManager;
import android.view.Display;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Abre o Boosteroid (cloud.boosteroid.com) em tela cheia e injeta o "controle na tela"
 * antes de a página carregar. O código do controle é atualizado sozinho pelo GitHub:
 * ao abrir, o app baixa a versão mais nova (se demorar, usa a última que tem guardada).
 */
public class MainActivity extends Activity {

    static final String HOME = "https://cloud.boosteroid.com/";
    static final String SCRIPT_URL =
            "https://raw.githubusercontent.com/pocoto1303/controle-na-tela-boosteroid/main/dist/boosteroid-controle.user.js";
    static final String ASSET = "boosteroid-controle.user.js";
    static final int FILE_REQ = 41;
    static final int WAIT_MS = 3000;

    FrameLayout root;
    WebView web;
    View customView;
    WebChromeClient.CustomViewCallback customCallback;
    ValueCallback<Uri[]> fileCallback;
    String script;
    boolean started = false;
    boolean injectedAtStart = false;
    final Handler ui = new Handler(Looper.getMainLooper());
    WifiManager.WifiLock wifiLock;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 28) {
            // desenha também na área da câmera frontal
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        matchRefresh(60);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        hideBars();
        setupWebView();

        if (state != null) {
            // volta de uma recriação: segue de onde estava
            script = bestScript(readFile(cacheFile()), readAsset());
            injectScript();
            started = true;
            web.restoreState(state);
            return;
        }

        final String local = bestScript(readFile(cacheFile()), readAsset());
        new Thread(() -> {
            String remote = download(SCRIPT_URL);
            if (valid(remote) && cmp(version(remote), version(local)) > 0) writeFile(cacheFile(), remote);
            final String use = bestScript(remote, local);
            ui.post(() -> start(use));
        }).start();
        ui.postDelayed(() -> start(local), WAIT_MS);   // sem internet ou GitHub lento: usa o que já tem
    }

    void setupWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setSupportMultipleWindows(false);
        // o site vê um Chrome comum de celular
        s.setUserAgentString(s.getUserAgentString().replace("; wv", "").replaceAll("Version/[\\d.]+ ", ""));

        // o controle avisa quando os botões estão na tela: só aí a tela fica ligada
        web.addJavascriptInterface(new Bridge(), "ControleApp");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        // o motor do navegador fica com prioridade alta mesmo com o app em primeiro plano o tempo todo
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                if (scheme.equals("http") || scheme.equals("https")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                // aparelhos com WebView antigo: injeta assim que a página começa
                if (!injectedAtStart && script != null && isBoosteroid(url)) view.evaluateJavascript(script, null);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!injectedAtStart && script != null && isBoosteroid(url)) {
                    view.evaluateJavascript("window.__bpad ? 1 : 0", r -> {
                        if (!"1".equals(r)) view.evaluateJavascript(script, null);
                    });
                }
                CookieManager.getInstance().flush();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) { callback.onCustomViewHidden(); return; }
                customView = view;
                customCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
                hideBars();
            }

            @Override
            public void onHideCustomView() { exitCustomView(); }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                // "Escolher imagem" dos botões
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.deny();   // o streaming não precisa de câmera nem microfone
            }
        });
    }

    /** chamado pelo controle (JavaScript) */
    class Bridge {
        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            ui.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public int appVersion() { return 4; }

        /** temperatura do celular para o HUD: 0 normal, 1 morno, 2 quente, 3+ muito quente; -1 sem informação */
        @JavascriptInterface
        public int thermal() {
            if (Build.VERSION.SDK_INT < 29) return -1;
            try {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                return pm != null ? pm.getCurrentThermalStatus() : -1;
            } catch (Exception e) { return -1; }
        }

        /** quadros por segundo do jogo (menu do Boosteroid): a tela acompanha */
        @JavascriptInterface
        public void setFps(int fps) { ui.post(() -> matchRefresh(fps >= 90 ? 120 : 60)); }

        /** botão de girar a tela (com os botões ocultos): em pé para digitar, deitado para jogar */
        @JavascriptInterface
        public void rotate(boolean portrait) {
            ui.post(() -> {
                setRequestedOrientation(portrait ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                        : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                hideBars();
            });
        }
    }

    void start(String use) {
        if (started) return;
        started = true;
        script = use;
        injectScript();
        web.loadUrl(HOME);
    }

    void injectScript() {
        if (script == null) return;
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            Set<String> origins = new HashSet<>();
            origins.add("https://cloud.boosteroid.com");
            origins.add("https://*.boosteroid.com");
            WebViewCompat.addDocumentStartJavaScript(web, script, origins);
            injectedAtStart = true;
        }
    }

    static boolean isBoosteroid(String url) {
        if (url == null) return false;
        String host = Uri.parse(url).getHost();
        return host != null && (host.equals("boosteroid.com") || host.endsWith(".boosteroid.com"));
    }

    void exitCustomView() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        web.setVisibility(View.VISIBLE);
        if (customCallback != null) customCallback.onCustomViewHidden();
        customCallback = null;
        hideBars();
    }

    void hideBars() {
        View d = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = d.getWindowInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQ && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileCallback = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (customView != null) { exitCustomView(); return; }
        if (web.canGoBack()) { web.goBack(); return; }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        lowLatencyWifi(true);
        sustained(true);
    }

    @Override
    protected void onPause() {
        super.onPause();
        lowLatencyWifi(false);
        sustained(false);
        CookieManager.getInstance().flush();
    }

    // ---------- desempenho: o mesmo que os apps nativos de jogo pedem ao Android ----------

    /**
     * Wi-Fi de baixa latência: desliga a economia de energia do Wi-Fi e as buscas de rede em segundo
     * plano enquanto o app está na tela. Essas buscas são o que causa os picos de ms que se repetem
     * de tempos em tempos no navegador (um navegador não pode pedir isso; um app pode).
     */
    @SuppressWarnings("deprecation")
    void lowLatencyWifi(boolean on) {
        try {
            if (on) {
                if (wifiLock == null) {
                    WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                    int mode = Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(mode, "controle:jogo");
                    wifiLock.setReferenceCounted(false);
                }
                if (!wifiLock.isHeld()) wifiLock.acquire();
            } else if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) { }
    }

    /**
     * Taxa de atualização da tela igual aos quadros do jogo (60 Hz para 60 FPS, 120 Hz para 120 FPS):
     * mais Hz que o jogo não deixa nada mais rápido e só esquenta o celular, e celular quente atrasa tudo.
     */
    @SuppressWarnings("deprecation")
    void matchRefresh(int fps) {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            Display d = getWindowManager().getDefaultDisplay();
            Display.Mode cur = d.getMode(), best = null, top = cur;
            for (Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() != cur.getPhysicalWidth() || m.getPhysicalHeight() != cur.getPhysicalHeight()) continue;
                if (m.getRefreshRate() > top.getRefreshRate()) top = m;
                if (m.getRefreshRate() >= fps - 1 && (best == null || m.getRefreshRate() < best.getRefreshRate())) best = m;
            }
            if (best == null) best = top;
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            if (lp.preferredDisplayModeId != best.getModeId()) {
                lp.preferredDisplayModeId = best.getModeId();
                getWindow().setAttributes(lp);
            }
        } catch (Exception ignored) { }
    }

    /** Desempenho constante: nos celulares que têm esse modo, ele evita a queda forte quando esquenta. */
    void sustained(boolean on) {
        if (Build.VERSION.SDK_INT < 24) return;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && pm.isSustainedPerformanceModeSupported()) getWindow().setSustainedPerformanceMode(on);
        } catch (Exception ignored) { }
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    // ---------- código do controle: guardado, embutido e baixado ----------

    File cacheFile() { return new File(getFilesDir(), "controle.js"); }

    String readAsset() {
        try (InputStream in = getAssets().open(ASSET)) { return readAll(in); } catch (Exception e) { return null; }
    }

    static String readFile(File f) {
        if (!f.exists()) return null;
        try (InputStream in = new java.io.FileInputStream(f)) { return readAll(in); } catch (Exception e) { return null; }
    }

    static void writeFile(File f, String text) {
        try {
            File tmp = new File(f.getPath() + ".tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(text.getBytes(StandardCharsets.UTF_8)); }
            if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f); }
        } catch (Exception ignored) { }
    }

    static String readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) buf.write(b, 0, n);
        return buf.toString("UTF-8");
    }

    static String download(String address) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(address).openConnection();
            c.setConnectTimeout(WAIT_MS - 500);
            c.setReadTimeout(WAIT_MS - 500);
            c.setUseCaches(false);
            c.setRequestProperty("Cache-Control", "no-cache");
            if (c.getResponseCode() != 200) return null;
            try (InputStream in = c.getInputStream()) { return readAll(in); }
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    static boolean valid(String t) { return t != null && t.contains("__bpad") && t.contains("bpad.v1"); }

    static String version(String t) {
        if (t == null) return "0";
        Matcher m = Pattern.compile("@version\\s+([\\d.]+)").matcher(t);
        return m.find() ? m.group(1) : "0";
    }

    static int cmp(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < 3; i++) {
            int p = i < x.length ? parseInt(x[i]) : 0, q = i < y.length ? parseInt(y[i]) : 0;
            if (p != q) return p - q;
        }
        return 0;
    }

    static int parseInt(String s) { try { return Integer.parseInt(s); } catch (Exception e) { return 0; } }

    /** a versão mais nova entre as válidas */
    static String bestScript(String... candidates) {
        String best = null;
        for (String c : candidates) if (valid(c) && (best == null || cmp(version(c), version(best)) > 0)) best = c;
        return best;
    }
}
