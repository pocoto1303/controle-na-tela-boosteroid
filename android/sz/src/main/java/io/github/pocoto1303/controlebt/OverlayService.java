package io.github.pocoto1303.controlebt;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.AppOpsManager;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.MotionEvent;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.widget.Toast;


/**
 * Controle sobreposto: o controle do primeiro projeto (o script da extensão) desenhado por cima de
 * qualquer app (o app oficial do Boosteroid), mandando tudo para o controle virtual. A janela não pega
 * o "foco", então o jogo continua recebendo os botões do controle normalmente (só pega enquanto um
 * painel de ajustes está aberto, para dar para digitar).
 */
public class OverlayService extends Service implements PadView.Host {
    static final String ACTION_STOP = "parar", ACTION_PAUSE = "pausar", ACTION_RESUME = "continuar";
    static volatile boolean running;
    private static final String CHANNEL = "sobreposto";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private SharedPreferences prefs;
    private WebPad web;
    private View padView, bubble;
    private PadView kb;                     // teclado e mouse na tela (abertos pela roda)
    private WindowManager.LayoutParams padLp, bubbleLp, kbLp;
    private boolean kbShown;
    private final VirtualPad vp = new VirtualPad();
    private Vibrator vib;
    // começa minimizado (só a bolinha)
    private boolean hidden = true, paused, padShown, bubbleShown;
    // mostrar sozinho: o app onde o controle foi aberto da última vez (o Boosteroid) e se pode reaparecer
    private String gameApp, fgApp, lastFg;
    private boolean armed, landscape;
    private UsageStatsManager usm;
    private long lastQuery;

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        startForegroundNotice();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        vib = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        prefs = getSharedPreferences("controle", MODE_PRIVATE);
        web = new WebPad(this, new WebPad.Out() {
            @Override public void pad(byte[] r) { vp.pad(r); }
            @Override public void keyboard(byte[] r) { vp.keyboard(r); }
            @Override public void mouse(byte[] r) { vp.mouse(r); }
            @Override public void vibrate(int ms) { vibrateMs(ms); }
            @Override public void keyboardUi() { openKb(PadView.KEYS); }
            @Override public void mouseUi() { openKb(PadView.MOUSE); }
            @Override public void minimize() { armed = false; OverlayService.this.minimize("roda: Minimizar"); }
            @Override public void ui(boolean open) { setFocusable(open); }
            @Override public void mouseMoved() { checkMouseCapture(); }
            @Override public void extra(int i) { if (i == 0) trackballTest(); }
        }, true, "Testar trackball");
        padView = web.view;
        kb = new PadView(this, this);
        kb.overlay = true;

