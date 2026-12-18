package io.github.pocoto1303.controlebt;

import android.content.pm.PackageManager;
import android.util.Log;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import rikka.shizuku.Shizuku;

/**
 * Controle virtual de verdade, criado pela ferramenta "hid" do próprio Android (a mesma que os
 * testes oficiais do Android usam). Ela precisa do nível de permissão do "shell", que o Shizuku dá.
 * Para o sistema e para os apps (como o Boosteroid), aparece um controle conectado chamado
 * "Controle na Tela", igual a um controle Bluetooth.
 */
final class VirtualPad {
    private static final String TAG = "CtrlSobreposto";

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Process proc;
    private OutputStream out;
    private volatile String error;
    private byte[] lastPad, lastKeys;

    // ---------- Shizuku ----------

    static boolean shizukuRunning() {
        try { return Shizuku.pingBinder(); } catch (Throwable t) { return false; }
    }

    static boolean shizukuGranted() {
        try { return shizukuRunning() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED; }
        catch (Throwable t) { return false; }
    }

    /** Roda um comando com a permissão do Shizuku (newProcess é interno na biblioteca, por isso a reflexão). */
    static Process exec(String... cmd) throws Exception {
        Method m = Shizuku.class.getDeclaredMethod("newProcess", String[].class, String[].class, String.class);
        m.setAccessible(true);
        return (Process) m.invoke(null, cmd, null, null);
    }

    /** Roda um comando curto com a permissão do Shizuku e espera terminar. */
    static boolean shell(String... cmd) {
        try {
            Process p = exec(cmd);
            p.getOutputStream().close();
            return p.waitFor() == 0;
        } catch (Throwable t) { Log.w(TAG, "comando falhou: " + String.join(" ", cmd), t); return false; }
    }

    /** Roda um comando com a permissão do Shizuku e devolve o que ele escreveu. */
    static String shellOut(String... cmd) {
        try {
            Process p = exec(cmd);
            p.getOutputStream().close();
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()))) {
                String l;
                while ((l = r.readLine()) != null && sb.length() < 400000) sb.append(l).append('\n');
            }
            p.waitFor();
            return sb.toString();
        } catch (Throwable t) { Log.w(TAG, "comando falhou: " + String.join(" ", cmd), t); return ""; }
    }

    /** O app na frente "prendeu" o mouse (pointer capture)? Aí o mouse vira câmera, sem setinha. */
    static boolean pointerCaptured(String dumpsysInput) {
        for (String l : dumpsysInput.split("\n")) {
            String t = l.trim().toLowerCase();
            if (t.startsWith("pointer capture requested:") && t.endsWith("true")) return true;
            if (t.startsWith("current window with pointer capture:") && !t.endsWith(": none") && !t.contains("<none>") && !t.endsWith(":")) return true;
            if (t.contains("pointercapturerequest") && t.contains("enable=true")) return true;
            if (t.startsWith("pointercaptureenabled:") && t.endsWith("true")) return true;
        }
        return false;
    }

    // ---------- controle virtual ----------

    /** Cria o controle (e o teclado/mouse). Devolve null se deu certo, ou o motivo do erro. */
    String start() {
        if (!shizukuRunning()) return "O Shizuku não está rodando.";
        if (!shizukuGranted()) return "O app ainda não tem permissão do Shizuku.";
        try {
            proc = exec("hid", "-");
            out = proc.getOutputStream();
            Process p = proc;
            Thread err = new Thread(() -> {
                try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getErrorStream()))) {
                    String l;
                    while ((l = r.readLine()) != null) { Log.w(TAG, "hid: " + l); error = l; }
                } catch (Exception ignored) { }
            });
            err.setDaemon(true);
            err.start();
            send("{\"id\":1,\"command\":\"register\",\"name\":\"Controle na Tela\",\"vid\":4617,\"pid\":1,"
                    + "\"bus\":\"bluetooth\",\"descriptor\":" + json(Hid.PAD_DESCRIPTOR) + "}");
            send("{\"id\":2,\"command\":\"register\",\"name\":\"Controle na Tela Teclado\",\"vid\":4617,\"pid\":2,"
                    + "\"bus\":\"bluetooth\",\"descriptor\":" + json(Hid.KBM_DESCRIPTOR) + "}");
            pad(new Hid().report());
            return null;
        } catch (Throwable t) {
            Log.e(TAG, "falhou ao criar o controle", t);
            return "Não deu para criar o controle virtual: " + t;
        }
    }

    boolean alive() {
        if (proc == null) return false;
        try { proc.exitValue(); return false; } catch (IllegalThreadStateException e) { return true; }
    }

    String lastError() { return error; }

    void pad(byte[] r) {
        if (Hid.same(r, lastPad)) return;
        lastPad = r;
        send(report(1, Hid.REPORT_ID, r));
    }

    void keyboard(byte[] r) {
        if (Hid.same(r, lastKeys)) return;
        lastKeys = r;
        send(report(2, Hid.KEYBOARD_ID, r));
    }

    void mouse(byte[] r) { send(report(2, Hid.MOUSE_ID, r)); }

    void stop() {
        Process p = proc;
        proc = null;
        io.execute(() -> {
            try { if (out != null) out.close(); } catch (Exception ignored) { }
            if (p != null) p.destroy();
        });
    }

    private void send(String line) {
        OutputStream o = out;
        if (o == null) return;
        io.execute(() -> {
            try {
                o.write((line + "\n").getBytes(StandardCharsets.UTF_8));
                o.flush();
            } catch (Exception e) { error = String.valueOf(e); }
        });
    }

    private static String report(int dev, int reportId, byte[] r) {
        StringBuilder s = new StringBuilder(48 + r.length * 4);
        s.append("{\"id\":").append(dev).append(",\"command\":\"report\",\"report\":[").append(reportId);
        for (byte b : r) s.append(',').append(b & 0xFF);
        return s.append("]}").toString();
    }

    private static String json(byte[] b) {
        StringBuilder s = new StringBuilder("[");
        for (int i = 0; i < b.length; i++) { if (i > 0) s.append(','); s.append(b[i] & 0xFF); }
        return s.append(']').toString();
    }
}
