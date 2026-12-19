package io.github.pocoto1303.controlebt;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.util.Log;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.lang.reflect.Method;

import rikka.shizuku.Shizuku;

/**
 * "Aparecer para a TV como controle": por Bluetooth, todo celular se anuncia como "telefone", e a tela de
 * controles de TVs como as LG só lista o que se anuncia como controle. O Android guarda esse "tipo de aparelho"
 * (classe do aparelho) numa configuração do sistema que ele lê quando o Bluetooth liga. Um app comum não pode
 * mexer nela; com o Shizuku (permissão de shell) dá. Guardamos o valor original para voltar ao normal depois.
 */
final class GamepadIdentity {
    private static final String TAG = "CtrlBluetooth";
    private static final String KEY = "bluetooth_class_of_device";
    /**
     * periférico (0x500) · controle de jogo (0x08) · "pareamento" (0x2000, modo de descoberta limitada): o mesmo
     * valor que controles como os de PlayStation e Nintendo anunciam quando estão prontos para parear
     */
    static final int GAMEPAD = 0x002508;
    private static final String P_SAVED = "codOriginal", P_ON = "codControle";

    private GamepadIdentity() { }

    static boolean running() { try { return Shizuku.pingBinder(); } catch (Throwable t) { return false; } }

    static boolean granted() {
        try { return running() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED; }
        catch (Throwable t) { return false; }
    }

    static boolean isOn(SharedPreferences p) { return p.getBoolean(P_ON, false); }

    private static String sh(String cmd) {
        try {
            Method m = Shizuku.class.getDeclaredMethod("newProcess", String[].class, String[].class, String.class);
            m.setAccessible(true);
            Process pr = (Process) m.invoke(null, new String[] { "sh", "-c", cmd }, null, null);
            pr.getOutputStream().close();
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(pr.getInputStream()))) {
                String l;
                while ((l = r.readLine()) != null) sb.append(l).append('\n');
            }
            pr.waitFor();
            return sb.toString().trim();
        } catch (Throwable t) { Log.w(TAG, "comando falhou: " + cmd, t); return null; }
    }

    /** Como o Bluetooth do celular está se anunciando agora, lido do próprio sistema: {tipo (hex), visível?} */
    static String[] status() {
        String out = sh("dumpsys bluetooth_manager");
        if (out == null) return null;
        String cls = null, mode = null;
        for (String l : out.split("\n")) {
            String t = l.trim(), lt = t.toLowerCase();
            if (cls == null && lt.startsWith("bluetoothclass:")) cls = t.substring(t.indexOf(':') + 1).trim();
            if (mode == null && (lt.startsWith("scanmode:") || lt.startsWith("scan mode:") || lt.startsWith("mscanmode"))) mode = t.substring(t.indexOf(':') + 1).trim();
        }
        return new String[] { cls, mode };
    }

    /** O tipo lido é de controle de jogo? (periférico + controle, com ou sem o sinal de pareamento) */
    static boolean looksGamepad(String cls) {
        if (cls == null) return false;
        try { int v = Integer.parseInt(cls.replace("0x", ""), 16); return (v & 0x1FFC) == 0x0508; } catch (Exception e) { return false; }
    }

    /** Liga (anunciar como controle) ou volta ao normal, e reinicia o Bluetooth. Roda fora da tela. */
    static boolean set(SharedPreferences p, boolean gamepad) {
        String now = sh("settings get global " + KEY);
        if (now == null) return false;
        if (gamepad) {
            if (!p.contains(P_SAVED)) p.edit().putString(P_SAVED, now).apply();   // "null" = nunca tinha valor
            if (sh("settings put global " + KEY + " " + GAMEPAD) == null) return false;
        } else {
            String old = p.getString(P_SAVED, "null");
            boolean none = old == null || old.isEmpty() || "null".equals(old) || "0".equals(old);
            if (sh(none ? "settings delete global " + KEY : "settings put global " + KEY + " " + old) == null) return false;
            p.edit().remove(P_SAVED).apply();
        }
        p.edit().putBoolean(P_ON, gamepad).apply();
        // o Android só lê esse valor quando o Bluetooth liga
        sh("(cmd bluetooth_manager disable || svc bluetooth disable) >/dev/null 2>&1; sleep 3; "
                + "(cmd bluetooth_manager enable || svc bluetooth enable) >/dev/null 2>&1");
        return true;
    }
}
