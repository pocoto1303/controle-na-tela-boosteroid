package io.github.pocoto1303.controlebt;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;
import android.view.Choreographer;
import android.view.WindowManager;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Giroscópio do Controle Sobreposto: o próprio app lê o sensor (a página do controle, por cima do jogo, quase não
 * recebe o sensor) e entrega o movimento ao controle uma vez por quadro de tela. Lá ele vira câmera pelo mesmo
 * sistema da câmera por analógico (como se fosse o dedo deslizando). Também mede o sensor para a calibração.
 */
final class NativeGyro implements SensorEventListener {
    /** recebe o movimento do quadro (em "pixels de deslize") */
    interface Sink { void move(float dx, float dy); }
    private static final String TAG = "CtrlSobreposto";
    private static final float TREMOR = .3f;   // graus por segundo abaixo disso: tremor da mão (bem menos que os 0,7 da página)
    private final SensorManager sm;
    private final Sensor gyro;
    private final WindowManager wm;
    private final Handler h;
    private boolean on, act, visible, registered, calibOn;
    private Choreographer ch;
    private boolean framePending;
    // calibração: ângulo girado em cada eixo (graus) e tempo desde o último "zerar"
    private int cN;
    private double cT, cA, cB, cG;
    private float k = 12, bx, by, bz;
    private int ix = 1, iy = 1;
    private String hz = "yaw";
    private String[] mAxis;   // calibração: eixos do lado, de cima/baixo e do volante
    private float[] mSign;
    private int mAng;
    private long lastNs, rotAt;
    private int ang;
    private float accX, accY;


    private final Sink sink;

    NativeGyro(Context c, Sink sink) {
        this.sink = sink;
        sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        gyro = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        HandlerThread t = new HandlerThread("giroscopio");
        t.start();
        h = new Handler(t.getLooper());
        h.post(() -> ch = Choreographer.getInstance());
    }

    // um movimento por quadro de tela, como o dedo no deslize
    private final Choreographer.FrameCallback flush = new Choreographer.FrameCallback() {
        @Override public void doFrame(long t) {
            framePending = false;
            float dx, dy;
            synchronized (NativeGyro.this) { dx = accX; dy = accY; accX = accY = 0; }
            if (dx != 0 || dy != 0) sink.move(dx, dy);
        }
    };

    /** Calibração pelo sensor do app (a página do controle quase não recebe o sensor quando está por cima do jogo). */
    synchronized void calib(boolean on) { calibOn = on; calibReset(); update(); }

    synchronized void calibReset() { cN = 0; cT = cA = cB = cG = 0; lastNs = 0; }

    /** {"n":leituras,"t":segundos,"alpha":graus,"beta":graus,"gamma":graus} desde o último zerar */
    synchronized String calibRead() {
        return String.format(java.util.Locale.US, "{\"n\":%d,\"t\":%.4f,\"alpha\":%.4f,\"beta\":%.4f,\"gamma\":%.4f}", cN, cT, cA, cB, cG);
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
        boolean want = ((on && act && visible) || calibOn) && gyro != null;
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


    @Override
    public void onSensorChanged(SensorEvent e) {
        long ns = e.timestamp;
        if (calibOn) {   // calibrando: só mede, não mexe a câmera
            final float D = (float) (180 / Math.PI);
            synchronized (this) {
                if (lastNs != 0) {
                    double dt = Math.min(.05, (ns - lastNs) / 1e9);
                    cT += dt; cB += e.values[0] * D * dt; cG += e.values[1] * D * dt; cA += e.values[2] * D * dt;
                }
                lastNs = ns; cN++;
            }
            return;
        }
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
                // sem calibração: como apontar a câmera do celular (topo para longe de você = olhar para cima)
                if (a == 90) { yaw = -beta; ry = -gamma; }
                else if (a == 270) { yaw = beta; ry = gamma; }
                else if (a == 180) { yaw = gamma; ry = -beta; }
                else { yaw = -gamma; ry = beta; }
                roll = -alpha;
            }
            float rx = "roll".equals(hz) ? 0 : yaw;
            if (!"yaw".equals(hz)) rx += roll;
            // tremor da mão: tirado do giro como um todo (o mesmo para qualquer direção, sem grudar nos eixos)
            float mag = (float) Math.hypot(rx, ry), f = mag <= TREMOR ? 0 : (mag - TREMOR) / mag;
            accX += rx * f * k * dt * ix;
            accY += ry * f * k * dt * iy;
            if (!framePending && ch != null) { framePending = true; ch.postFrameCallback(flush); }
        }
    }

    private static float val(String axis, float alpha, float beta, float gamma) {
        return "alpha".equals(axis) ? alpha : "beta".equals(axis) ? beta : gamma;
    }

    @Override public void onAccuracyChanged(Sensor s, int a) { }

    void stop() { synchronized (this) { on = false; calibOn = false; update(); } h.getLooper().quitSafely(); }
}
