package io.github.pocoto1303.controlebt;

import android.app.Activity;
import android.graphics.Color;
import android.hardware.input.InputManager;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.widget.TextView;

/**
 * Tela de teste: mostra (e registra no log "CtrlTeste") os botões e eixos de controle que o Android
 * entrega para um app, como o Boosteroid receberia. Usada pelo teste automático no emulador.
 */
public class TesteActivity extends Activity {
    private TextView view;
    private final StringBuilder lines = new StringBuilder();
    private String lastAxes = "";
    private final float[] tbSum = new float[2];
    private int tbN;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        view = new TextView(this);
        view.setTextColor(Color.WHITE);
        view.setBackgroundColor(0xFF203040);
        view.setTextSize(13);
        view.setGravity(Gravity.TOP | Gravity.START);
        view.setPadding(30, 30, 30, 30);
        setContentView(view);
        add("Tela de teste: aperte botões no controle.");
        handleTb(getIntent());
        InputManager im = (InputManager) getSystemService(INPUT_SERVICE);
        for (int id : im.getInputDeviceIds()) {
            InputDevice d = im.getInputDevice(id);
            if (d == null) continue;
            int s = d.getSources();
            if ((s & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK)
                add("controle encontrado: \"" + d.getName() + "\" virtual=" + d.isVirtual() + " fontes=0x" + Integer.toHexString(s));
        }
    }

    @Override
    protected void onNewIntent(android.content.Intent i) { super.onNewIntent(i); handleTb(i); }

    /** experimento do trackball: --es tb "variante,dx,dy" injeta pelo Shizuku na própria tela */
    private void handleTb(android.content.Intent i) {
        if (i != null && i.getBooleanExtra("gyro", false)) {   // experimento: giroscópio lido pelo app, mandado como trackball
            final GyroMouse g = new GyroMouse(this);
            add("giroscópio do app: sensor " + (g.available() ? "ok" : "ausente"));
            g.config("{\"on\":true,\"act\":true,\"k\":12}");
            g.setVisible(true);
            Trackball.variant = 1;
            view.postDelayed(() -> { g.stop(); add("giroscópio do app: desligado; recebidos " + tbN + " eventos, soma x=" + tbSum[0] + " y=" + tbSum[1]); }, 9000);
        }
        String tb = i == null ? null : i.getStringExtra("tb");
        if (tb == null) return;
        String[] p = tb.split(",");
        final int v = Integer.parseInt(p[0].trim());
        final float dx = Float.parseFloat(p[1].trim()), dy = Float.parseFloat(p[2].trim());
        new Thread(() -> {
            try { Thread.sleep(800); } catch (InterruptedException ignored) { }
            Trackball.variant = v;
            boolean ok = Trackball.move(dx, dy);
            runOnUiThread(() -> add("injetado variante=" + v + " dx=" + dx + " dy=" + dy + " ok=" + ok + " rotação=" + getWindowManager().getDefaultDisplay().getRotation()));
        }).start();
    }

    @Override
    public boolean dispatchTrackballEvent(MotionEvent e) {
        float hx = 0, hy = 0;
        for (int i = 0; i < e.getHistorySize(); i++) { hx += e.getHistoricalX(i); hy += e.getHistoricalY(i); }
        tbSum[0] += e.getX() + hx; tbSum[1] += e.getY() + hy; tbN++;
        add(String.format(java.util.Locale.US, "trackball recebido x=%.2f y=%.2f histórico=%d (+%.1f,%+.1f) fonte=0x%s tela=%d rotação=%d",
                e.getX(), e.getY(), e.getHistorySize(), hx, hy, Integer.toHexString(e.getSource()), Trackball.display(e), getWindowManager().getDefaultDisplay().getRotation()));
        return true;
    }

    private void add(String s) {
        Log.d("CtrlTeste", s);
        lines.insert(0, s + "\n");
        if (lines.length() > 3000) lines.setLength(3000);
        view.setText(lines);
    }

    private static String dev(InputDevice d) { return d == null ? "?" : d.getName(); }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getRepeatCount() == 0)
            add("tecla " + KeyEvent.keyCodeToString(e.getKeyCode()) + (e.getAction() == KeyEvent.ACTION_DOWN ? " ↓" : " ↑")
                    + " de \"" + dev(e.getDevice()) + "\" fonte=0x" + Integer.toHexString(e.getSource()));
        return true;
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent e) {
        int s = e.getSource();
        if ((s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK) {
            String a = String.format(java.util.Locale.US, "X=%.2f Y=%.2f Z=%.2f RZ=%.2f HATX=%.0f HATY=%.0f LT=%.2f RT=%.2f",
                    e.getAxisValue(MotionEvent.AXIS_X), e.getAxisValue(MotionEvent.AXIS_Y),
                    e.getAxisValue(MotionEvent.AXIS_Z), e.getAxisValue(MotionEvent.AXIS_RZ),
                    e.getAxisValue(MotionEvent.AXIS_HAT_X), e.getAxisValue(MotionEvent.AXIS_HAT_Y),
                    Math.max(e.getAxisValue(MotionEvent.AXIS_BRAKE), e.getAxisValue(MotionEvent.AXIS_LTRIGGER)),
                    Math.max(e.getAxisValue(MotionEvent.AXIS_GAS), e.getAxisValue(MotionEvent.AXIS_RTRIGGER)));
            if (!a.equals(lastAxes)) { lastAxes = a; add("eixos " + a + " de \"" + dev(e.getDevice()) + "\""); }
            return true;
        }
        if ((s & InputDevice.SOURCE_MOUSE) == InputDevice.SOURCE_MOUSE)
            add("mouse " + MotionEvent.actionToString(e.getAction()) + " de \"" + dev(e.getDevice()) + "\"");
        return super.dispatchGenericMotionEvent(e);
    }
}
