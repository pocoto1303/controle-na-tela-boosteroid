package io.github.pocoto1303.controlebt;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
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
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Toast;

import org.json.JSONArray;

/**
 * Controle sobreposto: desenha o controle por cima de qualquer app (o app oficial do Boosteroid) e
 * manda os toques para o controle virtual. A janela não pega o "foco", então o jogo continua
 * recebendo os botões do controle normalmente.
 */
public class OverlayService extends Service implements PadView.Host {
    static final String ACTION_STOP = "parar", ACTION_PAUSE = "pausar", ACTION_RESUME = "continuar";
    static volatile boolean running;
    private static final String CHANNEL = "sobreposto";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private SharedPreferences prefs;
    private PadView pad;
    private View bubble;
    private WindowManager.LayoutParams padLp, bubbleLp;
    private final VirtualPad vp = new VirtualPad();
    private final Cfg cfg = new Cfg();
    private Gyro gyro;
    private Vibrator vib;
    private boolean hidden, paused, padShown, bubbleShown;
    private String lastLayout;

    private final SharedPreferences.OnSharedPreferenceChangeListener prefsListener = (p, key) -> ui.post(this::reload);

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
        pad = new PadView(this, this);
        pad.overlay = true;
        pad.cfg = cfg;
        reload();
        prefs.registerOnSharedPreferenceChangeListener(prefsListener);

        padLp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT);
        padLp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        padLp.setTitle("Controle Sobreposto");

        bubble = new Bubble(this);
        int sz = Math.round(52 * getResources().getDisplayMetrics().density);
        bubbleLp = new WindowManager.LayoutParams(sz, sz,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        bubbleLp.gravity = Gravity.TOP | Gravity.START;
        bubbleLp.x = sz / 4; bubbleLp.y = sz / 4;

        String err = vp.start();
        if (err != null) {
            toast(err);
            stopSelf();
            return;
        }
        gyro = new Gyro(this, pad, this::rotation, (b, x, y) -> onMouse(b, x, y, 0));
        gyro.update();
        showViews();
        toast("Controle sobreposto ligado. Abra o Boosteroid.");
    }

    @SuppressWarnings("deprecation")
    private int rotation() { return wm.getDefaultDisplay().getRotation(); }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (ACTION_STOP.equals(a)) stopSelf();
        else if (ACTION_PAUSE.equals(a)) { paused = true; showViews(); }
        else if (ACTION_RESUME.equals(a)) { paused = false; showViews(); }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        try { prefs.unregisterOnSharedPreferenceChangeListener(prefsListener); } catch (Exception ignored) { }
        if (gyro != null) gyro.stop();
        if (pad != null) pad.releaseAll();
        paused = true;
        showViews();
        vp.stop();
        super.onDestroy();
    }

    /** Mostra o controle, ou a bolinha (controle escondido), ou nada (pausado: o app de personalizar está aberto). */
    private void showViews() {
        boolean wantPad = !paused && !hidden, wantBubble = !paused && hidden;
        if (padShown != wantPad) {
            try { if (wantPad) wm.addView(pad, padLp); else { pad.releaseAll(); wm.removeView(pad); } padShown = wantPad; }
            catch (Exception ignored) { }
        }
        if (bubbleShown != wantBubble) {
            try { if (wantBubble) wm.addView(bubble, bubbleLp); else wm.removeView(bubble); bubbleShown = wantBubble; }
            catch (Exception ignored) { }
        }
        if (gyro != null) { if (wantPad) gyro.update(); else gyro.stop(); }
    }

    /** Lê o layout e as opções salvos (muda na hora quando você personaliza). */
    private void reload() {
        cfg.load(prefs);
        String l = prefs.getString("layout", "[]");
        if (!l.equals(lastLayout)) {
            lastLayout = l;
            try { pad.fromJson(new JSONArray(l)); } catch (Exception ignored) { }
        }
        pad.invalidate();
        if (gyro != null && padShown) gyro.update();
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

    // ---------- PadView.Host ----------

    @Override public void onPad(Hid state) { vp.pad(state.report()); }

    @Override public void onKeyboard(int mods, int[] keys) { vp.keyboard(Hid.keyboard(mods, keys)); }

    @Override
    public void onMouse(int buttons, int dx, int dy, int wheel) {
        do {
            int sx = Math.max(-127, Math.min(127, dx)), sy = Math.max(-127, Math.min(127, dy));
            vp.mouse(Hid.mouse(buttons, sx, sy, wheel));
            dx -= sx; dy -= sy; wheel = 0;
        } while (dx != 0 || dy != 0);
    }

    /** A abinha de baixo esconde o controle (fica só uma bolinha para trazer de volta). */
    @Override public void onConnect() { hidden = true; showViews(); }

    @Override
    public boolean onMenuItem(int i) {
        if (i == 0) { openApp("editar"); return true; }
        if (i == 3) { openApp("giroscopio"); return true; }
        if (i == 4) { openApp("sobreposto"); return true; }
        return false;   // teclado e mouse funcionam aqui mesmo
    }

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
        int ms = strength >= 2 ? cfg.vibMs : cfg.vibMs / 2;
        if (vib == null || ms <= 0) return;
        try { vib.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)); } catch (Exception ignored) { }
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
                    if (!moved) { hidden = false; showViews(); buzz(1); }
                    break;
            }
            return true;
        }
    }
}
