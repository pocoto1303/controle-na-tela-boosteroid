package io.github.pocoto1303.controlebt;

import android.os.IBinder;
import android.os.SystemClock;
import android.util.Log;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;

import org.lsposed.hiddenapibypass.HiddenApiBypass;

import java.lang.reflect.Method;

import rikka.shizuku.ShizukuBinderWrapper;
import rikka.shizuku.SystemServiceHelper;

/**
 * Câmera "como mouse" no app do Boosteroid sem a setinha: o app dele não prende o mouse, mas trata o
 * movimento de TRACKBALL como mouse preso (só "quanto andou"). O trackball é mandado direto ao serviço de
 * entrada do Android pelo Shizuku (permissão do shell), um evento por quadro, sem abrir processos.
 */
final class Trackball {
    private static final String TAG = "CtrlSobreposto";
    private static Object im;
    private static Method inject;
    private static long failedAt;
    /**
     * Forma do evento: 0 = na tela padrão, 1 = sem tela (como o comando "input"), 2 = cópia do comando "input".
     * Usamos a 1: medido no emulador, o Android gira o movimento sem tela conforme a rotação (deitado, 8 para a
     * direita chega como 8 para cima), e é assim que o app do Boosteroid espera: foi o comando "input" que
     * girou a câmera certo no teste. Na tela padrão (0) chega sem girar e a câmera ia para o lado errado.
     */
    static volatile int variant = 1;

    private Trackball() { }

    private static synchronized boolean ready() {
        if (inject != null) return true;
        if (SystemClock.uptimeMillis() - failedAt < 5000) return false;   // falhou agora há pouco: não fica tentando a cada quadro
        try {
            if (!VirtualPad.shizukuRunning() || !VirtualPad.shizukuGranted()) throw new IllegalStateException("Shizuku desligado");
            HiddenApiBypass.addHiddenApiExemptions("L");
            IBinder b = new ShizukuBinderWrapper(SystemServiceHelper.getSystemService("input"));
            Class<?> stub = Class.forName("android.hardware.input.IInputManager$Stub");
            im = stub.getMethod("asInterface", IBinder.class).invoke(null, b);
            inject = im.getClass().getMethod("injectInputEvent", InputEvent.class, int.class);
            Log.i(TAG, "trackball pronto");
            return true;
        } catch (Throwable t) {
            failedAt = SystemClock.uptimeMillis(); inject = null;
            Log.w(TAG, "trackball indisponível", t);
            return false;
        }
    }

    static MotionEvent build(float dx, float dy, int v) {
        long now = SystemClock.uptimeMillis();
        MotionEvent e;
        if (v == 2) {
            MotionEvent.PointerProperties pp = new MotionEvent.PointerProperties(); pp.id = 0; pp.toolType = MotionEvent.TOOL_TYPE_UNKNOWN;
            MotionEvent.PointerCoords pc = new MotionEvent.PointerCoords(); pc.x = dx; pc.y = dy; pc.pressure = 0f; pc.size = 1f;
            e = MotionEvent.obtain(now, now, MotionEvent.ACTION_MOVE, 1, new MotionEvent.PointerProperties[] { pp },
                    new MotionEvent.PointerCoords[] { pc }, 0, 0, 1f, 1f, trackballDevice(), 0, InputDevice.SOURCE_TRACKBALL, 0);
        } else {
            e = MotionEvent.obtain(now, now, MotionEvent.ACTION_MOVE, dx, dy, 0);
            e.setSource(InputDevice.SOURCE_TRACKBALL);
        }
        if (v >= 1) setDisplay(e, -1);
        return e;
    }

    private static int trackballDevice() {
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (d != null && d.supportsSource(InputDevice.SOURCE_TRACKBALL)) return id;
        }
        return android.view.KeyCharacterMap.VIRTUAL_KEYBOARD;
    }

    static void setDisplay(MotionEvent e, int display) {
        try { HiddenApiBypass.addHiddenApiExemptions("L"); MotionEvent.class.getMethod("setDisplayId", int.class).invoke(e, display); }
        catch (Throwable t) { Log.w(TAG, "setDisplayId", t); }
    }

    static int display(MotionEvent e) {
        try { HiddenApiBypass.addHiddenApiExemptions("L"); return (int) MotionEvent.class.getMethod("getDisplayId").invoke(e); }
        catch (Throwable t) { return -99; }
    }

    /** Move o "trackball" (unidades de mouse). Devolve false se não deu (aí usa o mouse comum). */
    static boolean move(float dx, float dy) {
        if (dx == 0 && dy == 0) return true;
        if (!ready()) return false;
        MotionEvent e = build(dx, dy, variant);
        try {
            inject.invoke(im, e, 0);   // 0 = sem esperar o app processar
            return true;
        } catch (Throwable t) {
            synchronized (Trackball.class) { inject = null; failedAt = SystemClock.uptimeMillis(); }
            Log.w(TAG, "trackball falhou", t);
            return false;
        } finally {
            e.recycle();
        }
    }
}
