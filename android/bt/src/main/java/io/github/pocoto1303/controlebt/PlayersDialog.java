package io.github.pocoto1303.controlebt;

import android.app.AlertDialog;
import android.widget.LinearLayout;

/**
 * Janela "Jogadores" (no menu do botão central): jogar com amigos.
 * Cada celular é um controle Bluetooth separado; a TV numera os controles na ordem em que conectam.
 */
final class PlayersDialog {
    private static final int THEME = android.R.style.Theme_DeviceDefault_Dialog_Alert;

    static void show(MainActivity a) {
        AlertDialog.Builder b = new AlertDialog.Builder(a, THEME);
        Ui ui = new Ui(b);
        LinearLayout root = ui.col();
        String host = a.hostName();
        root.addView(ui.title(host != null ? "Este celular está conectado a " + host : "Este celular ainda não está conectado"));
        root.addView(ui.title("Como jogar com amigos"));
        root.addView(ui.note("Cada amigo instala este app no próprio celular e pareia com a mesma TV (aba ⌃ embaixo › Ficar visível). "
                + "Cada celular vira um controle separado, como se fossem vários controles sem fio. "
                + "A maioria das TVs com Android aceita uns 4 controles ao mesmo tempo."));
        root.addView(ui.title("Quem é o jogador 1, 2, 3…"));
        root.addView(ui.note("A TV numera os controles na ordem em que eles conectam. Para escolher a ordem: "
                + "todos tocam em \"Desconectar\"; depois, um de cada vez, na ordem desejada, tocam em \"Conectar de novo\" "
                + "(esperem o anterior aparecer como conectado). O primeiro a conectar é o jogador 1."));
        root.addView(ui.row(
                ui.button("Desconectar", a::disconnectNow),
                ui.button("Conectar de novo", a::reconnectNow)));
        root.addView(ui.note("Dica: o nome que aparece na TV é o nome Bluetooth de cada celular. Para ficar fácil saber quem é quem, "
                + "dá para trocar esse nome nas configurações de Bluetooth do celular (ex.: \"Jogador 2\")."));
        root.addView(ui.button("Abrir o Bluetooth do celular", a::openBtSettingsNow));
        root.addView(ui.note("Se o jogo só reconhecer um controle, pode ser limitação do app do Boosteroid na TV com vários controles."));
        b.setTitle("Jogadores")
                .setView(ui.scroll(root))
                .setPositiveButton("Fechar", null)
                .show();
    }
}
