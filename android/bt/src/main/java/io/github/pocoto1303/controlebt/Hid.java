package io.github.pocoto1303.controlebt;

import java.util.Arrays;

/**
 * Estado do controle e o formato em que ele vai pelo Bluetooth (HID, o mesmo padrão dos
 * controles Bluetooth genéricos). A TV vê um "Game Pad" com 15 botões, direcional (hat),
 * dois analógicos (X/Y e Z/Rz) e dois gatilhos (freio/acelerador), que o Android mapeia
 * para os botões e eixos de controle padrão.
 */
final class Hid {
    static final int REPORT_ID = 1;

    // Ordem dos botões: o Linux/Android numera os botões de "Game Pad" como
    // A, B, C, X, Y, Z, L1, R1, L2, R2, Select, Start, Mode, L3, R3.
    static final int A = 0, B = 1, X = 3, Y = 4, LB = 6, RB = 7, LT = 8, RT = 9,
            VIEW = 10, MENU = 11, HOME = 12, L3 = 13, R3 = 14;

    // direcional: bits de cada direção (para montar o valor do hat)
    static final int UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;

    static final byte[] DESCRIPTOR = bytes(
            0x05, 0x01,        // Usage Page (Generic Desktop)
            0x09, 0x05,        // Usage (Game Pad)
            0xA1, 0x01,        // Collection (Application)
            0x85, REPORT_ID,   //   Report ID
            // 16 botões (1 bit cada)
            0x05, 0x09, 0x19, 0x01, 0x29, 0x10, 0x15, 0x00, 0x25, 0x01,
            0x75, 0x01, 0x95, 0x10, 0x81, 0x02,
            // analógicos: X, Y (esquerdo), Z, Rz (direito), -127..127
            0x05, 0x01, 0x09, 0x30, 0x09, 0x31, 0x09, 0x32, 0x09, 0x35,
            0x15, 0x81, 0x25, 0x7F, 0x75, 0x08, 0x95, 0x04, 0x81, 0x02,
            // gatilhos: freio (LT) e acelerador (RT), 0..255
            0x05, 0x02, 0x09, 0xC5, 0x09, 0xC4, 0x15, 0x00, 0x26, 0xFF, 0x00,
            0x75, 0x08, 0x95, 0x02, 0x81, 0x02,
            // direcional (hat): 0..7, 8 = solto
            0x05, 0x01, 0x09, 0x39, 0x15, 0x00, 0x25, 0x07, 0x35, 0x00, 0x46, 0x3B, 0x01,
            0x65, 0x14, 0x75, 0x04, 0x95, 0x01, 0x81, 0x42,
            // 4 bits de enchimento
            0x75, 0x04, 0x95, 0x01, 0x81, 0x03,
            0xC0               // End Collection
    );

    int buttons;            // bits dos botões
    int dpad;               // bits UP/RIGHT/DOWN/LEFT
    float lx, ly, rx, ry;   // -1..1 (y positivo = para baixo)

    void clear() { buttons = 0; dpad = 0; lx = ly = rx = ry = 0; }

    /** Relatório de 9 bytes (sem o Report ID, que vai à parte no sendReport). */
    byte[] report() {
        byte[] r = new byte[9];
        r[0] = (byte) (buttons & 0xFF);
        r[1] = (byte) ((buttons >> 8) & 0xFF);
        r[2] = axis(lx);
        r[3] = axis(ly);
        r[4] = axis(rx);
        r[5] = axis(ry);
        r[6] = (byte) ((buttons & (1 << LT)) != 0 ? 0xFF : 0);
        r[7] = (byte) ((buttons & (1 << RT)) != 0 ? 0xFF : 0);
        r[8] = (byte) (hat(dpad) & 0x0F);
        return r;
    }

    static byte axis(float v) {
        if (v > 1) v = 1; else if (v < -1) v = -1;
        return (byte) Math.round(v * 127);
    }

    /** 0 = cima, 1 = cima-direita, ... 7 = cima-esquerda, 8 = solto. */
    static int hat(int d) {
        boolean u = (d & UP) != 0, r = (d & RIGHT) != 0, dn = (d & DOWN) != 0, l = (d & LEFT) != 0;
        if (u && dn) { u = false; dn = false; }
        if (l && r) { l = false; r = false; }
        if (u) return r ? 1 : l ? 7 : 0;
        if (dn) return r ? 3 : l ? 5 : 4;
        if (r) return 2;
        if (l) return 6;
        return 8;
    }

    static boolean same(byte[] a, byte[] b) { return a != null && Arrays.equals(a, b); }

    private static byte[] bytes(int... v) {
        byte[] b = new byte[v.length];
        for (int i = 0; i < v.length; i++) b[i] = (byte) v[i];
        return b;
    }
}
