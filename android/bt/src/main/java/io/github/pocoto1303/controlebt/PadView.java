package io.github.pocoto1303.controlebt;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.CornerPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.SweepGradient;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.util.SparseArray;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Tela do controle: desenha o controle (botões pretos brilhantes, gatilhos, direcional metálico,
 * analógicos que aparecem onde o dedo encosta, LEDs), lê os toques e tem os modos teclado,
 * mouse e edição (mover e redimensionar).
 */
final class PadView extends View {

    /** Um controle na tela. Posição em fração da tela; tamanho em fração da altura. */
    static final class El {
        static final int ROUND = 0, TRIG = 1, DPAD = 2, STICK = 3, MENU = 4;
        final String id, label;
        final int kind, bit;
        final float aspect;          // gatilhos: largura / altura
        final float dx, dy, ds;
        float x, y, s;
        boolean hidden;

        El(String id, int kind, String label, int bit, float x, float y, float s, float aspect) {
            this.id = id; this.kind = kind; this.label = label; this.bit = bit; this.aspect = aspect;
            dx = x; dy = y; ds = s;
            reset();
        }

        void reset() { x = dx; y = dy; s = ds; hidden = false; }
    }

    /** Um dedo na tela e o que ele está fazendo. */
    private static final class T {
        static final int EL = 0, STICK = 1, KEY = 2, PAD = 3, MBTN = 4, SCROLL = 5, TAB = 6, MENU = 7;
        final int what;
        El e;
        float ox, oy, cx, cy, lx, ly, vx, vy, acc;
        int dir, key, bit;
        long t0;
        boolean moved;

        T(int what) { this.what = what; }
    }

    interface Host {
        void onPad(Hid state);
        void onKeyboard(int mods, int[] keys);
        void onMouse(int buttons, int dx, int dy, int wheel);
        void onConnect();            // tocou na aba de baixo
        void onOptions();            // opções (no modo de edição)
        void onEditChanged();
        void onEditDone();
        void onResetAsk();
        void buzz(int strength);     // vibração (1 = leve, 2 = normal)
    }

    static final int PLAY = 0, EDIT = 1, KEYS = 2, MOUSE = 3;

    // cores
    private static final int PURPLE = 0xFFB51EE6, PINK = 0xFFFF1F6B, VIOLET = 0xFF7A1FD6;

