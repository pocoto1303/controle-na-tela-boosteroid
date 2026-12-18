package io.github.pocoto1303.controlebt;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.view.Surface;

import java.util.function.IntSupplier;

/**
 * Giroscópio: mira (mexer o celular move o mouse ou o analógico direito) ou volante
 * (inclinar o celular para os lados vira o analógico esquerdo).
 *
 * Eixos com o celular deitado: o Android mede no "retrato"; aqui converte para a tela deitada.
 * Mira: girar o celular para a direita = câmera para a direita; inclinar o topo para trás = olhar para cima.
 */
final class Gyro implements SensorEventListener {
    /** Para onde vai o movimento de mouse da mira. */
    interface Sink { void mouse(int buttons, int dx, int dy); }

    private final PadView pad;
    private final IntSupplier rot;
    private final Sink sink;
    private final SensorManager sm;
    private long lastTs;
    private float accX, accY, lastAngle;
    private boolean wasActive;

    Gyro(Context c, PadView p, IntSupplier rotation, Sink sink) {
        pad = p; rot = rotation; this.sink = sink;
        sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
    }

    boolean hasGyro() { return sm != null && sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE) != null; }

    /** Liga o sensor certo para a opção escolhida (ou desliga). */
    void update() {
        stop();
        if (sm == null || pad.cfg.gyro == 0) return;
        Sensor s;
        if (pad.cfg.gyro == 3) {
            s = sm.getDefaultSensor(Sensor.TYPE_GRAVITY);
            if (s == null) s = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        } else s = sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        if (s != null) sm.registerListener(this, s, 10000);   // 100 vezes por segundo
    }

    void stop() {
        if (sm != null) sm.unregisterListener(this);
        lastTs = 0; accX = accY = 0; wasActive = false;
        pad.setGyroStick(0, 0);
        pad.setSteer(0);
    }

    /** Volante: o jeito que o celular está agora passa a ser o "reto". */
    void zeroSteer() { pad.cfg.steerZero = lastAngle; }

    private int rotation() { return rot.getAsInt(); }

    @Override
    public void onSensorChanged(SensorEvent e) {
        Cfg c = pad.cfg;
        boolean active = pad.mode() == PadView.PLAY && (c.gyroWhen == 0 || pad.gyroHeld());
        float vx = e.values[0], vy = e.values[1], vz = e.values[2], sx, sy;
        switch (rotation()) {
            case Surface.ROTATION_90: sx = -vy; sy = vx; break;
            case Surface.ROTATION_270: sx = vy; sy = -vx; break;
            case Surface.ROTATION_180: sx = -vx; sy = -vy; break;
            default: sx = vx; sy = vy;
        }
        if (e.sensor.getType() == Sensor.TYPE_GYROSCOPE) {
            float dt = lastTs == 0 ? 0 : Math.min(.05f, (e.timestamp - lastTs) / 1e9f);
            lastTs = e.timestamp;
            // velocidade de giro (rad/s): horizontal positivo = direita, vertical positivo = baixo
            float h = c.gyroHz == 0 ? -sy : -vz;
            float v = -sx;
            if (c.invX) h = -h;
            if (c.invY) v = -v;
            h = dead(h); v = dead(v);
            if (!active) {
                if (wasActive) pad.setGyroStick(0, 0);
                wasActive = false; accX = accY = 0;
                return;
            }
            wasActive = true;
            if (c.gyro == 1) {
                accX += h * dt * 700 * c.gyroSens;
                accY += v * dt * 700 * c.gyroSens;
                int ix = (int) accX, iy = (int) accY;
                accX -= ix; accY -= iy;
                if (ix != 0 || iy != 0) sink.mouse(pad.mouseBits(), ix, iy);
            } else {
                pad.setGyroStick(clamp(h * .6f * c.gyroSens), clamp(v * .6f * c.gyroSens));
            }
        } else {
            // volante: quanto a borda direita da tela desce (gravidade no eixo horizontal da tela)
            lastAngle = (float) Math.toDegrees(Math.asin(clamp(-sx / 9.81f)));
            if (!active) { pad.setSteer(0); return; }
            float a = lastAngle - c.steerZero;
            if (c.invX) a = -a;
            if (Math.abs(a) < 1.5f) a = 0;
            pad.setSteer(clamp(a / c.wheelAngle));
        }
    }

    private static float dead(float v) {
        float dz = .025f;
        return Math.abs(v) < dz ? 0 : v - Math.signum(v) * dz;
    }

    private static float clamp(float v) { return v < -1 ? -1 : v > 1 ? 1 : v; }

    @Override
    public void onAccuracyChanged(Sensor s, int a) { }
}
