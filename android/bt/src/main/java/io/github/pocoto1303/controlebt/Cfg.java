package io.github.pocoto1303.controlebt;

import android.content.SharedPreferences;

import org.json.JSONObject;

/** Opções do app (vibração, LEDs, giroscópio...). Ficam salvas e vão junto no Exportar. */
final class Cfg {
    int vibMs = 50;             // duração da vibração do toque (0 = sem vibração)
    float opacity = 1f;
    boolean floating = true;    // analógicos aparecem onde o dedo encosta
    boolean ledAnim = true;     // LEDs andando nas linhas
    int theme = 0;              // tema das cores dos LEDs
    int gyro = 0;               // 0 = desligado, 1 = mira (mouse), 2 = mira (analógico direito), 3 = volante
    int gyroWhen = 0;           // 0 = sempre, 1 = só segurando um botão marcado
    int gyroHz = 0;             // mira, horizontal: 0 = girar o celular, 1 = inclinar como volante
    float gyroSens = 1f;
    int wheelAngle = 35;        // volante: graus de inclinação para virar tudo
    boolean invX, invY;
    float steerZero = 0;        // volante: ângulo considerado "reto"

    static final String[] THEMES = { "Roxo e rosa", "Azul e ciano", "Verde", "Vermelho e laranja", "Dourado", "Branco", "Arco-íris" };
    static final String[] GYRO = { "Desligado", "Mira (move o mouse)", "Mira (analógico direito)", "Volante (analógico esquerdo)" };

    JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("vibMs", vibMs); o.put("opacity", opacity); o.put("floating", floating);
            o.put("ledAnim", ledAnim); o.put("theme", theme); o.put("gyro", gyro); o.put("gyroWhen", gyroWhen);
            o.put("gyroHz", gyroHz); o.put("gyroSens", gyroSens); o.put("wheelAngle", wheelAngle);
            o.put("invX", invX); o.put("invY", invY); o.put("steerZero", steerZero);
        } catch (Exception ignored) { }
        return o;
    }

    void fromJson(JSONObject o) {
        if (o == null) return;
        vibMs = clampI(o.optInt("vibMs", vibMs), 0, 100);
        opacity = (float) Math.max(.2, Math.min(1, o.optDouble("opacity", opacity)));
        floating = o.optBoolean("floating", floating);
        ledAnim = o.optBoolean("ledAnim", ledAnim);
        theme = clampI(o.optInt("theme", theme), 0, THEMES.length - 1);
        gyro = clampI(o.optInt("gyro", gyro), 0, GYRO.length - 1);
        gyroWhen = clampI(o.optInt("gyroWhen", gyroWhen), 0, 1);
        gyroHz = clampI(o.optInt("gyroHz", gyroHz), 0, 1);
        gyroSens = (float) Math.max(.1, Math.min(3, o.optDouble("gyroSens", gyroSens)));
        wheelAngle = clampI(o.optInt("wheelAngle", wheelAngle), 10, 90);
        invX = o.optBoolean("invX", invX);
        invY = o.optBoolean("invY", invY);
        steerZero = (float) Math.max(-45, Math.min(45, o.optDouble("steerZero", steerZero)));
    }

    void load(SharedPreferences p) {
        try { fromJson(new JSONObject(p.getString("cfg", "{}"))); } catch (Exception ignored) { }
    }

    void save(SharedPreferences p) { p.edit().putString("cfg", toJson().toString()).apply(); }

    private static int clampI(int v, int a, int b) { return v < a ? a : v > b ? b : v; }
}
