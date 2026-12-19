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
        InputManager im = (InputManager) getSystemService(INPUT_SERVICE);
        for (int id : im.getInputDeviceIds()) {
            InputDevice d = im.getInputDevice(id);
            if (d == null) continue;
            int s = d.getSources();
            if ((s & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK)
                add("controle encontrado: \"" + d.getName() + "\" virtual=" + d.isVirtual() + " fontes=0x" + Integer.toHexString(s));
        }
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
