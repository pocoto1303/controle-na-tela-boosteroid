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

    /** Move o "trackball" (unidades de mouse). Devolve false se não deu (aí usa o mouse comum). */
    static boolean move(float dx, float dy) {
        if (dx == 0 && dy == 0) return true;
        if (!ready()) return false;
        long now = SystemClock.uptimeMillis();
        MotionEvent e = MotionEvent.obtain(now, now, MotionEvent.ACTION_MOVE, dx, dy, 0);
        e.setSource(InputDevice.SOURCE_TRACKBALL);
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
