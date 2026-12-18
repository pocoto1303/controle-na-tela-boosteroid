package io.github.pocoto1303.controlebt;

import android.app.AlertDialog;
import android.widget.Button;
import android.widget.LinearLayout;

/** Janela "Giroscópio" (no menu do botão central): mira ou volante. */
final class GyroDialog {
    private static final int THEME = android.R.style.Theme_DeviceDefault_Dialog_Alert;

    static void show(MainActivity a) {
        Cfg c = a.cfg();
        AlertDialog.Builder b = new AlertDialog.Builder(a, THEME);
        Ui ui = new Ui(b);
        LinearLayout root = ui.col();
        Runnable apply = a::applyCfg;

        LinearLayout gyroBox = new LinearLayout(ui.c);
        gyroBox.setOrientation(LinearLayout.VERTICAL);
        Runnable[] renderGyro = new Runnable[1];
        Button mode = ui.button("Modo: " + Cfg.GYRO[c.gyro], () -> { });
        mode.setOnClickListener(v -> new AlertDialog.Builder(a, THEME).setTitle("Giroscópio")
                .setSingleChoiceItems(Cfg.GYRO, c.gyro, (d, i) -> {
                    if (i != 0 && i != 3 && !a.gyro().hasGyro()) a.toast("Este celular não tem giroscópio.");
                    c.gyro = i; apply.run(); mode.setText("Modo: " + Cfg.GYRO[i]); renderGyro[0].run(); d.dismiss();
                }).show());
        root.addView(mode);
        root.addView(gyroBox);
        renderGyro[0] = () -> {
            gyroBox.removeAllViews();
            if (c.gyro == 0) return;
            String[] when = { "Sempre", "Só segurando um botão marcado" };
            Button w = ui.button("Quando: " + when[c.gyroWhen], () -> { });
            w.setOnClickListener(v -> new AlertDialog.Builder(a, THEME).setTitle("Quando o giroscópio funciona")
                    .setSingleChoiceItems(when, c.gyroWhen, (d, i) -> {
                        c.gyroWhen = i; apply.run(); w.setText("Quando: " + when[i]); d.dismiss();
                    }).show());
            gyroBox.addView(w);
            if (c.gyroWhen == 1)
                gyroBox.addView(ui.note("Marque \"Liga o giroscópio enquanto segura\" na Função do botão (ex.: o botão de mirar)."));
            if (c.gyro == 3) {
                gyroBox.addView(ui.note("Incline o celular para os lados, como um volante: vira o analógico esquerdo."));
                gyroBox.addView(ui.slider("Inclinação para virar tudo", 10, 90, 1, c.wheelAngle, v -> v + "°",
                        v -> { c.wheelAngle = v; apply.run(); }));
                gyroBox.addView(ui.button("Definir a posição atual como reto", () -> {
                    a.gyro().zeroSteer(); apply.run(); a.toast("Pronto: esta posição agora é o volante reto.");
                }));
                gyroBox.addView(ui.toggle("Inverter o lado", c.invX, v -> { c.invX = v; apply.run(); }));
            } else {
                String[] hz = { "Girar o celular", "Inclinar como volante" };
                Button h = ui.button("Horizontal: " + hz[c.gyroHz], () -> { });
                h.setOnClickListener(v -> new AlertDialog.Builder(a, THEME).setTitle("Mirar para os lados")
                        .setSingleChoiceItems(hz, c.gyroHz, (d, i) -> {
                            c.gyroHz = i; apply.run(); h.setText("Horizontal: " + hz[i]); d.dismiss();
                        }).show());
                gyroBox.addView(h);
                gyroBox.addView(ui.slider("Sensibilidade", 10, 300, 5, Math.round(c.gyroSens * 100), v -> v + "%",
                        v -> { c.gyroSens = v / 100f; apply.run(); }));
                gyroBox.addView(ui.toggle("Inverter horizontal", c.invX, v -> { c.invX = v; apply.run(); }));
                gyroBox.addView(ui.toggle("Inverter vertical", c.invY, v -> { c.invY = v; apply.run(); }));
                gyroBox.addView(ui.note(c.gyro == 1
                        ? "Move o mouse: bom para jogos que usam mouse na câmera (a mira para na hora em que o celular para)."
                        : "Move o analógico direito: para jogos que só aceitam controle."));
            }
        };
        renderGyro[0].run();

        b.setTitle("Giroscópio")
                .setView(ui.scroll(root))
                .setPositiveButton("Fechar", null)
                .show();
    }
}
