package io.github.pocoto1303.controlebt;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;
import android.view.WindowManager;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Giroscópio como mouse de verdade (câmera pelo trackball no app do Boosteroid): o próprio app lê o sensor
 * na velocidade máxima (centenas de leituras por segundo, em vez das ~60 da página) e manda o movimento direto,
 * sem passar pelo WebView. Girar o celular X graus vira sempre o mesmo tanto de câmera, sem aceleração.
 * O script do controle manda as configurações e diz quando o giroscópio deve estar ligado.
 */
final class GyroMouse implements SensorEventListener {
    private static final String TAG = "CtrlSobreposto";
    private static final float TREMOR = .3f;   // graus por segundo abaixo disso: tremor da mão (bem menos que os 0,7 da página)
    private final SensorManager sm;
    private final Sensor gyro;
    private final WindowManager wm;
    private final Handler h;
    private boolean on, act, visible, registered;
    private float k = 12, bx, by, bz;
    private int ix = 1, iy = 1;
    private String hz = "yaw";
    private String[] mAxis;   // calibração: eixos do lado, de cima/baixo e do volante
    private float[] mSign;
    private int mAng;
    private long lastNs, rotAt;
    private int ang;
    private float accX, accY;
    private long count;
    long sentX, sentY;

    GyroMouse(Context c) {
        sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        gyro = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        HandlerThread t = new HandlerThread("giroscopio");
        t.start();
        h = new Handler(t.getLooper());
    }

    /** O script disse se o giroscópio do app deve funcionar e como (JSON). */
    synchronized void config(String json) {
        try {
            JSONObject o = new JSONObject(json);
            on = o.optBoolean("on");
            act = o.optBoolean("act");
            k = (float) o.optDouble("k", 12);
            ix = o.optBoolean("ix") ? -1 : 1;
            iy = o.optBoolean("iy") ? -1 : 1;
            hz = o.optString("hz", "yaw");
            JSONObject b = o.optJSONObject("bias");
            bx = b == null ? 0 : (float) b.optDouble("beta", 0);
            by = b == null ? 0 : (float) b.optDouble("gamma", 0);
            bz = b == null ? 0 : (float) b.optDouble("alpha", 0);
            JSONObject m = o.optJSONObject("map");
            if (m != null && m.optJSONArray("x") != null && m.optJSONArray("y") != null) {
                JSONArray x = m.getJSONArray("x"), y = m.getJSONArray("y"), r = m.optJSONArray("r");
                mAxis = new String[] { x.getString(0), y.getString(0), r == null ? null : r.getString(0) };
                mSign = new float[] { (float) x.getDouble(1), (float) y.getDouble(1), r == null ? 0 : (float) r.getDouble(1) };
                mAng = m.optInt("ang", 0);
            } else { mAxis = null; mSign = null; }
        } catch (Exception e) { on = false; }
        update();
    }

    synchronized void setVisible(boolean v) { visible = v; update(); }

    boolean available() { return gyro != null; }

    private void update() {
        boolean want = on && act && visible && gyro != null;
        if (want == registered) return;
        if (want) {
            lastNs = 0; accX = accY = 0;
            // 400 leituras por segundo (precisa de HIGH_SAMPLING_RATE_SENSORS, declarada); se o Android recusar, 200 por segundo
            boolean ok;
            try { ok = sm.registerListener(this, gyro, 2500, h); }
            catch (SecurityException e) { Log.w(TAG, "giroscópio: sem leitura rápida", e); ok = false; }
            if (!ok) { try { ok = sm.registerListener(this, gyro, 5000, h); } catch (Exception e) { Log.w(TAG, "giroscópio indisponível", e); ok = false; } }
            Log.i(TAG, "giroscópio do app " + (ok ? "ligado" : "não ligou"));
            registered = ok;
            return;
        }
        sm.unregisterListener(this);
        registered = false;
    }

    @SuppressWarnings("deprecation")
    private int screenAngle(long ns) {
        if (ns - rotAt > 500_000_000L) { rotAt = ns; try { ang = wm.getDefaultDisplay().getRotation() * 90; } catch (Exception ignored) { } }
        return ang;
    }

    private static float soft(float t) { float a = Math.abs(t); return a < TREMOR ? 0 : Math.signum(t) * (a - TREMOR); }

    @Override
    public void onSensorChanged(SensorEvent e) {
        long ns = e.timestamp;
        if (++count % 200 == 1) Log.i(TAG, String.format(java.util.Locale.US, "giroscópio: leitura %d x=%.3f y=%.3f z=%.3f", count, e.values[0], e.values[1], e.values[2]));
        if (lastNs == 0) { lastNs = ns; return; }
        float dt = Math.min(.05f, (ns - lastNs) / 1e9f); lastNs = ns;
        if (dt <= 0) return;
        // mesmos nomes da página: beta = eixo x, gamma = eixo y, alpha = eixo z (graus por segundo, menos o desvio)
        final float D = (float) (180 / Math.PI);
        float beta = e.values[0] * D - bx, gamma = e.values[1] * D - by, alpha = e.values[2] * D - bz;
        float yaw, ry, roll;
        int a = screenAngle(ns);
        synchronized (this) {
            if (mAxis != null) {
                float flip = (((a - mAng) % 360) + 360) % 360 == 180 ? -1 : 1;
                yaw = val(mAxis[0], alpha, beta, gamma) * mSign[0] * ("alpha".equals(mAxis[0]) ? 1 : flip);
                ry = val(mAxis[1], alpha, beta, gamma) * mSign[1] * ("alpha".equals(mAxis[1]) ? 1 : flip);
                if (mAxis[2] != null) roll = val(mAxis[2], alpha, beta, gamma) * mSign[2] * ("alpha".equals(mAxis[2]) ? 1 : flip);
                else roll = (!"alpha".equals(mAxis[0]) && !"alpha".equals(mAxis[1])) ? -alpha : 0;
            } else {
                if (a == 90) { yaw = -beta; ry = gamma; }
                else if (a == 270) { yaw = beta; ry = -gamma; }
                else if (a == 180) { yaw = gamma; ry = beta; }
                else { yaw = -gamma; ry = -beta; }
                roll = -alpha;
            }
            float rx = "roll".equals(hz) ? 0 : soft(yaw);
            if (!"yaw".equals(hz)) rx += soft(roll);
            accX += rx * k * dt * ix;
            accY += soft(ry) * k * dt * iy;
        }
        int dx = Math.round(accX), dy = Math.round(accY);
        if (dx == 0 && dy == 0) return;
        accX -= dx; accY -= dy;
        sentX += dx; sentY += dy;
        Trackball.move(dx, dy);
    }

    private static float val(String axis, float alpha, float beta, float gamma) {
        return "alpha".equals(axis) ? alpha : "beta".equals(axis) ? beta : gamma;
    }

    @Override public void onAccuracyChanged(Sensor s, int a) { }

    void stop() { synchronized (this) { on = false; update(); } Log.i(TAG, "giroscópio: mandado x=" + sentX + " y=" + sentY); h.getLooper().quitSafely(); }
}