    final List<El> els = new ArrayList<>();
    private final SparseArray<T> touches = new SparseArray<>();
    private final Hid hid = new Hid();
    private final Host host;
    private final float dp;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG),
            text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path(), seg = new Path();
    private final RectF rf = new RectF();
    private final Map<String, Object[]> cache = new HashMap<>();
    private final Typeface bold = Typeface.create("sans-serif", Typeface.BOLD);
    private final Typeface regular = Typeface.create("sans-serif", Typeface.NORMAL);

    // opções
    float opacity = 1f;
    boolean floating = true;   // analógicos aparecem onde o dedo encosta
    boolean leds = true;       // LEDs andando nas linhas
    int status = 0;            // 0 = desconectado, 1 = pronto, 2 = conectado
    String statusText = "";

    private int mode = PLAY;
    private boolean menuOpen;
    private El sel, ls, rs, menuEl;
    private int dragId = -1;
    private float offX, offY, pinchD0, pinchS0;
    private boolean pinch;
    private final RectF[] bar = new RectF[6];
    private static final String[] BAR = { "Concluir", "−", "+", "Ocultar", "Opções", "Restaurar" };

    // LEDs
    private final Path notch = new Path(), ledNotch = new Path(), ledL = new Path(), ledR = new Path();
    private final PathMeasure pm = new PathMeasure();
    private final long t0 = SystemClock.uptimeMillis();

    // teclado
    private static final class Key { final String label; final int code, mod; final RectF r = new RectF();
        Key(String l, int c, int m) { label = l; code = c; mod = m; } }
    private final List<Key> keys = new ArrayList<>();
    private final RectF kbPanel = new RectF(), closeBtn = new RectF();
    private int mouseBtns;
    private final RectF mLeft = new RectF(), mRight = new RectF(), mScroll = new RectF();

    PadView(Context c, Host host) {
        super(c);
        this.host = host;
        dp = c.getResources().getDisplayMetrics().density;
        for (int i = 0; i < bar.length; i++) bar[i] = new RectF();
        text.setTextAlign(Paint.Align.CENTER);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
        fill.setStyle(Paint.Style.FILL);
        // layout padrão, medido nas prints do app oficial (x, y: fração da tela; tamanho: fração da altura)
        add(new El("lt", El.TRIG, "LT", Hid.LT, .0575f, .192f, .171f, .95f));
        add(new El("lb", El.TRIG, "LB", Hid.LB, .052f, .426f, .204f, .68f));
        add(new El("rt", El.TRIG, "RT", Hid.RT, .9425f, .192f, .171f, .95f));
        add(new El("rb", El.TRIG, "RB", Hid.RB, .948f, .426f, .204f, .68f));
        add(new El("dpad", El.DPAD, "", 0, .183f, .306f, .338f, 1));
        add(new El("view", El.ROUND, "", Hid.VIEW, .3125f, .305f, .106f, 1));
        add(menuEl = new El("menu", El.MENU, "", 0, .502f, .366f, .153f, 1));
        add(new El("start", El.ROUND, "", Hid.MENU, .6925f, .305f, .106f, 1));
        add(new El("y", El.ROUND, "Y", Hid.Y, .824f, .185f, .134f, 1));
        add(new El("x", El.ROUND, "X", Hid.X, .773f, .296f, .134f, 1));
        add(new El("b", El.ROUND, "B", Hid.B, .874f, .296f, .134f, 1));
        add(new El("a", El.ROUND, "A", Hid.A, .824f, .41f, .134f, 1));
        add(new El("l3", El.ROUND, "LTS", Hid.L3, .4367f, .896f, .139f, 1));
        add(new El("r3", El.ROUND, "RTS", Hid.R3, .563f, .896f, .139f, 1));
        add(ls = new El("ls", El.STICK, "", 0, .25f, .78f, .315f, 1));
        add(rs = new El("rs", El.STICK, "", 0, .75f, .78f, .315f, 1));
    }

    private void add(El e) { els.add(e); }

    // ---------- layout salvo ----------

    String toJson() {
        JSONArray a = new JSONArray();
        try {
            for (El e : els) {
                JSONObject o = new JSONObject();
                o.put("id", e.id); o.put("x", e.x); o.put("y", e.y); o.put("s", e.s); o.put("h", e.hidden);
                a.put(o);
            }
        } catch (Exception ignored) { }
        return a.toString();
    }

    void fromJson(String s) {
        if (s == null) return;
        try {
            JSONArray a = new JSONArray(s);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                for (El e : els) if (e.id.equals(o.optString("id"))) {
                    e.x = clamp((float) o.optDouble("x", e.dx), 0, 1);
                    e.y = clamp((float) o.optDouble("y", e.dy), 0, 1);
                    e.s = clamp((float) o.optDouble("s", e.ds), .06f, .8f);
                    e.hidden = o.optBoolean("h", false) && e.kind != El.MENU;
                }
            }
        } catch (Exception ignored) { }
        invalidate();
    }

    void resetLayout() { for (El e : els) e.reset(); sel = null; invalidate(); host.onEditChanged(); }

    void setMode(int m) {
        mode = m; menuOpen = false; sel = null; dragId = -1; pinch = false;
        touches.clear(); mouseBtns = 0;
        changed(); host.onKeyboard(0, new int[0]); host.onMouse(0, 0, 0, 0);
    }

    int mode() { return mode; }

    void releaseAll() {
        touches.clear(); mouseBtns = 0; changed();
        host.onKeyboard(0, new int[0]); host.onMouse(0, 0, 0, 0);
    }

    /** Só para os prints de teste: aperta A, RT, direcional para baixo e o analógico direito. */
    void demo() {
        T a = new T(T.EL); a.e = find("a"); touches.put(901, a);
        T rt = new T(T.EL); rt.e = find("rt"); touches.put(902, rt);
        T d = new T(T.EL); d.e = find("dpad"); d.dir = Hid.DOWN; touches.put(903, d);
        T s = new T(T.STICK); s.e = rs; s.cx = .756f * W(); s.cy = .833f * H();
        s.vx = .86f; s.vy = -.52f; s.ox = s.cx; s.oy = s.cy;
        touches.put(904, s);
        changed();
    }

    private El find(String id) { for (El e : els) if (e.id.equals(id)) return e; return null; }

    // ---------- geometria ----------

    private float W() { return getWidth(); }
    private float H() { return getHeight(); }
    private float cx(El e) { return e.x * W(); }
    private float cy(El e) { return e.y * H(); }
    private float rad(El e) { return e.s * H() / 2; }
    private float stickR(El e) { return e.s * H() * .38f; }    // anel do analógico quando aparece

    private float hitScore(El e, float x, float y) {
        float dx = x - cx(e), dy = y - cy(e);
        if (e.kind == El.TRIG) {
            float hw = e.s * H() * e.aspect / 2 * 1.15f, hh = e.s * H() / 2 * 1.12f;
            if (Math.abs(dx) > hw || Math.abs(dy) > hh) return -1;
            return Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
        }
        float r = rad(e) * (e.kind == El.DPAD ? 1.05f : 1.15f);
        float d = (float) Math.hypot(dx, dy) / r;
        return d <= 1 ? d : -1;
    }

    /** Controle embaixo do dedo (sem os analógicos, que usam a área da tela). */
    private El hit(float x, float y, boolean withHidden, boolean withSticks) {
        El best = null; float bs = 9;
        for (El e : els) {
            if (e.hidden && !withHidden) continue;
            if (e.kind == El.STICK && !withSticks) continue;
            float s = hitScore(e, x, y);
            if (s >= 0 && s < bs) { bs = s; best = e; }
        }
        return best;
    }

    private void tabRect(RectF r) {
        float w = .096f * H(), top = .838f * H();
        r.set(W() / 2 - w / 2, top, W() / 2 + w / 2, H() + 20 * dp);
    }

    /** Itens do menu do botão central: 0 = personalizar, 1 = teclado, 2 = mouse. */
    private static final float[] MENU_ANG = { 165, 118, 62 };

    private float menuItemX(int i) { return cx(menuEl) + (float) Math.cos(Math.toRadians(MENU_ANG[i])) * rad(menuEl) * 1.95f; }
    private float menuItemY(int i) { return cy(menuEl) + (float) Math.sin(Math.toRadians(MENU_ANG[i])) * rad(menuEl) * 1.95f; }

    @Override
    protected void onSizeChanged(int w, int h, int ow, int oh) {
        cache.clear();
        float W = w, H = h;
        notch.reset();
        notch.moveTo(.330f * W, -2);
        notch.lineTo(.346f * W, .023f * H);
        notch.cubicTo(.37f * W, .085f * H, .385f * W, .167f * H, .425f * W, .167f * H);
        notch.lineTo(.575f * W, .167f * H);
        notch.cubicTo(.615f * W, .167f * H, .63f * W, .085f * H, .654f * W, .023f * H);
        notch.lineTo(.670f * W, -2);
        notch.close();
        ledNotch.reset();
        ledNotch.moveTo(.346f * W, .023f * H);
        ledNotch.cubicTo(.37f * W, .085f * H, .385f * W, .167f * H, .425f * W, .167f * H);
        ledNotch.lineTo(.575f * W, .167f * H);
        ledNotch.cubicTo(.615f * W, .167f * H, .63f * W, .085f * H, .654f * W, .023f * H);
        ledL.reset(); ledL.moveTo(0, .875f * H); ledL.lineTo(.102f * W, .983f * H);
        ledR.reset(); ledR.moveTo(W, .875f * H); ledR.lineTo(.898f * W, .983f * H);
        layoutKeys();
    }

    // ---------- toques ----------

    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        if (mode == EDIT) { editTouch(ev); return true; }
        int a = ev.getActionMasked();
        switch (a) {
            case MotionEvent.ACTION_DOWN:
            case MotionEvent.ACTION_POINTER_DOWN: {
                int i = ev.getActionIndex();
                down(ev.getPointerId(i), ev.getX(i), ev.getY(i));
                break;
            }
            case MotionEvent.ACTION_MOVE: {
                boolean any = false;
                for (int i = 0; i < ev.getPointerCount(); i++) {
                    T t = touches.get(ev.getPointerId(i));
                    if (t != null && move(t, ev.getX(i), ev.getY(i))) any = true;
                }
                if (any) changed();
                break;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_POINTER_UP: {
                int i = ev.getActionIndex(), id = ev.getPointerId(i);
                T t = touches.get(id);
                if (t != null) { touches.remove(id); up(t, ev.getX(i), ev.getY(i)); changed(); }
                break;
            }
            case MotionEvent.ACTION_CANCEL:
                releaseAll();
                break;
        }
        return true;
    }

    private void down(int id, float x, float y) {
        if (mode == KEYS) { keyDown(id, x, y); return; }
        if (mode == MOUSE) { mouseDown(id, x, y); return; }
        // menu do botão central aberto: escolhe um item ou fecha
        if (menuOpen) {
            for (int i = 0; i < 3; i++)
                if (Math.hypot(x - menuItemX(i), y - menuItemY(i)) < rad(menuEl) * .75f) {
                    menuOpen = false; host.buzz(2);
                    if (i == 0) setMode(EDIT); else if (i == 1) setMode(KEYS); else setMode(MOUSE);
                    invalidate(); return;
                }
            menuOpen = false; host.buzz(1); invalidate();
            if (hitScore(menuEl, x, y) >= 0) return;
        }
        El e = hit(x, y, false, false);
        if (e != null && e.kind == El.MENU) { touches.put(id, new T(T.MENU)); host.buzz(2); invalidate(); return; }
        if (e != null) {
            T t = new T(T.EL); t.e = e; t.ox = x; t.oy = y;
            touches.put(id, t);
            move(t, x, y);
            host.buzz(2);
            changed();
            return;
        }
        tabRect(rf);
        if (rf.contains(x, y)) { touches.put(id, new T(T.TAB)); return; }
        // analógico: lado da tela
        El st = x < W() / 2 ? ls : rs;
        if (st.hidden || stickBusy(st)) return;
        T t = new T(T.STICK); t.e = st; t.ox = x; t.oy = y;
        if (floating) {
            float R = stickR(st);
            t.cx = clamp(x, R, W() - R); t.cy = clamp(y, R, H() - R);
        } else {
            if (Math.hypot(x - cx(st), y - cy(st)) > rad(st) * 1.25f) return;
            t.cx = cx(st); t.cy = cy(st);
        }
        touches.put(id, t);
        host.buzz(1);
        changed();
    }

    private boolean stickBusy(El st) {
        for (int i = 0; i < touches.size(); i++) if (touches.valueAt(i).what == T.STICK && touches.valueAt(i).e == st) return true;
        return false;
    }

    private boolean move(T t, float x, float y) {
        switch (t.what) {
            case T.STICK: {
                // a bolinha acompanha o dedo a partir de onde ele encostou
                float range = stickR(t.e) * .82f;
                float vx = (x - t.ox) / range, vy = (y - t.oy) / range, m = (float) Math.hypot(vx, vy);
                if (m > 1) { vx /= m; vy /= m; }
                t.vx = vx; t.vy = vy;
                return true;
            }
            case T.EL:
                if (t.e.kind != El.DPAD) return false;
                float dx = x - cx(t.e), dy = y - cy(t.e), d = (float) Math.hypot(dx, dy);
                int dir = 0;
                if (d > rad(t.e) * .15f) {
                    float nx = dx / d, ny = dy / d;
                    if (ny < -.38f) dir |= Hid.UP;
                    if (ny > .38f) dir |= Hid.DOWN;
                    if (nx < -.38f) dir |= Hid.LEFT;
                    if (nx > .38f) dir |= Hid.RIGHT;
                }
                if ((dir & ~t.dir) != 0) host.buzz(2);
                boolean ch = dir != t.dir;
                t.dir = dir;
                return ch;
            case T.PAD: {
                float mx = (x - t.lx) / dp * 1.6f, my = (y - t.ly) / dp * 1.6f;
                t.lx = x; t.ly = y;
                if (Math.hypot(x - t.ox, y - t.oy) > 8 * dp) t.moved = true;
                t.vx += mx; t.vy += my;
                int ix = (int) t.vx, iy = (int) t.vy;
                t.vx -= ix; t.vy -= iy;
                if (ix != 0 || iy != 0) host.onMouse(mouseBtns, ix, iy, 0);
                return false;
            }
            case T.SCROLL: {
                t.acc += (t.ly - y);
                t.ly = y;
                float step = 22 * dp;
                while (Math.abs(t.acc) >= step) {
                    int w = t.acc > 0 ? 1 : -1;
                    host.onMouse(mouseBtns, 0, 0, w);
                    t.acc -= w * step;
                    host.buzz(1);
                }
                return false;
            }
        }
        return false;
    }

    private void up(T t, float x, float y) {
        switch (t.what) {
            case T.MENU:
                if (hitScore(menuEl, x, y) >= 0) menuOpen = true;
                invalidate();
                break;
            case T.TAB:
                tabRect(rf);
                if (rf.contains(x, y)) host.onConnect();
                break;
            case T.KEY:
                sendKeys();
                break;
            case T.MBTN:
                mouseBtns &= ~t.bit;
                host.onMouse(mouseBtns, 0, 0, 0);
                break;
            case T.PAD:
                // toque rápido sem arrastar = clique
                if (!t.moved && SystemClock.uptimeMillis() - t.t0 < 250) {
                    host.onMouse(mouseBtns | 1, 0, 0, 0);
                    postDelayed(() -> host.onMouse(mouseBtns, 0, 0, 0), 35);
                    host.buzz(1);
                }
                break;
        }
    }

    private void changed() {
        hid.clear();
        for (int i = 0; i < touches.size(); i++) {
            T t = touches.valueAt(i);
            if (t.what == T.EL) {
                if (t.e.kind == El.DPAD) hid.dpad |= t.dir;
                else hid.buttons |= 1 << t.e.bit;
            } else if (t.what == T.STICK) {
                if (t.e == ls) { hid.lx = t.vx; hid.ly = t.vy; } else { hid.rx = t.vx; hid.ry = t.vy; }
            }
        }
        host.onPad(hid);
        invalidate();
    }

    // ---------- teclado ----------

    private void layoutKeys() {
        keys.clear();
        float W = W(), H = H();
        if (W == 0) return;
        kbPanel.set(W * .02f, H * .27f, W * .98f, H - 6 * dp);
        float top = kbPanel.top + 50 * dp, rowH = (kbPanel.bottom - top - 8 * dp) / 5f;
        float unit = (kbPanel.width() - 24 * dp) / 13f;
        closeBtn.set(kbPanel.right - 52 * dp, kbPanel.top + 6 * dp, kbPanel.right - 8 * dp, kbPanel.top + 44 * dp);
        Object[][][] rows = {
                { { "Esc", Hid.K_ESC, 0, 1f }, { "1" }, { "2" }, { "3" }, { "4" }, { "5" }, { "6" }, { "7" }, { "8" }, { "9" }, { "0" }, { "⌫", Hid.K_BACK, 0, 1.6f } },
                { { "Tab", Hid.K_TAB, 0, 1.5f }, { "Q" }, { "W" }, { "E" }, { "R" }, { "T" }, { "Y" }, { "U" }, { "I" }, { "O" }, { "P" } },
                { { "A" }, { "S" }, { "D" }, { "F" }, { "G" }, { "H" }, { "J" }, { "K" }, { "L" }, { "Enter", Hid.K_ENTER, 0, 2f } },
                { { "Shift", 0, Hid.M_SHIFT, 1.8f }, { "Z" }, { "X" }, { "C" }, { "V" }, { "B" }, { "N" }, { "M" }, { ",", Hid.K_COMMA, 0, 1f }, { ".", Hid.K_DOT, 0, 1f }, { "↑", Hid.K_UP, 0, 1f } },
                { { "Ctrl", 0, Hid.M_CTRL, 1.5f }, { "Alt", 0, Hid.M_ALT, 1.5f }, { "Espaço", Hid.K_SPACE, 0, 5.5f }, { "←", Hid.K_LEFT, 0, 1f }, { "↓", Hid.K_DOWN, 0, 1f }, { "→", Hid.K_RIGHT, 0, 1f } },
        };
        for (int r = 0; r < rows.length; r++) {
            float total = 0;
            for (Object[] k : rows[r]) total += k.length > 3 ? (float) k[3] : 1f;
            float x = kbPanel.centerX() - total * unit / 2, y = top + r * rowH;
            for (Object[] k : rows[r]) {
                String l = (String) k[0];
                float w = k.length > 3 ? (float) k[3] : 1f;
                int code = k.length > 1 ? (int) k[1] : Character.isDigit(l.charAt(0)) ? Hid.digit(l.charAt(0)) : Hid.letter(l.charAt(0));
                int mod = k.length > 2 ? (int) k[2] : 0;
                Key key = new Key(l, code, mod);
                key.r.set(x + 3 * dp, y + 3 * dp, x + w * unit - 3 * dp, y + rowH - 3 * dp);
                keys.add(key);
                x += w * unit;
            }
        }
    }

    private void keyDown(int id, float x, float y) {
        if (closeBtn.contains(x, y)) { host.buzz(1); setMode(PLAY); return; }
        for (int i = 0; i < keys.size(); i++) if (keys.get(i).r.contains(x, y)) {
            T t = new T(T.KEY); t.key = i;
            touches.put(id, t);
            host.buzz(2);
            sendKeys();
            invalidate();
            return;
        }
    }

    private void sendKeys() {
        int mods = 0;
        List<Integer> codes = new ArrayList<>();
        for (int i = 0; i < touches.size(); i++) {
            T t = touches.valueAt(i);
            if (t.what != T.KEY) continue;
            Key k = keys.get(t.key);
            mods |= k.mod;
            if (k.code != 0 && !codes.contains(k.code)) codes.add(k.code);
        }
        int[] a = new int[codes.size()];
        for (int i = 0; i < a.length; i++) a[i] = codes.get(i);
        host.onKeyboard(mods, a);
        invalidate();
    }

    private boolean keyDownNow(int i) {
        for (int j = 0; j < touches.size(); j++) if (touches.valueAt(j).what == T.KEY && touches.valueAt(j).key == i) return true;
        return false;
    }

    // ---------- mouse ----------

    private void layoutMouse() {
        float W = W(), H = H();
        mLeft.set(W * .03f, H * .70f, W * .40f, H * .96f);
        mRight.set(W * .60f, H * .70f, W * .87f, H * .96f);
        mScroll.set(W * .90f, H * .20f, W * .975f, H * .96f);
        closeBtn.set(W - 60 * dp, 10 * dp, W - 12 * dp, 54 * dp);
    }

    private void mouseDown(int id, float x, float y) {
        layoutMouse();
        if (closeBtn.contains(x, y)) { host.buzz(1); setMode(PLAY); return; }
        if (mLeft.contains(x, y) || mRight.contains(x, y)) {
            T t = new T(T.MBTN); t.bit = mLeft.contains(x, y) ? 1 : 2;
            mouseBtns |= t.bit;
            touches.put(id, t);
            host.onMouse(mouseBtns, 0, 0, 0);
            host.buzz(2);
            invalidate();
            return;
        }
        if (mScroll.contains(x, y)) { T t = new T(T.SCROLL); t.ly = y; touches.put(id, t); invalidate(); return; }
        T t = new T(T.PAD); t.ox = t.lx = x; t.oy = t.ly = y; t.t0 = SystemClock.uptimeMillis();
        touches.put(id, t);
    }

    // ---------- modo de edição ----------

    private void editTouch(MotionEvent ev) {
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: {
                float x = ev.getX(), y = ev.getY();
                for (int i = 0; i < bar.length; i++) if (bar[i].contains(x, y)) { barAction(i); return; }
                sel = hit(x, y, true, true);
                if (sel != null) { dragId = ev.getPointerId(0); offX = x - cx(sel); offY = y - cy(sel); host.buzz(1); }
                pinch = false;
                invalidate();
                break;
            }
            case MotionEvent.ACTION_POINTER_DOWN:
                if (sel != null && ev.getPointerCount() == 2) {
                    pinch = true; dragId = -1;
                    pinchD0 = dist(ev); pinchS0 = sel.s;
                }
                break;
            case MotionEvent.ACTION_MOVE:
                if (sel == null) break;
                if (pinch && ev.getPointerCount() >= 2) {
                    float d = dist(ev);
                    if (pinchD0 > 10) sel.s = clamp(pinchS0 * d / pinchD0, .06f, .8f);
                    invalidate();
                } else if (dragId != -1) {
                    int i = ev.findPointerIndex(dragId);
                    if (i < 0) break;
                    sel.x = clamp((ev.getX(i) - offX) / W(), 0, 1);
                    sel.y = clamp((ev.getY(i) - offY) / H(), 0, 1);
                    invalidate();
                }
                break;
            case MotionEvent.ACTION_POINTER_UP:
                if (pinch) { pinch = false; host.onEditChanged(); }
                if (ev.getPointerId(ev.getActionIndex()) == dragId) dragId = -1;
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (sel != null) host.onEditChanged();
                dragId = -1; pinch = false;
                break;
        }
    }

    private static float dist(MotionEvent ev) {
        return (float) Math.hypot(ev.getX(0) - ev.getX(1), ev.getY(0) - ev.getY(1));
    }

    private void barAction(int i) {
        host.buzz(1);
        switch (i) {
            case 0: mode = PLAY; sel = null; cache.clear(); host.onEditDone(); break;
            case 1: if (sel != null) { sel.s = clamp(sel.s / 1.1f, .06f, .8f); host.onEditChanged(); } break;
            case 2: if (sel != null) { sel.s = clamp(sel.s * 1.1f, .06f, .8f); host.onEditChanged(); } break;
            case 3: if (sel != null && sel.kind != El.MENU) { sel.hidden = !sel.hidden; host.onEditChanged(); } break;
            case 4: host.onOptions(); break;
            case 5: host.onResetAsk(); break;
        }
        invalidate();
    }

    // ---------- desenho ----------

    private Shader sh(String key, float size, Supplier<Shader> make) {
        String k = key + "@" + size;
        Object[] o = cache.get(k);
        if (o != null) return (Shader) o[1];
        if (cache.size() > 400) cache.clear();
        Shader s = make.get();
        cache.put(k, new Object[] { size, s });
        return s;
    }

    @Override
    protected void onDraw(Canvas c) {
        float W = W(), H = H();
        drawFrame(c, W, H);
        boolean dim = opacity < .99f && mode == PLAY;
        if (dim) c.saveLayerAlpha(0, 0, W, H, Math.round(opacity * 255));
        // guias dos analógicos (somem do lado que está em uso)
        for (El st : new El[] { ls, rs }) {
            if (st.hidden && mode != EDIT) continue;
            T t = stickTouch(st);
            if (t == null) drawStickIdle(c, st, mode == EDIT && st.hidden ? .3f : 1f);
        }
        if (menuOpen) drawFan(c);
        for (El e : els) {
            if (e.kind == El.STICK) continue;
            if (e.hidden && mode != EDIT) continue;
            c.save();
            c.translate(cx(e), cy(e));
            if (e.hidden) c.saveLayerAlpha(-W, -H, W, H, 80);
            T t = elTouch(e);
            switch (e.kind) {
                case El.TRIG: drawTrig(c, e, t != null); break;
                case El.DPAD: drawDpad(c, e, dpadDir(e)); break;
                case El.MENU: drawMenuBtn(c, e); break;
                default: drawRound(c, e, t != null); break;
            }
            if (e.hidden) c.restore();
            c.restore();
        }
        for (El st : new El[] { ls, rs }) {
            T t = stickTouch(st);
            if (t != null) drawStickActive(c, st, t);
        }
        if (dim) c.restore();
        if (mode == EDIT) drawEdit(c);
        else if (mode == KEYS) drawKeyboard(c);
        else if (mode == MOUSE) drawMouse(c);
        if (leds && mode != KEYS && mode != MOUSE) postInvalidateDelayed(33);
    }

    private T elTouch(El e) {
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.EL && t.e == e) return t; }
        if (e.kind == El.MENU) for (int i = 0; i < touches.size(); i++) if (touches.valueAt(i).what == T.MENU) return touches.valueAt(i);
        return null;
    }

    private int dpadDir(El e) {
        int d = 0;
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.EL && t.e == e) d |= t.dir; }
        return d;
    }

    private T stickTouch(El st) {
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.STICK && t.e == st) return t; }
        return null;
    }

    /** Fundo, aba de cima com o status, linha de cima, aba de baixo e os LEDs. */
    private void drawFrame(Canvas c, float W, float H) {
        fill.setShader(sh("bg", W * 10000 + H, () -> new LinearGradient(0, 0, 0, H,
                new int[] { 0xFF262626, 0xFF1D1D1D, 0xFF161616 }, null, Shader.TileMode.CLAMP)));
        c.drawRect(0, 0, W, H, fill);
        // laterais mais escuras
        fill.setShader(sh("bgl", W * 10000 + H, () -> new LinearGradient(0, 0, W * .05f, 0, 0xD0000000, 0x00000000, Shader.TileMode.CLAMP)));
        c.drawRect(0, 0, W * .05f, H, fill);
        fill.setShader(sh("bgr", W * 10000 + H, () -> new LinearGradient(W, 0, W * .95f, 0, 0xD0000000, 0x00000000, Shader.TileMode.CLAMP)));
        c.drawRect(W * .95f, 0, W, H, fill);
        // linha clara no topo
        line.setColor(Color.WHITE); line.setShader(sh("top", W * 10000 + H, () -> new LinearGradient(0, 0, W, 0,
                new int[] { 0x00FFFFFF, 0x55D0D0D0, 0x90E0E0E0, 0x55D0D0D0, 0x00FFFFFF }, null, Shader.TileMode.CLAMP)));
        line.setStrokeWidth(Math.max(1.5f * dp, H * .006f));
        c.drawLine(0, H * .011f, W, H * .011f, line);
        line.setShader(null);
        // aba de cima
        fill.setShader(sh("notch", W * 10000 + H, () -> new LinearGradient(0, 0, 0, H * .17f, 0xFF2E2E2E, 0xFF202020, Shader.TileMode.CLAMP)));
        c.drawPath(notch, fill);
        fill.setShader(null);
        line.setColor(0xFF0B0B0B); line.setStrokeWidth(5 * dp);
        c.drawPath(ledNotch, line);
        // status no lugar do logo
        text.setTypeface(regular);
        text.setLetterSpacing(.22f);
        text.setTextSize(H * .042f);
        text.setColor(status == 2 ? 0xFF9A9A9A : 0xFF8A8A8A);
        String st = statusText.toUpperCase();
        while (text.measureText(st) > W * .24f && text.getTextSize() > 8 * dp) text.setTextSize(text.getTextSize() * .92f);
        c.drawText(st, W / 2, H * .095f, text);
        text.setLetterSpacing(0);
        // bolinha de status
        fill.setColor(status == 2 ? 0xFF4FD27A : status == 1 ? 0xFFF5B428 : 0xFFE5484D);
        c.drawCircle(W / 2, H * .135f, 3 * dp, fill);
        // aba de baixo (conectar)
        tabRect(rf);
        fill.setColor(0xFF121212);
        c.drawRoundRect(rf, 14 * dp, 14 * dp, fill);
        float tx = rf.centerX(), tw = rf.width();
        line.setColor(Color.WHITE); line.setStrokeWidth(2.4f * dp);
        float cy1 = rf.top + tw * .42f;
        c.drawLine(tx - tw * .17f, cy1 + tw * .08f, tx, cy1 - tw * .09f, line);
        c.drawLine(tx, cy1 - tw * .09f, tx + tw * .17f, cy1 + tw * .08f, line);
        drawTvIcon(c, tx, rf.top + tw * 1.15f, tw * .3f, Color.WHITE);
        // LEDs
        drawLed(c, ledNotch, "ln", 0f, 4200);
        drawLed(c, ledL, "ll", .3f, 2600);
        drawLed(c, ledR, "lr", .6f, 2600);
    }

    private void drawTvIcon(Canvas c, float x, float y, float u, int col) {
        line.setColor(col); line.setStrokeWidth(Math.max(1.8f * dp, u * .14f));
        rf.set(x - u, y - u * .7f, x + u, y + u * .55f);
        c.drawRoundRect(rf, u * .2f, u * .2f, line);
        c.drawLine(x - u * .45f, y + u * .95f, x + u * .45f, y + u * .95f, line);
        // ondinhas de sinal dentro da tela
        rf.set(x - u * .45f, y - u * .35f, x + u * .45f, y + u * .55f);
        c.drawArc(rf, 225, 90, false, line);
        c.drawCircle(x, y + u * .22f, u * .06f, line);
    }

    /** Linha de LED: base em degradê roxo/rosa e um brilho que anda por ela. */
    private void drawLed(Canvas c, Path p, String key, float phase, long period) {
        pm.setPath(p, false);
        float len = pm.getLength();
        if (len <= 0) return;
        float[] a = new float[2], b = new float[2];
        pm.getPosTan(0, a, null); pm.getPosTan(len, b, null);
        line.setColor(Color.WHITE); line.setShader(sh(key, len, () -> new LinearGradient(a[0], a[1], b[0], b[1],
                new int[] { VIOLET, PURPLE, PINK, PURPLE, VIOLET }, null, Shader.TileMode.CLAMP)));
        line.setStrokeWidth(3.2f * dp);
        line.setAlpha(150);
        c.drawPath(p, line);
        line.setAlpha(255);
        if (!leds) { line.setShader(null); return; }
        float t = ((SystemClock.uptimeMillis() - t0) % period) / (float) period;
        t = (t + phase) % 1f;
        float sl = len * .28f, start = -sl + t * (len + sl);
        seg.reset();
        pm.getSegment(Math.max(0, start), Math.min(len, start + sl), seg, true);
        line.setStrokeWidth(9 * dp); line.setAlpha(60);
        c.drawPath(seg, line);
        line.setStrokeWidth(3.6f * dp); line.setAlpha(255);
        c.drawPath(seg, line);
        line.setShader(null);
        line.setColor(0xCCFFFFFF); line.setStrokeWidth(1.2f * dp);
        seg.reset();
        pm.getSegment(Math.max(0, start + sl * .35f), Math.min(len, start + sl * .65f), seg, true);
        c.drawPath(seg, line);
    }

    /** Botão redondo preto brilhante (A, B, X, Y, View, Menu, LTS, RTS). */
    private void drawRound(Canvas c, El e, boolean down) {
        float r = rad(e);
        glossy(c, "g", r);
        if (down) ring(c, r * .96f, Math.max(3f * dp, r * .085f));
        if (e.label.isEmpty()) { drawIcon(c, e.id, r); return; }
        int[] col;
        switch (e.id) {
            case "a": col = new int[] { 0xFF9BE84A, 0xFF3E9E12 }; break;
            case "b": col = new int[] { 0xFFFF4A3E, 0xFFC0101A }; break;
            case "x": col = new int[] { 0xFF4CCBFF, 0xFF0A86E0 }; break;
            case "y": col = new int[] { 0xFFFFF23A, 0xFFD2B800 }; break;
            default: col = new int[] { 0xFFB8B8B8, 0xFF8A8A8A };
        }
        boolean big = e.label.length() == 1;
        float ts = big ? r * 1.0f : r * .6f;
        text.setTypeface(bold);
        text.setTextSize(ts);
        final int c0 = col[0], c1 = col[1];
        text.setShader(sh("t" + e.id, r, () -> new LinearGradient(0, -ts * .4f, 0, ts * .4f, c0, c1, Shader.TileMode.CLAMP)));
        text.setShadowLayer(r * .05f, 0, r * .04f, 0xC0000000);
        c.drawText(e.label, 0, ts * .36f, text);
        text.setShader(null);
        text.clearShadowLayer();
    }

    private void glossy(Canvas c, String k, float r) {
        // sombra
        fill.setShader(sh(k + "s", r, () -> new RadialGradient(0, r * .08f, r * 1.25f,
                new int[] { 0xC0000000, 0x70000000, 0x00000000 }, new float[] { .72f, .86f, 1f }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, r * .08f, r * 1.25f, fill);
        // aro
        fill.setShader(sh(k + "r", r, () -> new LinearGradient(0, -r, 0, r,
                new int[] { 0xFF6A6A6A, 0xFF242424, 0xFF050505 }, new float[] { 0, .45f, 1 }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, 0, r, fill);
        // face
        fill.setShader(sh(k + "f", r, () -> new RadialGradient(-r * .12f, -r * .42f, r * 1.4f,
                new int[] { 0xFF454545, 0xFF1C1C1C, 0xFF0A0A0A }, new float[] { 0, .5f, 1 }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, 0, r * .9f, fill);
        // brilho em cima
        fill.setShader(sh(k + "h", r, () -> new LinearGradient(0, -r * .86f, 0, -r * .05f, 0x38FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP)));
        rf.set(-r * .64f, -r * .86f, r * .64f, -r * .05f);
        c.drawOval(rf, fill);
        // reflexo embaixo
        line.setShader(null);
        line.setColor(0x30FFFFFF); line.setStrokeWidth(Math.max(1, r * .03f));
        rf.set(-r * .86f, -r * .86f, r * .86f, r * .86f);
        c.drawArc(rf, 35, 110, false, line);
        fill.setShader(null);
    }

    /** Anel roxo/rosa de botão apertado. */
    private void ring(Canvas c, float r, float w) {
        line.setColor(Color.WHITE); line.setShader(sh("ring", r, () -> new LinearGradient(-r, -r * .4f, r, r * .6f,
                new int[] { 0xFFC41FE8, 0xFFE41DB0, PINK }, null, Shader.TileMode.CLAMP)));
        line.setStrokeWidth(w);
        c.drawCircle(0, 0, r, line);
        line.setShader(null);
    }

    private void drawIcon(Canvas c, String id, float r) {
        float u = r * .42f;
        line.setColor(0xFFF2F2F2); line.setStrokeWidth(Math.max(1.6f * dp, r * .09f));
        switch (id) {
            case "view":
                rf.set(-u * .95f, -u * .62f, u * .25f, u * .22f);
                c.drawRoundRect(rf, u * .12f, u * .12f, line);
                fill.setColor(0xFF161616);
                rf.set(-u * .4f, -u * .2f, u * .95f, u * .72f);
                c.drawRoundRect(rf, u * .12f, u * .12f, fill);
                c.drawRoundRect(rf, u * .12f, u * .12f, line);
                break;
            case "start":
                for (int i = -1; i <= 1; i++) c.drawLine(-u * .72f, i * u * .5f, u * .72f, i * u * .5f, line);
                break;
        }
    }

    /** Gatilhos em trapézio (LT, LB, RT, RB). */
    private static final float[][] LT_SHAPE = { { 0, 0 }, { 1, .03f }, { .63f, 1 }, { .03f, 1 } };
    private static final float[][] LB_SHAPE = { { 0, 0 }, { .66f, .01f }, { 1, 1 }, { .02f, .84f } };

    private void trigPath(El e, Path p, float grow) {
        float h = e.s * H(), w = h * e.aspect;
        boolean mirror = e.id.startsWith("r");
        float[][] sp = e.id.endsWith("t") ? LT_SHAPE : LB_SHAPE;
        p.reset();
        for (int i = 0; i < sp.length; i++) {
            float ux = mirror ? 1 - sp[i][0] : sp[i][0];
            float px = (ux - .5f) * (w + grow * 2), py = (sp[i][1] - .5f) * (h + grow * 2);
            if (i == 0) p.moveTo(px, py); else p.lineTo(px, py);
        }
        p.close();
    }

    private void drawTrig(Canvas c, El e, boolean down) {
        float h = e.s * H(), w = h * e.aspect;
        CornerPathEffect round = new CornerPathEffect(h * .12f);
        boolean top = e.id.endsWith("t");
        // sombra
        trigPath(e, path, 2 * dp);
        fill.setPathEffect(round); line.setPathEffect(round);
        fill.setColor(0xB0000000);
        c.save(); c.translate(0, 3 * dp); c.drawPath(path, fill); c.restore();
        // corpo
        trigPath(e, path, 0);
        fill.setShader(sh("tg" + top, h, () -> new LinearGradient(0, -h / 2, 0, h / 2,
                top ? new int[] { 0xFF7A7A7A, 0xFF555555, 0xFF3A3A3A } : new int[] { 0xFF505050, 0xFF333333, 0xFF242424 },
                null, Shader.TileMode.CLAMP)));
        c.drawPath(path, fill);
        fill.setShader(null);
        line.setColor(0xFF0C0C0C); line.setStrokeWidth(3.2f * dp);
        c.drawPath(path, line);
        line.setColor(0x40FFFFFF); line.setStrokeWidth(1.2f * dp);
        trigPath(e, path, -2.5f * dp);
        c.drawPath(path, line);
        if (down) {
            trigPath(e, path, 1.5f * dp);
            line.setColor(Color.WHITE); line.setShader(sh("tring" + top, h, () -> new LinearGradient(0, -h / 2, 0, h / 2,
                    new int[] { 0xFFC41FE8, 0xFFE41DB0, PINK }, null, Shader.TileMode.CLAMP)));
            line.setStrokeWidth(Math.max(3 * dp, h * .028f));
            c.drawPath(path, line);
            line.setShader(null);
        }
        fill.setPathEffect(null); line.setPathEffect(null);
        // texto (um pouco para o lado de fora, como no app)
        float lx = (e.id.startsWith("r") ? 1 : -1) * w * (top ? .1f : .12f);
        text.setTypeface(bold);
        text.setTextSize(h * .26f);
        text.setColor(0xFFD2D2D2);
        text.setShadowLayer(2 * dp, 0, 1.5f * dp, 0xC0000000);
        c.drawText(e.label, lx, h * .09f, text);
        text.clearShadowLayer();
    }

    /** Direcional: base metálica redonda com quatro teclas pretas. */
    private void drawDpad(Canvas c, El e, int dir) {
        float r = rad(e);
        fill.setShader(sh("ds", r, () -> new RadialGradient(0, r * .06f, r * 1.14f,
                new int[] { 0xC0000000, 0x60000000, 0x00000000 }, new float[] { .78f, .9f, 1f }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, r * .06f, r * 1.14f, fill);
        fill.setShader(sh("dr", r, () -> new SweepGradient(0, 0,
                new int[] { 0xFFEDEDED, 0xFF8A8A8A, 0xFFF4F4F4, 0xFF7C7C7C, 0xFFDADADA, 0xFF8A8A8A, 0xFFEDEDED }, null)));
        c.drawCircle(0, 0, r, fill);
        fill.setShader(sh("di", r, () -> new RadialGradient(0, -r * .35f, r * 1.25f,
                new int[] { 0xFFD6D6D6, 0xFFA2A2A2, 0xFF6E6E6E }, new float[] { 0, .55f, 1 }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, 0, r * .9f, fill);
        fill.setShader(null);
        line.setColor(0x60000000); line.setStrokeWidth(1.5f * dp);
        c.drawCircle(0, 0, r * .9f, line);
        int[] bits = { Hid.UP, Hid.RIGHT, Hid.DOWN, Hid.LEFT };
        float w = r * .25f;
        CornerPathEffect round = new CornerPathEffect(w * .3f);
        for (int i = 0; i < 4; i++) {
            c.save();
            c.rotate(i * 90);
            path.reset();
            path.moveTo(-w, -r * .8f); path.lineTo(w, -r * .8f); path.lineTo(w, -r * .3f);
            path.lineTo(0, -r * .13f); path.lineTo(-w, -r * .3f); path.close();
            fill.setPathEffect(round); line.setPathEffect(round);
            fill.setColor(0x90000000);
            c.save(); c.translate(0, 2 * dp); c.drawPath(path, fill); c.restore();
            fill.setShader(sh("da", r, () -> new LinearGradient(0, -r * .8f, 0, -r * .15f,
                    new int[] { 0xFF3C3C3C, 0xFF1C1C1C, 0xFF0E0E0E }, null, Shader.TileMode.CLAMP)));
            c.drawPath(path, fill);
            fill.setShader(null);
            line.setColor(0xFF050505); line.setStrokeWidth(2 * dp);
            c.drawPath(path, line);
            if ((dir & bits[i]) != 0) {
                line.setColor(Color.WHITE); line.setShader(sh("dring", r, () -> new LinearGradient(-w, -r * .8f, w, -r * .15f,
                        new int[] { 0xFFC41FE8, PINK }, null, Shader.TileMode.CLAMP)));
                line.setStrokeWidth(Math.max(2.5f * dp, r * .035f));
                c.drawPath(path, line);
                line.setShader(null);
            }
            fill.setPathEffect(null); line.setPathEffect(null);
            // setinha
            line.setColor(0xFFBDBDBD); line.setStrokeWidth(Math.max(1.4f * dp, r * .02f));
            float ay = -r * .64f;
            c.drawLine(-w * .45f, ay + w * .18f, 0, ay - w * .08f, line);
            c.drawLine(0, ay - w * .08f, w * .45f, ay + w * .18f, line);
            c.restore();
        }
    }

    /** Botão central: abre o menu (teclado, mouse, personalizar). */
    private void drawMenuBtn(Canvas c, El e) {
        float r = rad(e);
        glossy(c, "m", r);
        line.setColor(0xFFF2F2F2); line.setStrokeWidth(Math.max(2 * dp, r * .07f));
        if (menuOpen) {
            ring(c, r * .97f, Math.max(3.5f * dp, r * .08f));
            line.setColor(0xFFF2F2F2); line.setStrokeWidth(Math.max(2 * dp, r * .07f));
            float u = r * .3f;
            c.drawLine(-u, -u, u, u, line);
            c.drawLine(-u, u, u, -u, line);
        } else {
            drawPadGlyph(c, 0, 0, r * .42f, 0xFFF2F2F2);
        }
    }

    /** Desenhinho de controle (ícone do botão central). */
    private void drawPadGlyph(Canvas c, float x, float y, float u, int col) {
        line.setColor(col); line.setStrokeWidth(Math.max(1.8f * dp, u * .13f));
        path.reset();
        path.moveTo(x - u * .55f, y - u * .45f);
        path.lineTo(x + u * .55f, y - u * .45f);
        path.cubicTo(x + u * 1.05f, y - u * .45f, x + u * 1.25f, y + u * .75f, x + u * .85f, y + u * .7f);
        path.cubicTo(x + u * .55f, y + u * .65f, x + u * .45f, y + u * .25f, x + u * .2f, y + u * .25f);
        path.lineTo(x - u * .2f, y + u * .25f);
        path.cubicTo(x - u * .45f, y + u * .25f, x - u * .55f, y + u * .65f, x - u * .85f, y + u * .7f);
        path.cubicTo(x - u * 1.25f, y + u * .75f, x - u * 1.05f, y - u * .45f, x - u * .55f, y - u * .45f);
        path.close();
        c.drawPath(path, line);
        c.drawLine(x - u * .62f, y - u * .1f, x - u * .32f, y - u * .1f, line);
        c.drawLine(x - u * .47f, y - u * .25f, x - u * .47f, y + u * .05f, line);
        fill.setColor(col);
        c.drawCircle(x + u * .45f, y - u * .15f, u * .09f, fill);
        c.drawCircle(x + u * .6f, y + u * .02f, u * .09f, fill);
    }

    /** Leque que aparece embaixo do botão central. */
    private void drawFan(Canvas c) {
        float x = cx(menuEl), y = cy(menuEl), r = rad(menuEl), R = r * 2.75f;
        rf.set(x - R, y - R, x + R, y + R);
        fill.setShader(sh("fan" + x + "," + y, R, () -> new RadialGradient(x, y, R, new int[] { 0xF0141414, 0xE0181818, 0x00181818 },
                new float[] { 0, .85f, 1 }, Shader.TileMode.CLAMP)));
        c.drawArc(rf, 0, 190, true, fill);
        fill.setShader(null);
        line.setColor(0x40000000); line.setStrokeWidth(2 * dp);
        for (float a : new float[] { 141, 90 }) {
            double rad = Math.toRadians(a);
            c.drawLine(x + (float) Math.cos(rad) * r * 1.1f, y + (float) Math.sin(rad) * r * 1.1f,
                    x + (float) Math.cos(rad) * R * .92f, y + (float) Math.sin(rad) * R * .92f, line);
        }
        String[] lab = { "Personalizar", "Teclado", "Mouse" };
        text.setTypeface(regular); text.setTextSize(Math.max(10 * dp, r * .2f)); text.setColor(0xFFBDBDBD);
        for (int i = 0; i < 3; i++) {
            float ix = menuItemX(i), iy = menuItemY(i), u = r * .26f;
            if (i == 0) drawSliders(c, ix, iy, u);
            else if (i == 1) drawKbIcon(c, ix, iy, u);
            else drawCursor(c, ix, iy, u);
            c.drawText(lab[i], ix, iy + u * 2.2f, text);
        }
    }

    private void drawSliders(Canvas c, float x, float y, float u) {
        line.setColor(0xFFF0F0F0); line.setStrokeWidth(Math.max(1.8f * dp, u * .16f));
        fill.setColor(0xFF161616);
        float[] k = { .45f, -.4f, .15f };
        for (int i = 0; i < 3; i++) {
            float yy = y + (i - 1) * u * .7f;
            c.drawLine(x - u, yy, x + u, yy, line);
            c.drawCircle(x + k[i] * u, yy, u * .22f, fill);
            c.drawCircle(x + k[i] * u, yy, u * .22f, line);
        }
    }

    private void drawKbIcon(Canvas c, float x, float y, float u) {
        fill.setColor(0xFFF0F0F0);
        rf.set(x - u * 1.15f, y - u * .7f, x + u * 1.15f, y + u * .7f);
        c.drawRoundRect(rf, u * .15f, u * .15f, fill);
        fill.setColor(0xFF161616);
        for (int r = 0; r < 3; r++)
            for (int i = 0; i < 6; i++) {
                float kx = x - u * .9f + i * u * .36f, ky = y - u * .45f + r * u * .36f;
                if (r == 2 && i > 0 && i < 5) continue;
                rf.set(kx, ky, kx + u * .24f, ky + u * .22f);
                c.drawRect(rf, fill);
            }
        rf.set(x - u * .5f, y + u * .27f, x + u * .5f, y + u * .49f);
        c.drawRect(rf, fill);
    }

    private void drawCursor(Canvas c, float x, float y, float u) {
        path.reset();
        path.moveTo(x - u * .5f, y - u);
        path.lineTo(x - u * .5f, y + u * .55f);
        path.lineTo(x - u * .1f, y + u * .2f);
        path.lineTo(x + u * .2f, y + u * .9f);
        path.lineTo(x + u * .45f, y + u * .78f);
        path.lineTo(x + u * .15f, y + u * .1f);
        path.lineTo(x + u * .65f, y + u * .1f);
        path.close();
        fill.setColor(0xFFF0F0F0);
        c.drawPath(path, fill);
    }

    /** Guia apagada do analógico (ou o analógico fixo, parado). */
    private void drawStickIdle(Canvas c, El st, float a) {
        float x = cx(st), y = cy(st), R = rad(st) * .9f, r2 = R * .7f;
        c.save(); c.translate(x, y);
        if (a < 1) c.saveLayerAlpha(-R * 2, -R * 2, R * 2, R * 2, Math.round(a * 255));
        if (!floating) {
            // fixo: anel apagado com a bolinha no meio
            float RR = stickR(st);
            line.setColor(0xFF3A3A3A); line.setStrokeWidth(3.5f * dp);
            c.drawCircle(0, 0, RR, line);
            drawKnob(c, st, 0, 0, RR * .82f);
        } else {
            line.setColor(0xFF2E2E2E); line.setStrokeWidth(1.4f * dp);
            rf.set(-R, -R, R, R);
            for (int q = 0; q < 4; q++) c.drawArc(rf, q * 90 + 9, 72, false, line);
            c.drawCircle(0, 0, r2, line);
            line.setColor(0xFF353535); line.setStrokeWidth(1.6f * dp);
            for (int q = 0; q < 4; q++) {
                c.save(); c.rotate(q * 90);
                c.drawLine(0, -R * 1.12f, 0, -R * .9f, line);
                c.drawLine(0, -r2 * .62f, 0, -r2 * .28f, line);
                c.restore();
            }
        }
        if (a < 1) c.restore();
        c.restore();
    }

    private void drawStickActive(Canvas c, El st, T t) {
        float R = stickR(st);
        c.save(); c.translate(t.cx, t.cy);
        line.setColor(Color.WHITE); line.setShader(sh("sring", R, () -> new SweepGradient(0, 0,
                new int[] { PINK, 0xFFE51DB5, PURPLE, 0xFFE51DB5, PINK }, null)));
        line.setStrokeWidth(Math.max(4 * dp, R * .045f));
        c.drawCircle(0, 0, R, line);
        line.setShader(null);
        float kr = R * .82f;
        drawKnob(c, st, t.vx * R * .82f, t.vy * R * .82f, kr);
        c.restore();
    }

    private void drawKnob(Canvas c, El st, float x, float y, float k) {
        c.save(); c.translate(x, y);
        fill.setShader(sh("ks", k, () -> new RadialGradient(0, k * .1f, k * 1.25f,
                new int[] { 0xC0000000, 0x00000000 }, new float[] { .75f, 1f }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, k * .1f, k * 1.25f, fill);
        fill.setShader(sh("kf", k, () -> new RadialGradient(-k * .2f, -k * .35f, k * 1.35f,
                new int[] { 0xFF575757, 0xFF353535, 0xFF1E1E1E }, new float[] { 0, .55f, 1 }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, 0, k, fill);
        fill.setShader(null);
        line.setColor(0xFF161616); line.setStrokeWidth(2 * dp);
        c.drawCircle(0, 0, k, line);
        line.setColor(0x26FFFFFF); line.setStrokeWidth(1.2f * dp);
        c.drawCircle(0, 0, k * .8f, line);
        line.setColor(0xFF8A8A8A); line.setStrokeWidth(Math.max(1.5f * dp, k * .025f));
        for (int q = 0; q < 4; q++) {
            c.save(); c.rotate(q * 90);
            c.drawLine(0, -k * .58f, 0, -k * .3f, line);
            c.restore();
        }
        c.restore();
    }

    // ---------- telas por cima: edição, teclado, mouse ----------

    private void drawEdit(Canvas c) {
        // destaque do escolhido
        if (sel != null) {
            line.setColor(0xFF8C78FF); line.setStrokeWidth(3 * dp);
            c.save(); c.translate(cx(sel), cy(sel));
            if (sel.kind == El.TRIG) {
                line.setPathEffect(new CornerPathEffect(12 * dp));
                trigPath(sel, path, 8 * dp); c.drawPath(path, line);
                line.setPathEffect(null);
            } else c.drawCircle(0, 0, (sel.kind == El.STICK ? rad(sel) : rad(sel)) + 8 * dp, line);
            c.restore();
        }
        float h = 40 * dp, gap = 8 * dp, top = H() * .50f, pad = 14 * dp;
        text.setTypeface(bold);
        text.setTextSize(14 * dp);
        BAR[3] = sel != null && sel.hidden ? "Mostrar" : "Ocultar";
        float total = 0;
        float[] w = new float[BAR.length];
        for (int i = 0; i < BAR.length; i++) { w[i] = Math.max(h, text.measureText(BAR[i]) + pad * 2); total += w[i] + (i > 0 ? gap : 0); }
        float x = (W() - total) / 2;
        for (int i = 0; i < BAR.length; i++) {
            bar[i].set(x, top, x + w[i], top + h);
            boolean off = (i >= 1 && i <= 3) && (sel == null || (i == 3 && sel.kind == El.MENU));
            fill.setColor(i == 0 ? 0xFFB51EE6 : Color.argb(off ? 140 : 240, 44, 44, 50));
            c.drawRoundRect(bar[i], 12 * dp, 12 * dp, fill);
            text.setColor(off ? Color.argb(110, 255, 255, 255) : Color.WHITE);
            c.drawText(BAR[i], bar[i].centerX(), bar[i].centerY() + 5 * dp, text);
            x += w[i] + gap;
        }
        text.setTypeface(regular);
        text.setTextSize(12.5f * dp);
        text.setColor(0xD0FFFFFF);
        String hint = sel == null ? "Toque num botão para escolher · arraste para mover"
                : "Arraste para mover · pinça com dois dedos ou − / + para o tamanho";
        c.drawText(hint, W() / 2, top + h + 20 * dp, text);
    }

    private void drawKeyboard(Canvas c) {
        fill.setColor(0xC8000000);
        c.drawRect(0, 0, W(), H(), fill);
        fill.setColor(0xF5141414);
        c.drawRoundRect(kbPanel, 18 * dp, 18 * dp, fill);
        line.setColor(0xFF2A2A2A); line.setStrokeWidth(1.5f * dp);
        c.drawRoundRect(kbPanel, 18 * dp, 18 * dp, line);
        text.setTypeface(bold); text.setTextSize(15 * dp); text.setColor(0xFFBDBDBD);
        text.setTextAlign(Paint.Align.LEFT);
        c.drawText("Teclado", kbPanel.left + 18 * dp, kbPanel.top + 31 * dp, text);
        text.setTextAlign(Paint.Align.CENTER);
        drawClose(c);
        for (int i = 0; i < keys.size(); i++) {
            Key k = keys.get(i);
            boolean down = keyDownNow(i);
            float kh = k.r.height();
            fill.setShader(sh("key", kh, () -> new LinearGradient(0, 0, 0, kh, 0xFF3A3A3A, 0xFF1A1A1A, Shader.TileMode.CLAMP)));
            c.save(); c.translate(0, k.r.top);
            rf.set(k.r.left, 0, k.r.right, kh);
            c.drawRoundRect(rf, 8 * dp, 8 * dp, fill);
            c.restore();
            fill.setShader(null);
            if (down) {
                line.setColor(Color.WHITE); line.setShader(sh("kring", k.r.width(), () -> new LinearGradient(0, 0, k.r.width(), 0, 0xFFC41FE8, PINK, Shader.TileMode.CLAMP)));
                line.setStrokeWidth(2.5f * dp);
                c.save(); c.translate(k.r.left, 0);
                rf.set(0, k.r.top, k.r.width(), k.r.bottom);
                c.drawRoundRect(rf, 8 * dp, 8 * dp, line);
                c.restore();
                line.setShader(null);
            } else {
                line.setColor(0xFF050505); line.setStrokeWidth(1.5f * dp);
                c.drawRoundRect(k.r, 8 * dp, 8 * dp, line);
            }
            text.setTypeface(k.label.length() > 1 ? regular : bold);
            text.setTextSize(Math.min(kh * .42f, k.label.length() > 2 ? 14 * dp : 20 * dp));
            text.setColor(0xFFE6E6E6);
            c.drawText(k.label, k.r.centerX(), k.r.centerY() + text.getTextSize() * .36f, text);
        }
    }

    private void drawClose(Canvas c) {
        fill.setColor(0xFF2A2A2A);
        c.drawCircle(closeBtn.centerX(), closeBtn.centerY(), closeBtn.height() / 2, fill);
        line.setColor(0xFFF0F0F0); line.setStrokeWidth(2.4f * dp);
        float u = closeBtn.height() * .2f, x = closeBtn.centerX(), y = closeBtn.centerY();
        c.drawLine(x - u, y - u, x + u, y + u, line);
        c.drawLine(x - u, y + u, x + u, y - u, line);
    }

    private void drawMouse(Canvas c) {
        layoutMouse();
        fill.setColor(0xE6000000);
        c.drawRect(0, 0, W(), H(), fill);
        // área do touchpad
        rf.set(W() * .03f, H() * .2f, W() * .87f, H() * .66f);
        line.setColor(0xFF2E2E2E); line.setStrokeWidth(1.5f * dp);
        c.drawRoundRect(rf, 18 * dp, 18 * dp, line);
        drawCursor(c, rf.centerX(), rf.centerY() - 14 * dp, 16 * dp);
        text.setTypeface(regular); text.setTextSize(14 * dp); text.setColor(0xFF9A9A9A);
        c.drawText("Arraste para mover o mouse · toque rápido para clicar", rf.centerX(), rf.centerY() + 30 * dp, text);
        text.setTypeface(bold); text.setTextSize(15 * dp); text.setColor(0xFFBDBDBD);
        text.setTextAlign(Paint.Align.LEFT);
        c.drawText("Mouse", W() * .03f, 38 * dp, text);
        text.setTextAlign(Paint.Align.CENTER);
        drawClose(c);
        mouseButton(c, mLeft, "Clique esquerdo", (mouseBtns & 1) != 0);
        mouseButton(c, mRight, "Clique direito", (mouseBtns & 2) != 0);
        boolean scrolling = false;
        for (int i = 0; i < touches.size(); i++) if (touches.valueAt(i).what == T.SCROLL) scrolling = true;
        mouseButton(c, mScroll, "", scrolling);
        line.setColor(0xFFBDBDBD); line.setStrokeWidth(2.2f * dp);
        float sx = mScroll.centerX(), u = mScroll.width() * .18f;
        c.drawLine(sx - u, mScroll.top + u * 3, sx, mScroll.top + u * 2, line);
        c.drawLine(sx, mScroll.top + u * 2, sx + u, mScroll.top + u * 3, line);
        c.drawLine(sx - u, mScroll.bottom - u * 3, sx, mScroll.bottom - u * 2, line);
        c.drawLine(sx, mScroll.bottom - u * 2, sx + u, mScroll.bottom - u * 3, line);
        text.setTypeface(regular); text.setTextSize(12 * dp); text.setColor(0xFF9A9A9A);
        c.save(); c.rotate(-90, sx, mScroll.centerY());
        c.drawText("Rolar", sx, mScroll.centerY() + 4 * dp, text);
        c.restore();
    }

    private void mouseButton(Canvas c, RectF r, String label, boolean down) {
        float h = r.height();
        fill.setShader(sh("mb" + r.width(), h, () -> new LinearGradient(0, r.top, 0, r.bottom, 0xFF333333, 0xFF151515, Shader.TileMode.CLAMP)));
        c.drawRoundRect(r, 16 * dp, 16 * dp, fill);
        fill.setShader(null);
        if (down) {
            line.setColor(Color.WHITE); line.setShader(sh("mring" + r.width(), h, () -> new LinearGradient(r.left, 0, r.right, 0, 0xFFC41FE8, PINK, Shader.TileMode.CLAMP)));
            line.setStrokeWidth(3 * dp);
            c.drawRoundRect(r, 16 * dp, 16 * dp, line);
            line.setShader(null);
        } else {
            line.setColor(0xFF050505); line.setStrokeWidth(1.5f * dp);
            c.drawRoundRect(r, 16 * dp, 16 * dp, line);
        }
        if (!label.isEmpty()) {
            text.setTypeface(bold); text.setTextSize(15 * dp); text.setColor(0xFFDADADA);
            c.drawText(label, r.centerX(), r.centerY() + 5 * dp, text);
        }
    }

    static float clamp(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
}
