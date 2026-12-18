package io.github.pocoto1303.controlebt;

import android.app.Activity;
import android.app.AlertDialog;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** Janela "Função" de um botão: várias funções juntas, atraso e "só ao soltar" de cada uma. */
final class FuncDialog {
    private static final int THEME = android.R.style.Theme_DeviceDefault_Dialog_Alert;

    /** Escolher uma função: primeiro o tipo (controle, teclado, mouse), depois a função. */
    static void pick(Activity a, Consumer<String> done) {
        String[] kinds = { "Controle (botões do Xbox)", "Teclado", "Mouse" };
        new AlertDialog.Builder(a, THEME).setTitle("Tipo de função")
                .setItems(kinds, (d, k) -> {
                    String[][] list = k == 0 ? Outs.PAD : k == 1 ? Outs.KEYS : Outs.MOUSE;
                    String[] names = new String[list.length];
                    for (int i = 0; i < list.length; i++) names[i] = list[i][0];
                    new AlertDialog.Builder(a, THEME).setTitle(kinds[k])
                            .setItems(names, (d2, i) -> done.accept(list[i][1]))
                            .setNegativeButton("Voltar", (d2, w) -> pick(a, done))
                            .show();
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    /** Configura um botão. onSave é chamado depois de salvar. */
    static void show(Activity a, PadView.El e, Runnable onSave) {
        // cópia de trabalho: só vale ao tocar em Salvar
        List<PadView.Out> outs = new ArrayList<>();
        for (PadView.Out u : e.outs) outs.add(new PadView.Out(u.o, u.d, u.rel));
        boolean[] flags = { e.cam, e.gyro };
        int[] relMs = { e.relMs };

        AlertDialog.Builder b = new AlertDialog.Builder(a, THEME);
        Ui ui = new Ui(b);
        LinearLayout root = ui.col();
        EditText label = ui.edit(e.label, "vazio = automático", 6);
        LinearLayout list = new LinearLayout(ui.c);
        list.setOrientation(LinearLayout.VERTICAL);

        Runnable[] render = new Runnable[1];
        render[0] = () -> {
            list.removeAllViews();
            boolean anyRel = false;
            for (int i = 0; i < outs.size(); i++) {
                final int idx = i;
                PadView.Out u = outs.get(i);
                anyRel |= u.rel;
                LinearLayout card = ui.card();
                TextView name = ui.title((i == 0 ? "Principal: " : (i + 1) + "ª: ") + Outs.name(u.o));
                name.setPadding(0, ui.px(4), 0, 0);
                card.addView(name);
                card.addView(ui.row(
                        ui.button("Trocar", () -> pick(a, code -> { u.o = code; render[0].run(); })),
                        outs.size() > 1 ? ui.button("Remover", () -> { outs.remove(idx); render[0].run(); }) : new TextView(ui.c)));
                card.addView(ui.slider("Atraso", 0, 1000, 10, u.d, v -> v + " ms", v -> u.d = v));
                card.addView(ui.toggle("Só ao soltar", u.rel, v -> { u.rel = v; render[0].run(); }));
                list.addView(card);
            }
            if (outs.size() < 8)
                list.addView(ui.button("+ Adicionar função (apertar junto)", () ->
                        pick(a, code -> { outs.add(new PadView.Out(code, 0, false)); render[0].run(); })));
            if (anyRel) {
                list.addView(ui.slider("Duração do toque ao soltar", 20, 1000, 10, relMs[0], v -> v + " ms", v -> relMs[0] = v));
                list.addView(ui.note("\"Só ao soltar\": nada acontece enquanto o dedo está no botão; quando você solta, a função dá um toque com essa duração. O atraso conta a partir de quando você solta."));
            }
        };

        if (e.kind == PadView.El.ROUND) {
            root.addView(ui.title("Texto no botão"));
            root.addView(label);
        }
        root.addView(ui.title("Funções"));
        root.addView(ui.note("Todas são apertadas juntas, cada uma depois do seu atraso. Ex.: LB e RB juntos, ou X e, 100 ms depois, A."));
        root.addView(list);
        render[0].run();
        root.addView(ui.title("Extras"));
        root.addView(ui.toggle("Mover a câmera enquanto segura", flags[0], v -> flags[0] = v));
        root.addView(ui.note("Com o dedo no botão, arrastar move a câmera como mouse (usa a sensibilidade da área de câmera que estiver embaixo do botão)."));
        root.addView(ui.toggle("Liga o giroscópio enquanto segura", flags[1], v -> flags[1] = v));
        root.addView(ui.note("Vale quando o giroscópio está em \"Só segurando um botão marcado\" (Opções)."));

        b.setTitle("Função do botão")
                .setView(ui.scroll(root))
                .setPositiveButton("Salvar", (d, w) -> {
                    e.outs.clear();
                    e.outs.addAll(outs);
                    if (e.kind == PadView.El.ROUND) e.label = label.getText().toString().trim();
                    e.cam = flags[0];
                    e.gyro = flags[1];
                    e.relMs = relMs[0];
                    onSave.run();
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    /** Ajustes de uma área de câmera. */
    static void area(Activity a, PadView.El e, Runnable onSave) {
        float[] sens = { e.sens };
        AlertDialog.Builder b = new AlertDialog.Builder(a, THEME);
        Ui ui = new Ui(b);
        LinearLayout root = ui.col();
        root.addView(ui.note("Deslizar o dedo dentro desta área move a câmera como um mouse: o movimento é exato e para na hora em que o dedo para. Funciona nos jogos que usam mouse para a câmera."));
        root.addView(ui.slider("Sensibilidade", 10, 500, 5, Math.round(e.sens * 100), v -> v + "%", v -> sens[0] = v / 100f));
        root.addView(ui.note("Para mudar o tamanho, use a pinça com dois dedos: abrir na horizontal deixa mais larga, na vertical mais alta."));
        b.setTitle("Área de câmera")
                .setView(ui.scroll(root))
                .setPositiveButton("Salvar", (d, w) -> { e.sens = sens[0]; onSave.run(); })
                .setNegativeButton("Cancelar", null)
                .show();
    }
}
