package io.github.pocoto1303.controlebt;

import java.util.ArrayList;
import java.util.List;

/**
 * Funções que um botão pode mandar. Código em texto:
 * p:N = botão do controle (bit), d:N = direcional (bit), k:N = tecla (código HID),
 * m:N = botão do mouse (bit), w:1 / w:-1 = roda do mouse.
 */
final class Outs {
    static final String[][] PAD = {
            { "A", "p:" + Hid.A }, { "B", "p:" + Hid.B }, { "X", "p:" + Hid.X }, { "Y", "p:" + Hid.Y },
            { "LB", "p:" + Hid.LB }, { "RB", "p:" + Hid.RB }, { "LT", "p:" + Hid.LT }, { "RT", "p:" + Hid.RT },
            { "View", "p:" + Hid.VIEW }, { "Menu", "p:" + Hid.MENU }, { "Home", "p:" + Hid.HOME },
            { "LTS (clicar analógico esq.)", "p:" + Hid.L3 }, { "RTS (clicar analógico dir.)", "p:" + Hid.R3 },
            { "Direcional ↑", "d:" + Hid.UP }, { "Direcional →", "d:" + Hid.RIGHT },
            { "Direcional ↓", "d:" + Hid.DOWN }, { "Direcional ←", "d:" + Hid.LEFT },
    };
    static final String[][] MOUSE = {
            { "Clique esquerdo", "m:1" }, { "Clique direito", "m:2" }, { "Clique do meio", "m:4" },
            { "Roda para cima", "w:1" }, { "Roda para baixo", "w:-1" },
    };
    static final String[][] KEYS;

    static {
        List<String[]> k = new ArrayList<>();
        for (char c = 'A'; c <= 'Z'; c++) k.add(new String[] { String.valueOf(c), "k:" + Hid.letter(c) });
        for (char c = '1'; c <= '9'; c++) k.add(new String[] { String.valueOf(c), "k:" + Hid.digit(c) });
        k.add(new String[] { "0", "k:" + Hid.digit('0') });
        String[][] extra = {
                { "Espaço", "k:" + Hid.K_SPACE }, { "Enter", "k:" + Hid.K_ENTER }, { "Esc", "k:" + Hid.K_ESC },
                { "Tab", "k:" + Hid.K_TAB }, { "Apagar (Backspace)", "k:" + Hid.K_BACK },
                { "Shift", "k:225" }, { "Ctrl", "k:224" }, { "Alt", "k:226" },
                { "Seta ↑", "k:" + Hid.K_UP }, { "Seta ↓", "k:" + Hid.K_DOWN },
                { "Seta ←", "k:" + Hid.K_LEFT }, { "Seta →", "k:" + Hid.K_RIGHT },
        };
        for (String[] e : extra) k.add(e);
        for (int i = 1; i <= 12; i++) k.add(new String[] { "F" + i, "k:" + (0x39 + i) });
        KEYS = k.toArray(new String[0][]);
    }

    static boolean valid(String o) {
        return o != null && o.matches("^(p:\\d{1,2}|d:(1|2|4|8)|k:\\d{1,3}|m:(1|2|4)|w:-?1)$");
    }

    /** Nome curto para mostrar ao usuário. */
    static String name(String o) {
        for (String[][] list : new String[][][] { PAD, KEYS, MOUSE })
            for (String[] e : list) if (e[1].equals(o)) return (list == KEYS ? "Tecla " : "") + e[0];
        return o;
    }

    /** Texto curto para escrever num botão novo. */
    static String shortLabel(String o) {
        String n = name(o).replace("Tecla ", "");
        if (n.startsWith("LTS")) return "LTS";
        if (n.startsWith("RTS")) return "RTS";
        if (n.startsWith("Direcional ")) return n.substring(11);
        if (n.startsWith("Seta ")) return n.substring(5);
        if (n.equals("Clique esquerdo")) return "M1";
        if (n.equals("Clique direito")) return "M2";
        if (n.equals("Clique do meio")) return "M3";
        if (n.startsWith("Roda")) return n.endsWith("cima") ? "R↑" : "R↓";
        if (n.startsWith("Apagar")) return "⌫";
        return n.length() > 5 ? n.substring(0, 5) : n;
    }
}