        padLp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT);
        padLp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        padLp.setTitle("Controle Sobreposto");
        padLp.flags |= WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        kbLp = new WindowManager.LayoutParams();
        kbLp.copyFrom(padLp);

        bubble = new Bubble(this);
        int sz = Math.round(52 * getResources().getDisplayMetrics().density);
        bubbleLp = new WindowManager.LayoutParams(sz, sz,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        bubbleLp.gravity = Gravity.TOP | Gravity.START;
        bubbleLp.x = prefs.getInt("bolinhaX", sz / 4); bubbleLp.y = prefs.getInt("bolinhaY", sz * 2);
        gameApp = prefs.getString("appDoJogo", null);
        landscape = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;

        String err = vp.start();
        if (err != null) {
            toast(err);
            stopSelf();
            return;
        }
        showViews();
        startWatching();
        updates.run();
        toast("Controle sobreposto ligado (minimizado). Abra o Boosteroid e toque na bolinha.");
    }

    @SuppressWarnings("deprecation")
    private int rotation() { return wm.getDefaultDisplay().getRotation(); }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (ACTION_STOP.equals(a)) stopSelf();
        else if (ACTION_PAUSE.equals(a)) { paused = true; showViews(); }
        else if (ACTION_RESUME.equals(a)) { paused = false; web.reload(); showViews(); }   // relê o que foi personalizado
        return START_NOT_STICKY;
    }

    // ---------- minimizar sozinho / mostrar sozinho ----------

    /** Botão Início ou Recentes (quando o Android avisa). */
    private final BroadcastReceiver systemKeys = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            String r = i.getStringExtra("reason");
            if ("homekey".equals(r) || "recentapps".equals(r) || "assist".equals(r)) minimize("botão " + r);
        }
    };

    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            checkForeground();
            ui.postDelayed(this, 350);
        }
    };

    private void startWatching() {
        usm = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
        // acesso ao uso dos apps (para saber qual app está na tela): o próprio app se dá pelo Shizuku
        if (!usageAllowed()) new Thread(() -> {
            boolean ok = VirtualPad.shell("appops", "set", getPackageName(), "GET_USAGE_STATS", "allow");
            Log.i("CtrlSobreposto", "acesso ao uso dos apps: " + ok);
        }).start();
        try {
            IntentFilter f = new IntentFilter(Intent.ACTION_CLOSE_SYSTEM_DIALOGS);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(systemKeys, f, Context.RECEIVER_EXPORTED);
            else registerReceiver(systemKeys, f);
        } catch (Exception ignored) { }
        ui.postDelayed(watch, 500);
    }

    @SuppressWarnings("deprecation")
    private boolean usageAllowed() {
        AppOpsManager ao = (AppOpsManager) getSystemService(APP_OPS_SERVICE);
        return ao.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName()) == AppOpsManager.MODE_ALLOWED;
    }

    /** Qual app está na frente agora (pelo último "app abriu" registrado pelo Android). */
    private String foreground() {
        if (usm == null) return fgApp;
        long now = System.currentTimeMillis();
        long from = lastQuery == 0 ? now - 60000 : lastQuery - 2000;
        lastQuery = now;
        try {
            UsageEvents ev = usm.queryEvents(from, now);
            UsageEvents.Event e = new UsageEvents.Event();
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e);
                if (e.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) fgApp = e.getPackageName();
            }
        } catch (Exception ignored) { }
        return fgApp;
    }

    private void checkForeground() {
        if (paused) return;
        String fg = foreground();
        if (fg == null) return;
        if (!fg.equals(lastFg)) {
            Log.i("CtrlSobreposto", "app na tela: " + fg);
            lastFg = fg;
            if (fg.equals(gameApp)) armed = true;     // voltou para o jogo: pode reaparecer
        }
        if (!hidden && gameApp != null && !fg.equals(gameApp)) minimize("saiu do jogo (" + fg + ")");
        else if (hidden && armed && landscape && fg.equals(gameApp) && prefs.getBoolean("autoMostrar", true)) {
            armed = false;
            expand("voltou para o jogo");
        }
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        boolean l = c.orientation == Configuration.ORIENTATION_LANDSCAPE;
        if (l == landscape) return;
        landscape = l;
        if (!l) minimize("celular em pé");
        else armed = true;                              // deitou (o jogo abriu): pode reaparecer
    }

    private void minimize(String why) {
        if (hidden) return;
        Log.i("CtrlSobreposto", "minimizado: " + why);
        hidden = true;
        showViews();
    }

    private void expand(String why) {
        Log.i("CtrlSobreposto", "mostrado: " + why);
        hidden = false;
        showViews();
    }

    @Override
    public void onDestroy() {
        running = false;
        ui.removeCallbacks(watch);
        ui.removeCallbacks(updates);
        try { unregisterReceiver(systemKeys); } catch (Exception ignored) { }
        paused = true;
        closeKb();
        showViews();
        if (web != null) web.destroy();
        vp.stop();
        super.onDestroy();
    }

    /** Mostra o controle, ou a bolinha (controle escondido), ou nada (pausado: o app de personalizar está aberto). */
    private void showViews() {
        boolean wantPad = !paused && !hidden, wantBubble = !paused && hidden;
        if (padShown != wantPad) {
            try {
                if (wantPad) { if (pendingReload) { pendingReload = false; web.reload(); } wm.addView(padView, padLp); }
                else { wm.removeView(padView); vp.pad(new Hid().report()); }   // nada fica apertado
                padShown = wantPad;
            } catch (Exception ignored) { }
        }
        if (!wantPad) closeKb();
        if (bubbleShown != wantBubble) {
            try { if (wantBubble) wm.addView(bubble, bubbleLp); else wm.removeView(bubble); bubbleShown = wantBubble; }
            catch (Exception ignored) { }
        }
    }

    /** Enquanto um painel de ajustes está aberto, a janela pega o foco (para dar para digitar). */
    // ---------- versão nova do controle: entra sozinha ----------

    private boolean pendingReload;

    /** Confere agora e a cada 20 minutos. Com o controle escondido, troca na hora; aberto, na próxima vez que abrir. */
    private final Runnable updates = new Runnable() {
        @Override
        public void run() {
            WebPad.checkUpdate(OverlayService.this, () -> {
                Log.i("CtrlSobreposto", "versão nova do controle: " + WebPad.versionOf(OverlayService.this));
                if (padShown) pendingReload = true; else web.reload();
            });
            ui.postDelayed(this, 20 * 60 * 1000);
        }
    };

    private void setFocusable(boolean on) {
        if (on) padLp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        else padLp.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        if (padShown) try { wm.updateViewLayout(padView, padLp); } catch (Exception ignored) { }
    }

    /** Teclado ou mouse na tela (mesmos do Controle Bluetooth), por cima do controle. */
    private void openKb(int mode) {
        if (!padShown) return;
        closeKb();
        kb.setMode(mode);
        try { wm.addView(kb, kbLp); kbShown = true; } catch (Exception ignored) { }
    }

    private void closeKb() {
        if (!kbShown) return;
        kbShown = false;
        try { wm.removeView(kb); } catch (Exception ignored) { }
        kb.setMode(PadView.PLAY);
    }

    // ---------- teste: o app do Boosteroid aceita movimento de trackball? ----------
    // O app do Boosteroid não prende o mouse, então o mouse vira uma setinha e não gira a câmera. O trackball
    // é outro tipo de dispositivo do Android: manda só "quanto andou", sem setinha, para o app que está na
    // frente. Se o app do Boosteroid tratar isso como mouse, a câmera gira e dá para usar no deslize e no
    // giroscópio. Este teste manda alguns movimentos de trackball (pelo Shizuku) e você olha se a câmera virou.

    private volatile boolean tbRunning;

    private void trackballTest() {
        if (tbRunning) return;
        if (!VirtualPad.shizukuRunning() || !VirtualPad.shizukuGranted()) { toast("O teste precisa do Shizuku ligado."); return; }
        tbRunning = true;
        toast("Teste do trackball: solte a tela. A câmera deve virar para a DIREITA e depois para a ESQUERDA.");
        // espera a roda fechar e o app do Boosteroid voltar a ser a janela da frente
        ui.postDelayed(() -> new Thread(() -> {
            String focus = focusedWindow();
            Log.i("CtrlSobreposto", "trackball: janela da frente = " + focus);
            StringBuilder sh = new StringBuilder();
            for (int i = 0; i < 12; i++) sh.append("input trackball roll 8 0;");
            sh.append("sleep 0.6;");
            for (int i = 0; i < 12; i++) sh.append("input trackball roll -8 0;");
            boolean ok = VirtualPad.shell("sh", "-c", sh.toString());
            ui.post(() -> {
                tbRunning = false;
                toast(!ok ? "Não deu para mandar o trackball (o comando falhou)."
                        : "Teste terminado. Se a câmera virou para a direita e voltou, o trackball funciona no Boosteroid. Janela que recebeu: " + focus);
            });
        }).start(), 1500);
    }

    /** O app (janela) que está na frente e recebe o trackball. */
    private static String focusedWindow() {
        return windowName(VirtualPad.shellOut("dumpsys", "window"));
    }

    static String windowName(String dumpsys) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("mCurrentFocus=Window\\{\\S+ u\\d+ ([^}\\s]+)").matcher(dumpsys);
        if (m.find()) return m.group(1);
        m = java.util.regex.Pattern.compile("mFocusedApp=.*? (\\S+/\\S+)").matcher(dumpsys);
        return m.find() ? m.group(1) : "?";
    }

    // ---------- câmera pelo mouse: o Boosteroid prendeu o mouse? ----------

    private volatile long lastCheck;
    private Boolean lastCaptured;

    /** Ao usar a câmera pelo mouse, confere (pelo Shizuku) se o app na frente prendeu o mouse e avisa. */
    private void checkMouseCapture() {
        long now = SystemClock.uptimeMillis();
        if (now - lastCheck < 6000) return;
        lastCheck = now;
        new Thread(() -> {
            String out = VirtualPad.shellOut("dumpsys", "input");
            boolean cap = VirtualPad.pointerCaptured(out);
            for (String l : out.split("\n")) if (l.toLowerCase().contains("pointer capture") || l.toLowerCase().contains("pointercapture")) Log.i("CtrlSobreposto", "captura: " + l.trim());
            ui.post(() -> {
                if (lastCaptured == null || cap != lastCaptured)
                    toast(cap ? "O Boosteroid prendeu o mouse: a câmera pelo mouse deve funcionar."
                            : "O Boosteroid não prendeu o mouse (aparece a setinha). Dentro do jogo, abra a roda › Mouse e toque uma vez em \"Clique esquerdo\".");
                lastCaptured = cap;
            });
        }).start();
    }

    private void vibrateMs(int ms) {
        if (vib == null || ms <= 0) return;
        try { vib.vibrate(VibrationEffect.createOneShot(Math.min(ms, 1500), VibrationEffect.DEFAULT_AMPLITUDE)); } catch (Exception ignored) { }
    }

    private void startForegroundNotice() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Controle sobreposto", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, OverlayService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open = PendingIntent.getActivity(this, 2, new Intent(this, SzActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("Controle sobreposto ligado")
                .setContentText("O controle aparece por cima dos outros apps.")
                .setContentIntent(open)
                .addAction(new Notification.Action.Builder(null, "Desligar", stop).build())
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(7, n);
    }

    private void openApp(String what) {
        Intent i = new Intent(this, SzActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (what != null) i.putExtra("abrir", what);
        startActivity(i);
    }

    private void toast(String s) { ui.post(() -> Toast.makeText(this, s, Toast.LENGTH_LONG).show()); }

    // ---------- PadView.Host (só o teclado e o mouse na tela) ----------

    @Override public void onPad(Hid state) { }   // o controle vem do script, não daqui

    @Override public void onKeyboard(int mods, int[] keys) { vp.keyboard(Hid.keyboard(mods, keys)); }

    @Override
    public void onMouse(int buttons, int dx, int dy, int wheel) {
        do {
            int sx = Math.max(-127, Math.min(127, dx)), sy = Math.max(-127, Math.min(127, dy));
            vp.mouse(Hid.mouse(buttons, sx, sy, wheel));
            dx -= sx; dy -= sy; wheel = 0;
        } while (dx != 0 || dy != 0);
    }

    /** O teclado/mouse na tela foi fechado (botão X). */
    @Override public void onModeChanged(int mode) { if (mode == PadView.PLAY && kbShown) ui.post(this::closeKb); }

    @Override public void onConnect() { }
    @Override public void onOptions() { openApp("opcoes"); }
    @Override public void onFunction(PadView.El e) { openApp("editar"); }
    @Override public void onGyroMenu() { openApp("giroscopio"); }
    @Override public void onPlayers() { openApp("sobreposto"); }
    @Override public void onAdd(PadView.El selected) { openApp("editar"); }
    @Override public void onDeleteAsk(PadView.El e) { openApp("editar"); }
    @Override public void onEditChanged() { }
    @Override public void onEditDone() { }
    @Override public void onResetAsk() { openApp("editar"); }

    @Override
    public void buzz(int strength) {
        vibrateMs(strength >= 2 ? 30 : 15);
    }

    /** Bolinha que aparece com o controle escondido: tocar traz o controle de volta; dá para arrastar. */
    private final class Bubble extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float downX, downY, startX, startY;
        private boolean moved;

        Bubble(Context c) { super(c); }

        @Override
        protected void onDraw(Canvas c) {
            float r = getWidth() / 2f;
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xC0141414);
            c.drawCircle(r, r, r, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(r * .08f);
            p.setColor(0xFFB51EE6);
            c.drawCircle(r, r, r * .92f, p);
            p.setColor(Color.WHITE);
            p.setStrokeWidth(r * .09f);
            p.setStrokeCap(Paint.Cap.ROUND);
            float u = r * .38f;
            c.drawLine(r - u * .6f, r + u * .25f, r, r - u * .35f, p);
            c.drawLine(r, r - u * .35f, r + u * .6f, r + u * .25f, p);
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    downX = e.getRawX(); downY = e.getRawY(); startX = bubbleLp.x; startY = bubbleLp.y; moved = false;
                    break;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                    if (Math.hypot(dx, dy) > 12) moved = true;
                    if (moved) {
                        bubbleLp.x = Math.round(startX + dx); bubbleLp.y = Math.round(startY + dy);
                        try { wm.updateViewLayout(this, bubbleLp); } catch (Exception ignored) { }
                    }
                    break;
                case MotionEvent.ACTION_UP:
                    if (!moved) {
                        if (!landscape) { toast("Deite o celular (o controle é para a tela deitada)."); break; }
                        // lembra o app em que o controle foi aberto: é nele que o controle reaparece sozinho
                        String fg = foreground();
                        if (fg != null && !fg.equals(getPackageName())) { gameApp = fg; prefs.edit().putString("appDoJogo", fg).apply(); }
                        buzz(1);
                        expand("bolinha");
                    } else prefs.edit().putInt("bolinhaX", bubbleLp.x).putInt("bolinhaY", bubbleLp.y).apply();
                    break;
            }
            return true;
        }
    }
}
