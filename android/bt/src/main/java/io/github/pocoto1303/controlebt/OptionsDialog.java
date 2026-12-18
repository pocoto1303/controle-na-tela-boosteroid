package io.github.pocoto1303.controlebt;

import android.app.AlertDialog;
import android.widget.Button;
import android.widget.LinearLayout;

/** Janela "Opções": vibração, aparência, LEDs, analógicos e importar/exportar. */
final class OptionsDialog {
    private static final int THEME = android.R.style.Theme_DeviceDefault_Dialog_Alert;

    static void show(MainActivity a) {
        Cfg c = a.cfg();
        AlertDialog.Builder b = new AlertDialog.Builder(a, THEME);
        Ui ui = new Ui(b);
        LinearLayout root = ui.col();
        Runnable apply = a::applyCfg;

        root.addView(ui.title("Toque"));
        root.addView(ui.slider("Vibração", 0, 100, 5, c.vibMs, v -> v == 0 ? "desligada" : v + " ms",
                v -> { c.vibMs = v; apply.run(); a.buzz(2); }));
        root.addView(ui.slider("Transparência dos botões", 20, 100, 5, Math.round(c.opacity * 100), v -> v + "%",
                v -> { c.opacity = v / 100f; apply.run(); }));
        root.addView(ui.toggle("Analógicos aparecem onde você toca", c.floating, v -> { c.floating = v; apply.run(); }));
        root.addView(ui.note("Desligado: os analógicos ficam fixos no lugar (dá para mover em Personalizar)."));

        root.addView(ui.title("LEDs"));
        Button theme = ui.button("Tema: " + Cfg.THEMES[c.theme], () -> { });
        theme.setOnClickListener(v -> new AlertDialog.Builder(a, THEME).setTitle("Tema dos LEDs")
                .setSingleChoiceItems(Cfg.THEMES, c.theme, (d, i) -> {
                    c.theme = i; apply.run(); theme.setText("Tema: " + Cfg.THEMES[i]); d.dismiss();
                }).show());
        root.addView(theme);
        root.addView(ui.toggle("LEDs andando nas linhas", c.ledAnim, v -> { c.ledAnim = v; apply.run(); }));

        root.addView(ui.note("O giroscópio fica no botão central (o do controle), junto com teclado, mouse e jogadores."));

        root.addView(ui.title("Configurações"));
        root.addView(ui.note("Leve o layout, os botões e as opções para outro celular, ou guarde uma cópia."));
        root.addView(ui.row(ui.button("Exportar arquivo", a::exportFile), ui.button("Importar arquivo", a::importFile)));
        root.addView(ui.row(ui.button("Copiar texto", a::copyConfig), ui.button("Colar texto", a::pasteConfig)));

        b.setTitle("Opções")
                .setView(ui.scroll(root))
                .setPositiveButton("Fechar", null)
                .show();
    }
}
