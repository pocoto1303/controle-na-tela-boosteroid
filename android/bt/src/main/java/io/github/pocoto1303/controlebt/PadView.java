package io.github.pocoto1303.controlebt;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.CornerPathEffect;
import android.graphics.DashPathEffect;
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
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Tela do controle: desenha o controle (botões pretos brilhantes, gatilhos, direcional metálico,
 * analógicos que aparecem onde o dedo encosta, LEDs), lê os toques e tem os modos teclado,
 * mouse e personalizar (mover, redimensionar, adicionar botões e áreas de câmera).
 */
final class PadView extends View {

    /** Uma função mandada por um botão: código, atraso em ms e se só age ao soltar. */
    static final class Out {
        String o; int d; boolean rel;
        Out(String o, int d, boolean rel) { this.o = o; this.d = d; this.rel = rel; }
    }

    /** Um controle na tela. Posição em fração da tela; tamanho em fração da altura. */
    static final class El {
        static final int ROUND = 0, TRIG = 1, DPAD = 2, STICK = 3, MENU = 4, AREA = 5;
        final String id, defLabel, defOut;
        final int kind;
        final boolean custom;
        final float dx, dy, ds, da;
        float x, y, s, aspect;
        String label;
        boolean hidden, gyro, cam;
        int relMs = 80;                          // "só ao soltar": quanto tempo fica apertado
        float sens = 1f;                         // área de câmera: sensibilidade
        final List<Out> outs = new ArrayList<>();

        El(String id, int kind, String label, String out, float x, float y, float s, float aspect, boolean custom) {
            this.id = id; this.kind = kind; this.defLabel = label; this.defOut = out; this.custom = custom;
            dx = x; dy = y; ds = s; da = aspect;
            reset();
        }

        void reset() {
            x = dx; y = dy; s = ds; aspect = da; hidden = false; gyro = false; cam = false; relMs = 80; sens = 1f;
            label = defLabel;
            outs.clear();
            if (defOut != null) outs.add(new Out(defOut, 0, false));
        }

        boolean configurable() { return kind == ROUND || kind == TRIG || kind == AREA; }
    }

    /** Um dedo na tela e o que ele está fazendo. */
    private static final class T {
        static final int EL = 0, STICK = 1, KEY = 2, PAD = 3, MBTN = 4, SCROLL = 5, TAB = 6, MENU = 7, CAM = 8;
        final int what;
        El e;
        float ox, oy, cx, cy, lx, ly, vx, vy, acc, sens = 1;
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
        void onOptions();            // opções (no modo personalizar)
        void onFunction(El e);       // configurar o botão escolhido
        void onGyroMenu();           // item "Giroscópio" do botão central
        void onPlayers();            // item "Jogadores" do botão central
        void onAdd(El selected);     // adicionar botão / área
        void onDeleteAsk(El e);
        void onEditChanged();
        void onEditDone();
        void onResetAsk();
        void buzz(int strength);     // vibração (1 = leve, 2 = normal)
        /** Item do botão central (0 = personalizar ... 4 = jogadores). true = o host cuidou. */
        default boolean onMenuItem(int i) { return false; }
        /** Trocou de modo (jogo, personalizar, teclado, mouse). */
        default void onModeChanged(int mode) { }
    }

    /** Desenhado por cima de outro app: sem fundo, sem aba de cima e sem LEDs. */
    boolean overlay;
    /** Só o fundo (aba de cima, LEDs): os botões são desenhados por outra coisa por cima. */
    boolean frameOnly;

    static final int PLAY = 0, EDIT = 1, KEYS = 2, MOUSE = 3;

    // temas dos LEDs: {escuro, meio, claro}
    private static final int[][] THEMES = {
            { 0xFF7A1FD6, 0xFFB51EE6, 0xFFFF1F6B },
            { 0xFF1F3FD6, 0xFF1E8FE6, 0xFF2FF0E8 },
            { 0xFF0F7A35, 0xFF1ED760, 0xFFB6FF3A },
            { 0xFF9A0F1F, 0xFFFF3B30, 0xFFFF9F1C },
            { 0xFF8A5A00, 0xFFE0A800, 0xFFFFE27A },
            { 0xFF5A5A5A, 0xFFBDBDBD, 0xFFFFFFFF },
            null,  // arco-íris: calculado na hora
    };

    final List<El> els = new ArrayList<>();
    private final SparseArray<T> touches = new SparseArray<>();
    private final Hid hid = new Hid();
    private final Host host;
    private final float dp;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG),
            text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path(), seg = new Path();
    private final RectF rf = new RectF();
    private final Map<String, Shader> cache = new HashMap<>();
    private final Typeface bold = Typeface.create("sans-serif", Typeface.BOLD);
    private final Typeface regular = Typeface.create("sans-serif", Typeface.NORMAL);

    Cfg cfg = new Cfg();
    int status = 0;            // 0 = desconectado, 1 = pronto, 2 = conectado
    String statusText = "";

    private int mode = PLAY;
    private boolean menuOpen;
    private El sel, ls, rs, menuEl;
    private int dragId = -1;
    private float offX, offY, pinchD0, pinchS0, pinchW0, pinchH0, pinchA0;
    private boolean pinch;
    private final RectF[] bar = new RectF[8];
    private final String[] barLab = new String[8];

    // saídas com contagem (vários botões podem segurar a mesma função)
    private final int[] pcount = new int[16], dcount = new int[4], mcount = new int[3];
    private final Map<Integer, Integer> kcount = new HashMap<>();
    private int gen;                // muda a cada "soltar tudo": cancela atrasos pendentes
    private float gyroX, gyroY, steer;

    // LEDs
    private final Path notch = new Path(), ledNotch = new Path(), ledL = new Path(), ledR = new Path();
    private final PathMeasure pm = new PathMeasure();
    private final long t0 = SystemClock.uptimeMillis();

    // teclado e mouse na tela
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
        defaults();
    }

    /** Layout padrão, medido nas prints do app oficial (x, y: fração da tela; tamanho: fração da altura). */
    private void defaults() {
        els.clear();
        els.add(new El("lt", El.TRIG, "LT", "p:" + Hid.LT, .0575f, .192f, .171f, .95f, false));
        els.add(new El("lb", El.TRIG, "LB", "p:" + Hid.LB, .052f, .426f, .204f, .68f, false));
        els.add(new El("rt", El.TRIG, "RT", "p:" + Hid.RT, .9425f, .192f, .171f, .95f, false));
        els.add(new El("rb", El.TRIG, "RB", "p:" + Hid.RB, .948f, .426f, .204f, .68f, false));
        els.add(new El("dpad", El.DPAD, "", null, .183f, .306f, .338f, 1, false));
        els.add(new El("view", El.ROUND, "", "p:" + Hid.VIEW, .3125f, .305f, .106f, 1, false));
        els.add(menuEl = new El("menu", El.MENU, "", null, .502f, .366f, .153f, 1, false));
        els.add(new El("start", El.ROUND, "", "p:" + Hid.MENU, .6925f, .305f, .106f, 1, false));
        els.add(new El("y", El.ROUND, "Y", "p:" + Hid.Y, .824f, .185f, .134f, 1, false));
        els.add(new El("x", El.ROUND, "X", "p:" + Hid.X, .773f, .296f, .134f, 1, false));
        els.add(new El("b", El.ROUND, "B", "p:" + Hid.B, .874f, .296f, .134f, 1, false));
        els.add(new El("a", El.ROUND, "A", "p:" + Hid.A, .824f, .41f, .134f, 1, false));
        els.add(new El("l3", El.ROUND, "LTS", "p:" + Hid.L3, .4367f, .896f, .139f, 1, false));
        els.add(new El("r3", El.ROUND, "RTS", "p:" + Hid.R3, .563f, .896f, .139f, 1, false));
        els.add(ls = new El("ls", El.STICK, "", null, .25f, .78f, .315f, 1, false));
        els.add(rs = new El("rs", El.STICK, "", null, .75f, .78f, .315f, 1, false));
    }

    // ---------- layout salvo ----------

    JSONArray toJson() {
        JSONArray a = new JSONArray();
        try {
            for (El e : els) {
                JSONObject o = new JSONObject();
                o.put("id", e.id); o.put("x", e.x); o.put("y", e.y); o.put("s", e.s); o.put("h", e.hidden);
                if (e.custom) { o.put("custom", true); o.put("kind", e.kind); }
                if (e.kind == El.AREA) { o.put("aspect", e.aspect); o.put("sens", e.sens); }
                if (e.kind == El.ROUND || e.kind == El.TRIG) {
                    o.put("label", e.label); o.put("gyro", e.gyro); o.put("cam", e.cam); o.put("relMs", e.relMs);
                    JSONArray outs = new JSONArray();
                    for (Out u : e.outs) {
                        JSONObject j = new JSONObject().put("o", u.o).put("d", u.d);
                        if (u.rel) j.put("r", true);
                        outs.put(j);
                    }
                    o.put("outs", outs);
                }
                a.put(o);
            }
        } catch (Exception ignored) { }
        return a;
    }

    void fromJson(JSONArray a) {
        if (a == null) return;
        releaseAll();
        defaults();
        try {
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String id = o.optString("id");
                El e = find(id);
                if (e == null && o.optBoolean("custom")) {
                    int kind = o.optInt("kind", El.ROUND);
                    if (kind != El.ROUND && kind != El.AREA) continue;
                    e = kind == El.AREA ? newArea(id) : newButton(id, "p:" + Hid.A, "A");
                    els.add(kind == El.AREA ? 0 : els.size(), e);
                }
                if (e == null) continue;
                e.x = clamp((float) o.optDouble("x", e.dx), 0, 1);
                e.y = clamp((float) o.optDouble("y", e.dy), 0, 1);
                e.s = clamp((float) o.optDouble("s", e.ds), .06f, .9f);
                e.hidden = o.optBoolean("h", false) && e.kind != El.MENU;
                if (e.kind == El.AREA) {
                    e.aspect = clamp((float) o.optDouble("aspect", e.da), .2f, 6f);
                    e.sens = clamp((float) o.optDouble("sens", 1), .1f, 5f);
                }
                if (e.kind == El.ROUND || e.kind == El.TRIG) {
                    e.label = o.optString("label", e.defLabel);
                    if (e.label.length() > 6) e.label = e.label.substring(0, 6);
                    e.gyro = o.optBoolean("gyro", false);
                    e.cam = o.optBoolean("cam", false);
                    e.relMs = (int) clamp(o.optInt("relMs", 80), 20, 1000);
                    JSONArray outs = o.optJSONArray("outs");
                    if (outs != null) {
                        e.outs.clear();
                        for (int j = 0; j < outs.length() && j < 9; j++) {
                            JSONObject u = outs.getJSONObject(j);
                            String code = u.optString("o");
                            if (Outs.valid(code)) e.outs.add(new Out(code, (int) clamp(u.optInt("d", 0), 0, 2000), u.optBoolean("r", false)));
                        }
                        if (e.outs.isEmpty() && e.defOut != null) e.outs.add(new Out(e.defOut, 0, false));
                    }
                }
            }
        } catch (Exception ignored) { }
        cache.clear();
        invalidate();
    }

    void resetLayout() { releaseAll(); defaults(); sel = null; cache.clear(); invalidate(); host.onEditChanged(); }

    // ---------- adicionar / remover ----------

    private El newButton(String id, String out, String label) {
        return new El(id, El.ROUND, label, out, .5f, .62f, .134f, 1, true);
    }

    private El newArea(String id) {
        return new El(id, El.AREA, "", null, .62f, .62f, .42f, 1.5f, true);
    }

    private String newId(String p) { return p + Long.toString(System.currentTimeMillis() % 100000000L, 36); }

    /** Botão novo (ou cópia do escolhido). */
    El addButton(El copy) {
        boolean cp = copy != null && !copy.outs.isEmpty();
        El e = newButton(newId("c"), cp ? copy.outs.get(0).o : "p:" + Hid.A, cp ? copy.label : "A");
        if (cp) {
            e.outs.clear();
            for (Out u : copy.outs) e.outs.add(new Out(u.o, u.d, u.rel));
            e.s = copy.kind == El.TRIG ? .134f : copy.s;
            e.x = clamp(copy.x + .06f, 0, 1); e.y = clamp(copy.y + .06f, 0, 1);
            e.gyro = copy.gyro; e.cam = copy.cam; e.relMs = copy.relMs;
            if (e.label.isEmpty()) e.label = Outs.shortLabel(e.outs.get(0).o);
        }
        els.add(e);
        sel = e;
        host.onEditChanged();
        invalidate();
        return e;
    }

    El addArea() {
        El e = newArea(newId("area"));
        els.add(0, e);
        sel = e;
        host.onEditChanged();
        invalidate();
        return e;
    }

    void remove(El e) {
        if (!e.custom) return;
        releaseAll();
        els.remove(e);
        if (sel == e) sel = null;
        host.onEditChanged();
        invalidate();
    }

    El selected() { return sel; }

    El el(String id) { return find(id); }

    // ---------- modos ----------

    void setMode(int m) {
        mode = m; menuOpen = false; sel = null; dragId = -1; pinch = false;
        releaseAll();
        host.onModeChanged(m);
    }

    int mode() { return mode; }

    /** Solta tudo (dedos, funções com atraso, teclado e mouse). */
    void releaseAll() {
        touches.clear(); mouseBtns = 0; gen++;
        Arrays.fill(pcount, 0); Arrays.fill(dcount, 0); Arrays.fill(mcount, 0);
        kcount.clear();
        changed();
        host.onKeyboard(0, new int[0]); host.onMouse(0, 0, 0, 0);
    }

    // ---------- giroscópio (vem da MainActivity) ----------

    void setGyroStick(float x, float y) {
        if (x == gyroX && y == gyroY) return;
        gyroX = x; gyroY = y; changed();
    }

    void setSteer(float v) {
        if (v == steer) return;
        steer = v; changed();
    }

    /** Algum botão marcado "liga o giroscópio" está apertado? */
    boolean gyroHeld() {
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.EL && t.e.gyro) return true; }
        return false;
    }

    int mouseBits() {
        int b = mouseBtns;
        for (int i = 0; i < 3; i++) if (mcount[i] > 0) b |= 1 << i;
        return b;
    }

    /** Só para os prints de teste: aperta A, RT, direcional para baixo e o analógico direito. */
    void demo() {
        int n = 900;
        for (String id : new String[] { "a", "rt" }) {
            T t = new T(T.EL); t.e = find(id); touches.put(n++, t); press(t.e, true);
        }
        T d = new T(T.EL); d.e = find("dpad"); d.dir = Hid.DOWN; touches.put(n++, d);
        T s = new T(T.STICK); s.e = rs; s.cx = .756f * W(); s.cy = .833f * H();
        s.vx = .86f; s.vy = -.52f; s.ox = s.cx; s.oy = s.cy;
        touches.put(n, s);
        changed();
    }

    private El find(String id) { for (El e : els) if (e.id.equals(id)) return e; return null; }

    // ---------- saídas (com atraso e "só ao soltar") ----------

    private void later(int d, Runnable r) {
        if (d <= 0) { r.run(); return; }
        final int g = gen;
        postDelayed(() -> { if (g == gen) r.run(); }, d);
    }

    /**
     * Aperta (on) ou solta as funções de um botão, cada uma depois do seu atraso. As marcadas
     * "só ao soltar" não fazem nada ao apertar: ao soltar, dão um toque de relMs.
     */
    private void press(El e, boolean on) {
        for (Out u : e.outs) {
            if (u.rel) {
                if (!on) { later(u.d, () -> outSet(u.o, true)); later(u.d + e.relMs, () -> outSet(u.o, false)); }
            } else later(u.d, () -> outSet(u.o, on));
        }
    }

    private void outSet(String o, boolean on) {
        int d = on ? 1 : -1;
        int n;
        try { n = Integer.parseInt(o.substring(2)); } catch (Exception ex) { return; }
        switch (o.charAt(0)) {
            case 'p': if (n >= 0 && n < 16) pcount[n] = Math.max(0, pcount[n] + d); changed(); break;
            case 'd': { int i = Integer.numberOfTrailingZeros(n); if (i < 4) dcount[i] = Math.max(0, dcount[i] + d); changed(); break; }
            case 'k': {
                Integer old = kcount.get(n);
                int c = Math.max(0, (old == null ? 0 : old) + d);
                if (c == 0) kcount.remove(n); else kcount.put(n, c);
                sendKeys();
                break;
            }
            case 'm': { int i = Integer.numberOfTrailingZeros(n); if (i < 3) mcount[i] = Math.max(0, mcount[i] + d); host.onMouse(mouseBits(), 0, 0, 0); break; }
            case 'w': if (on) host.onMouse(mouseBits(), 0, 0, n); break;
        }
    }

    // ---------- geometria ----------

    private float W() { return getWidth(); }
    private float H() { return getHeight(); }
    private float cx(El e) { return e.x * W(); }
    private float cy(El e) { return e.y * H(); }
    private float rad(El e) { return e.s * H() / 2; }
    private float stickR(El e) { return e.s * H() * .38f; }    // anel do analógico quando aparece

    private void areaRect(El e, RectF r) {
        float h = e.s * H(), w = h * e.aspect;
        r.set(cx(e) - w / 2, cy(e) - h / 2, cx(e) + w / 2, cy(e) + h / 2);
    }

    private float hitScore(El e, float x, float y) {
        float dx = x - cx(e), dy = y - cy(e);
        if (e.kind == El.AREA) {
            areaRect(e, rf);
            return rf.contains(x, y) ? .99f : -1;
        }
        if (e.kind == El.TRIG) {
            float hw = e.s * H() * e.aspect / 2 * 1.15f, hh = e.s * H() / 2 * 1.12f;
            if (Math.abs(dx) > hw || Math.abs(dy) > hh) return -1;
            return Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
        }
        float r = rad(e) * (e.kind == El.DPAD ? 1.05f : 1.15f);
        float d = (float) Math.hypot(dx, dy) / r;
        return d <= 1 ? d : -1;
    }

    /** Controle embaixo do dedo. No jogo, analógicos e áreas ficam de fora (eles usam espaço livre). */
    private El hit(float x, float y, boolean editing) {
        El best = null; float bs = 9;
        for (El e : els) {
            if (e.hidden && !editing) continue;
            if (!editing && (e.kind == El.STICK || e.kind == El.AREA)) continue;
            float s = hitScore(e, x, y);
            if (s >= 0 && s < bs) { bs = s; best = e; }
        }
        return best;
    }

    private El areaAt(float x, float y) {
        for (int i = els.size() - 1; i >= 0; i--) {
            El e = els.get(i);
            if (e.kind == El.AREA && !e.hidden && hitScore(e, x, y) >= 0) return e;
        }
        return null;
    }

    private void tabRect(RectF r) {
        float w = .096f * H(), top = .838f * H();
        r.set(W() / 2 - w / 2, top, W() / 2 + w / 2, H() + 20 * dp);
    }

    /** Itens do menu do botão central: 0 = personalizar, 1 = teclado, 2 = mouse, 3 = giroscópio, 4 = jogadores. */
    private static final float[] MENU_ANG = { 172, 131, 90, 49, 8 };
    private static final float MENU_R = 2.1f;

    private float menuItemX(int i) { return cx(menuEl) + (float) Math.cos(Math.toRadians(MENU_ANG[i])) * rad(menuEl) * MENU_R; }
    private float menuItemY(int i) { return cy(menuEl) + (float) Math.sin(Math.toRadians(MENU_ANG[i])) * rad(menuEl) * MENU_R; }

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
        if (frameOnly) return false;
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
        if (menuOpen) {
            for (int i = 0; i < MENU_ANG.length; i++)
                if (Math.hypot(x - menuItemX(i), y - menuItemY(i)) < rad(menuEl) * .72f) {
                    menuOpen = false; host.buzz(2);
                    if (host.onMenuItem(i)) { invalidate(); return; }
                    switch (i) {
                        case 0: setMode(EDIT); break;
                        case 1: setMode(KEYS); break;
                        case 2: setMode(MOUSE); break;
                        case 3: host.onGyroMenu(); break;
                        default: host.onPlayers();
                    }
                    invalidate(); return;
                }
            menuOpen = false; host.buzz(1); invalidate();
            if (hitScore(menuEl, x, y) >= 0) return;
        }
        El e = hit(x, y, false);
        if (e != null && e.kind == El.MENU) { touches.put(id, new T(T.MENU)); host.buzz(2); invalidate(); return; }
        if (e != null) {
            T t = new T(T.EL); t.e = e; t.ox = t.lx = x; t.oy = t.ly = y;
            if (e.cam) {
                // "mover a câmera enquanto segura": usa a sensibilidade da área de câmera embaixo do botão
                El area = areaAt(x, y);
                if (area == null) area = areaAt(cx(e), cy(e));
                t.sens = area != null ? area.sens : 1f;
            }
            touches.put(id, t);
            if (e.kind == El.DPAD) move(t, x, y); else press(e, true);
            host.buzz(2);
            changed();
            return;
        }
        tabRect(rf);
        if (rf.contains(x, y)) { touches.put(id, new T(T.TAB)); return; }
        El area = areaAt(x, y);
        if (area != null) {
            T t = new T(T.CAM); t.e = area; t.lx = x; t.ly = y; t.sens = area.sens;
            touches.put(id, t);
            return;
        }
        El st = x < W() / 2 ? ls : rs;
        if (st.hidden || stickBusy(st)) return;
        T t = new T(T.STICK); t.e = st; t.ox = x; t.oy = y;
        if (cfg.floating) {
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

    /** Movimento do dedo vira movimento exato do mouse (para quando o dedo para). */
    private void camMove(T t, float x, float y) {
        float s = t.sens * 1.4f / dp;
        t.vx += (x - t.lx) * s; t.vy += (y - t.ly) * s;
        t.lx = x; t.ly = y;
        int ix = (int) t.vx, iy = (int) t.vy;
        t.vx -= ix; t.vy -= iy;
        if (ix != 0 || iy != 0) host.onMouse(mouseBits(), ix, iy, 0);
    }

    private boolean move(T t, float x, float y) {
        switch (t.what) {
            case T.STICK: {
                float range = stickR(t.e) * .82f;
                float vx = (x - t.ox) / range, vy = (y - t.oy) / range, m = (float) Math.hypot(vx, vy);
                if (m > 1) { vx /= m; vy /= m; }
                t.vx = vx; t.vy = vy;
                return true;
            }
            case T.EL: {
                if (t.e.kind != El.DPAD) {
                    if (t.e.cam) camMove(t, x, y);
                    return false;
                }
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
            }
            case T.CAM:
                camMove(t, x, y);
                return false;
            case T.PAD: {
                float mx = (x - t.lx) / dp * 1.6f, my = (y - t.ly) / dp * 1.6f;
                t.lx = x; t.ly = y;
                if (Math.hypot(x - t.ox, y - t.oy) > 8 * dp) t.moved = true;
                t.vx += mx; t.vy += my;
                int ix = (int) t.vx, iy = (int) t.vy;
                t.vx -= ix; t.vy -= iy;
                if (ix != 0 || iy != 0) host.onMouse(mouseBits(), ix, iy, 0);
                return false;
            }
            case T.SCROLL: {
                t.acc += (t.ly - y);
                t.ly = y;
                float step = 22 * dp;
                while (Math.abs(t.acc) >= step) {
                    int w = t.acc > 0 ? 1 : -1;
                    host.onMouse(mouseBits(), 0, 0, w);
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
            case T.EL:
                if (t.e.kind != El.DPAD) press(t.e, false);
                break;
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
                host.onMouse(mouseBits(), 0, 0, 0);
                break;
            case T.PAD:
                if (!t.moved && SystemClock.uptimeMillis() - t.t0 < 250) {
                    host.onMouse(mouseBits() | 1, 0, 0, 0);
                    postDelayed(() -> host.onMouse(mouseBits(), 0, 0, 0), 35);
                    host.buzz(1);
                }
                break;
        }
    }

    private void changed() {
        hid.clear();
        for (int i = 0; i < 16; i++) if (pcount[i] > 0) hid.buttons |= 1 << i;
        for (int i = 0; i < 4; i++) if (dcount[i] > 0) hid.dpad |= 1 << i;
        for (int i = 0; i < touches.size(); i++) {
            T t = touches.valueAt(i);
            if (t.what == T.EL && t.e.kind == El.DPAD) hid.dpad |= t.dir;
            else if (t.what == T.STICK) {
                if (t.e == ls) { hid.lx = t.vx; hid.ly = t.vy; } else { hid.rx = t.vx; hid.ry = t.vy; }
            }
        }
        hid.rx = clamp(hid.rx + gyroX, -1, 1);
        hid.ry = clamp(hid.ry + gyroY, -1, 1);
        hid.lx = clamp(hid.lx + steer, -1, 1);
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

    private void keyCloseRect() {
        closeBtn.set(kbPanel.right - 52 * dp, kbPanel.top + 6 * dp, kbPanel.right - 8 * dp, kbPanel.top + 44 * dp);
    }

    private void keyDown(int id, float x, float y) {
        keyCloseRect();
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

    /** Junta as teclas do teclado na tela com as teclas seguradas por botões. */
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
        for (int c : kcount.keySet()) {
            if (c >= 0xE0 && c <= 0xE7) mods |= 1 << (c - 0xE0);
            else if (!codes.contains(c)) codes.add(c);
        }
        int[] a = new int[Math.min(6, codes.size())];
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
            host.onMouse(mouseBits(), 0, 0, 0);
            host.buzz(2);
            invalidate();
            return;
        }
        if (mScroll.contains(x, y)) { T t = new T(T.SCROLL); t.ly = y; touches.put(id, t); invalidate(); return; }
        T t = new T(T.PAD); t.ox = t.lx = x; t.oy = t.ly = y; t.t0 = SystemClock.uptimeMillis();
        touches.put(id, t);
    }

    // ---------- modo personalizar ----------

    private void editTouch(MotionEvent ev) {
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: {
                float x = ev.getX(), y = ev.getY();
                for (int i = 0; i < bar.length; i++) if (bar[i].contains(x, y)) { barAction(i); return; }
                sel = hit(x, y, true);
                if (sel != null) { dragId = ev.getPointerId(0); offX = x - cx(sel); offY = y - cy(sel); host.buzz(1); }
                pinch = false;
                invalidate();
                break;
            }
            case MotionEvent.ACTION_POINTER_DOWN:
                if (sel != null && ev.getPointerCount() == 2) {
                    pinch = true; dragId = -1;
                    pinchD0 = dist(ev); pinchS0 = sel.s; pinchA0 = sel.aspect;
                    pinchW0 = Math.abs(ev.getX(0) - ev.getX(1)); pinchH0 = Math.abs(ev.getY(0) - ev.getY(1));
                }
                break;
            case MotionEvent.ACTION_MOVE:
                if (sel == null) break;
                if (pinch && ev.getPointerCount() >= 2) {
                    if (sel.kind == El.AREA) {
                        float w = Math.abs(ev.getX(0) - ev.getX(1)), h = Math.abs(ev.getY(0) - ev.getY(1));
                        float h0 = pinchS0 * H(), w0 = h0 * pinchA0;
                        float nh = clamp(h0 + (h - pinchH0), .08f * H(), .98f * H());
                        float nw = clamp(w0 + (w - pinchW0), .08f * H(), .98f * W());
                        sel.s = nh / H(); sel.aspect = nw / nh;
                    } else {
                        float d = dist(ev);
                        if (pinchD0 > 10) sel.s = clamp(pinchS0 * d / pinchD0, .06f, .8f);
                    }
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

    private boolean barEnabled(int i) {
        switch (i) {
            case 1: case 2: return sel != null;
            case 3: return sel != null && sel.configurable();
            case 4: return sel != null && sel.kind != El.MENU;
            default: return true;
        }
    }

    private void barAction(int i) {
        if (!barEnabled(i)) return;
        host.buzz(1);
        switch (i) {
            case 0: mode = PLAY; sel = null; cache.clear(); host.onEditDone(); break;
            case 1: sel.s = clamp(sel.s / 1.1f, .06f, .9f); host.onEditChanged(); break;
            case 2: sel.s = clamp(sel.s * 1.1f, .06f, .9f); host.onEditChanged(); break;
            case 3: host.onFunction(sel); break;
            case 4:
                if (sel.custom) host.onDeleteAsk(sel);
                else { sel.hidden = !sel.hidden; host.onEditChanged(); }
                break;
            case 5: host.onAdd(sel); break;
            case 6: host.onOptions(); break;
            case 7: host.onResetAsk(); break;
        }
        invalidate();
    }

    // ---------- cores ----------

    /** Cor i (0 = escura, 1 = meio, 2 = clara) do tema dos LEDs. */
    private int led(int i) {
        int[] t = THEMES[cfg.theme];
        if (t != null) return t[i];
        float hue = (((SystemClock.uptimeMillis() - t0) / 40) % 360 + i * 50) % 360;
        return Color.HSVToColor(new float[] { (float) Math.floor(hue / 10) * 10, .85f, i == 0 ? .75f : 1f });
    }

    private String themeKey() { return cfg.theme + ":" + led(0) + ":" + led(2); }

    private Shader sh(String key, float size, Supplier<Shader> make) {
        String k = key + "@" + size;
        Shader s = cache.get(k);
        if (s != null) return s;
        if (cache.size() > 500) cache.clear();
        s = make.get();
        cache.put(k, s);
        return s;
    }

    // ---------- desenho ----------

    @Override
    protected void onDraw(Canvas c) {
        float W = W(), H = H();
        if (frameOnly) { drawFrame(c, W, H); if (cfg.ledAnim) postInvalidateDelayed(33); return; }
        // sobreposto: teclado ou mouse sozinhos, por cima do controle do script
        if (overlay && (mode == KEYS || mode == MOUSE)) { if (mode == KEYS) drawKeyboard(c); else drawMouse(c); return; }
        if (overlay) { if (mode == PLAY) drawOverlayTab(c); } else drawFrame(c, W, H);
        boolean dim = cfg.opacity < .99f && mode == PLAY;
        if (dim) c.saveLayerAlpha(0, 0, W, H, Math.round(cfg.opacity * 255));
        for (El e : els) if (e.kind == El.AREA && (!e.hidden || mode == EDIT)) drawArea(c, e);
        for (El st : new El[] { ls, rs }) {
            if (st.hidden && mode != EDIT) continue;
            if (stickTouch(st) == null) drawStickIdle(c, st, mode == EDIT && st.hidden ? .3f : 1f);
        }
        if (menuOpen) drawFan(c);
        for (El e : els) {
            if (e.kind == El.STICK || e.kind == El.AREA) continue;
            if (e.hidden && mode != EDIT) continue;
            c.save();
            c.translate(cx(e), cy(e));
            if (e.hidden) c.saveLayerAlpha(-W, -H, W, H, 80);
            boolean down = elTouch(e) != null;
            switch (e.kind) {
                case El.TRIG: drawTrig(c, e, down); break;
                case El.DPAD: drawDpad(c, e, dpadDir()); break;
                case El.MENU: drawMenuBtn(c, e); break;
                default: drawRound(c, e, down); break;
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
        if (cfg.ledAnim && !overlay && mode != KEYS && mode != MOUSE) postInvalidateDelayed(33);
    }

    private T elTouch(El e) {
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.EL && t.e == e) return t; }
        if (e.kind == El.MENU) for (int i = 0; i < touches.size(); i++) if (touches.valueAt(i).what == T.MENU) return touches.valueAt(i);
        return null;
    }

    private int dpadDir() {
        int d = 0;
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.EL && t.e.kind == El.DPAD) d |= t.dir; }
        for (int i = 0; i < 4; i++) if (dcount[i] > 0) d |= 1 << i;
        return d;
    }

    private T stickTouch(El st) {
        for (int i = 0; i < touches.size(); i++) { T t = touches.valueAt(i); if (t.what == T.STICK && t.e == st) return t; }
        return null;
    }

    private void drawFrame(Canvas c, float W, float H) {
        float key = W * 10000 + H;
        fill.setShader(sh("bg", key, () -> new LinearGradient(0, 0, 0, H,
                new int[] { 0xFF262626, 0xFF1D1D1D, 0xFF161616 }, null, Shader.TileMode.CLAMP)));
        c.drawRect(0, 0, W, H, fill);
        fill.setShader(sh("bgl", key, () -> new LinearGradient(0, 0, W * .05f, 0, 0xD0000000, 0x00000000, Shader.TileMode.CLAMP)));
        c.drawRect(0, 0, W * .05f, H, fill);
        fill.setShader(sh("bgr", key, () -> new LinearGradient(W, 0, W * .95f, 0, 0xD0000000, 0x00000000, Shader.TileMode.CLAMP)));
        c.drawRect(W * .95f, 0, W, H, fill);
        line.setColor(Color.WHITE);
        line.setShader(sh("top", key, () -> new LinearGradient(0, 0, W, 0,
                new int[] { 0x00FFFFFF, 0x55D0D0D0, 0x90E0E0E0, 0x55D0D0D0, 0x00FFFFFF }, null, Shader.TileMode.CLAMP)));
        line.setStrokeWidth(Math.max(1.5f * dp, H * .006f));
        c.drawLine(0, H * .011f, W, H * .011f, line);
        line.setShader(null);
        fill.setShader(sh("notch", key, () -> new LinearGradient(0, 0, 0, H * .17f, 0xFF2E2E2E, 0xFF202020, Shader.TileMode.CLAMP)));
        c.drawPath(notch, fill);
        fill.setShader(null);
        line.setColor(0xFF0B0B0B); line.setStrokeWidth(5 * dp);
        c.drawPath(ledNotch, line);
        // só o fundo: sem o texto de status e sem a aba de baixo (o controle fica por cima)
        if (frameOnly) { drawLed(c, ledNotch, "ln", 0f, 4200); drawLed(c, ledL, "ll", .3f, 2600); drawLed(c, ledR, "lr", .6f, 2600); return; }
        text.setTypeface(regular);
        text.setLetterSpacing(.22f);
        text.setTextSize(H * .042f);
        text.setColor(status == 2 ? 0xFF9A9A9A : 0xFF8A8A8A);
        String st = statusText.toUpperCase();
        while (text.measureText(st) > W * .24f && text.getTextSize() > 8 * dp) text.setTextSize(text.getTextSize() * .92f);
        c.drawText(st, W / 2, H * .095f, text);
        text.setLetterSpacing(0);
        fill.setColor(status == 2 ? 0xFF4FD27A : status == 1 ? 0xFFF5B428 : 0xFFE5484D);
        c.drawCircle(W / 2, H * .135f, 3 * dp, fill);
        tabRect(rf);
        fill.setColor(0xFF121212);
        c.drawRoundRect(rf, 14 * dp, 14 * dp, fill);
        float tx = rf.centerX(), tw = rf.width(), top = rf.top;
        line.setColor(Color.WHITE); line.setStrokeWidth(2.4f * dp);
        float cy1 = top + tw * .42f;
        c.drawLine(tx - tw * .17f, cy1 + tw * .08f, tx, cy1 - tw * .09f, line);
        c.drawLine(tx, cy1 - tw * .09f, tx + tw * .17f, cy1 + tw * .08f, line);
        drawTvIcon(c, tx, top + tw * 1.15f, tw * .3f, Color.WHITE);
        drawLed(c, ledNotch, "ln", 0f, 4200);
        drawLed(c, ledL, "ll", .3f, 2600);
        drawLed(c, ledR, "lr", .6f, 2600);
    }

    /** Sobreposto: só a abinha de baixo, que esconde os controles. */
    private void drawOverlayTab(Canvas c) {
        tabRect(rf);
        fill.setColor(0xA0121212);
        c.drawRoundRect(rf, 14 * dp, 14 * dp, fill);
        float tx = rf.centerX(), tw = rf.width(), top = rf.top;
        line.setColor(0xE0FFFFFF); line.setStrokeWidth(2.4f * dp);
        float cy1 = top + tw * .45f;
        c.drawLine(tx - tw * .17f, cy1 - tw * .08f, tx, cy1 + tw * .09f, line);
        c.drawLine(tx, cy1 + tw * .09f, tx + tw * .17f, cy1 - tw * .08f, line);
        text.setTypeface(regular); text.setTextSize(Math.max(9 * dp, tw * .17f)); text.setColor(0xC0FFFFFF);
        c.drawText("Ocultar", tx, top + tw * 1.05f, text);
    }

    private void drawTvIcon(Canvas c, float x, float y, float u, int col) {
        line.setColor(col); line.setStrokeWidth(Math.max(1.8f * dp, u * .14f));
        rf.set(x - u, y - u * .7f, x + u, y + u * .55f);
        c.drawRoundRect(rf, u * .2f, u * .2f, line);
        c.drawLine(x - u * .45f, y + u * .95f, x + u * .45f, y + u * .95f, line);
        rf.set(x - u * .45f, y - u * .35f, x + u * .45f, y + u * .55f);
        c.drawArc(rf, 225, 90, false, line);
        c.drawCircle(x, y + u * .22f, u * .06f, line);
    }

    private void drawLed(Canvas c, Path p, String key, float phase, long period) {
        pm.setPath(p, false);
        float len = pm.getLength();
        if (len <= 0) return;
        float[] a = new float[2], b = new float[2];
        pm.getPosTan(0, a, null); pm.getPosTan(len, b, null);
        final int c0 = led(0), c1 = led(1), c2 = led(2);
        line.setColor(Color.WHITE);
        line.setShader(sh(key + themeKey(), len, () -> new LinearGradient(a[0], a[1], b[0], b[1],
                new int[] { c0, c1, c2, c1, c0 }, null, Shader.TileMode.CLAMP)));
        line.setStrokeWidth(3.2f * dp);
        line.setAlpha(150);
        c.drawPath(p, line);
        line.setAlpha(255);
        if (!cfg.ledAnim) { line.setShader(null); return; }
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

    /** Área de câmera: retângulo tracejado bem apagado (mais visível ao personalizar). */
    private void drawArea(Canvas c, El e) {
        areaRect(e, rf);
        boolean ed = mode == EDIT;
        boolean active = false;
        for (int i = 0; i < touches.size(); i++) if (touches.valueAt(i).what == T.CAM && touches.valueAt(i).e == e) active = true;
        fill.setColor(ed ? 0x229A6CFF : active ? 0x14FFFFFF : 0x08FFFFFF);
        c.drawRoundRect(rf, 16 * dp, 16 * dp, fill);
        line.setPathEffect(new DashPathEffect(new float[] { 10 * dp, 8 * dp }, 0));
        line.setColor(ed ? 0xB0B9A6FF : active ? 0x60FFFFFF : 0x30FFFFFF);
        line.setStrokeWidth(1.6f * dp);
        c.drawRoundRect(rf, 16 * dp, 16 * dp, line);
        line.setPathEffect(null);
        float l = rf.left, t = rf.top;
        drawCursor(c, l + 18 * dp, t + 18 * dp, 8 * dp, ed ? 0xD0FFFFFF : 0x40FFFFFF);
        if (ed) {
            text.setTypeface(regular); text.setTextSize(12.5f * dp); text.setColor(0xD0FFFFFF);
            text.setTextAlign(Paint.Align.LEFT);
            c.drawText("Área de câmera (mouse)", l + 34 * dp, t + 23 * dp, text);
            text.setTextAlign(Paint.Align.CENTER);
        }
    }

    /** Botão redondo preto brilhante (A, B, X, Y, View, Menu, LTS, RTS e os botões novos). */
    private void drawRound(Canvas c, El e, boolean down) {
        float r = rad(e);
        glossy(c, "g", r);
        if (down) ring(c, r * .96f, Math.max(3f * dp, r * .085f));
        if (e.label.isEmpty() && (e.id.equals("view") || e.id.equals("start"))) { drawIcon(c, e.id, r); badges(c, e, r); return; }
        String lab = e.label.isEmpty() && !e.outs.isEmpty() ? Outs.shortLabel(e.outs.get(0).o) : e.label;
        int[] col;
        switch (lab) {
            case "A": col = new int[] { 0xFF9BE84A, 0xFF3E9E12 }; break;
            case "B": col = new int[] { 0xFFFF4A3E, 0xFFC0101A }; break;
            case "X": col = new int[] { 0xFF4CCBFF, 0xFF0A86E0 }; break;
            case "Y": col = new int[] { 0xFFFFF23A, 0xFFD2B800 }; break;
            default: col = new int[] { 0xFFC8C8C8, 0xFF8A8A8A };
        }
        float ts = lab.length() == 1 ? r * 1.0f : lab.length() <= 3 ? r * .6f : r * .46f;
        text.setTypeface(bold);
        text.setTextSize(ts);
        final int c0 = col[0], c1 = col[1];
        text.setShader(sh("t" + c0, ts, () -> new LinearGradient(0, -ts * .4f, 0, ts * .4f, c0, c1, Shader.TileMode.CLAMP)));
        text.setShadowLayer(r * .05f, 0, r * .04f, 0xC0000000);
        c.drawText(lab, 0, ts * .36f, text);
        text.setShader(null);
        text.clearShadowLayer();
        badges(c, e, r);
    }

    /** Bolinha no canto: botão com mais de uma função ou com "só ao soltar". */
    private void badges(Canvas c, El e, float r) {
        boolean rel = false;
        for (Out u : e.outs) if (u.rel) rel = true;
        if (e.outs.size() > 1 || rel) {
            fill.setColor(led(2));
            c.drawCircle(r * .62f, -r * .62f, Math.max(2.5f * dp, r * .1f), fill);
        }
    }

    private void glossy(Canvas c, String k, float r) {
        fill.setShader(sh(k + "s", r, () -> new RadialGradient(0, r * .08f, r * 1.25f,
                new int[] { 0xC0000000, 0x70000000, 0x00000000 }, new float[] { .72f, .86f, 1f }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, r * .08f, r * 1.25f, fill);
        fill.setShader(sh(k + "r", r, () -> new LinearGradient(0, -r, 0, r,
                new int[] { 0xFF6A6A6A, 0xFF242424, 0xFF050505 }, new float[] { 0, .45f, 1 }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, 0, r, fill);
        fill.setShader(sh(k + "f", r, () -> new RadialGradient(-r * .12f, -r * .42f, r * 1.4f,
                new int[] { 0xFF454545, 0xFF1C1C1C, 0xFF0A0A0A }, new float[] { 0, .5f, 1 }, Shader.TileMode.CLAMP)));
        c.drawCircle(0, 0, r * .9f, fill);
        fill.setShader(sh(k + "h", r, () -> new LinearGradient(0, -r * .86f, 0, -r * .05f, 0x38FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP)));
        rf.set(-r * .64f, -r * .86f, r * .64f, -r * .05f);
        c.drawOval(rf, fill);
        line.setShader(null);
        line.setColor(0x30FFFFFF); line.setStrokeWidth(Math.max(1, r * .03f));
        rf.set(-r * .86f, -r * .86f, r * .86f, r * .86f);
        c.drawArc(rf, 35, 110, false, line);
        fill.setShader(null);
    }

    private void ring(Canvas c, float r, float w) {
        final int c1 = led(1), c2 = led(2);
        line.setColor(Color.WHITE);
        line.setShader(sh("ring" + themeKey(), r, () -> new LinearGradient(-r, -r * .4f, r, r * .6f,
                new int[] { c1, c2 }, null, Shader.TileMode.CLAMP)));
        line.setStrokeWidth(w);
        c.drawCircle(0, 0, r, line);
        line.setShader(null);
    }

    private void drawIcon(Canvas c, String id, float r) {
        float u = r * .42f;
        line.setColor(0xFFF2F2F2); line.setStrokeWidth(Math.max(1.6f * dp, r * .09f));
        if (id.equals("view")) {
            rf.set(-u * .95f, -u * .62f, u * .25f, u * .22f);
            c.drawRoundRect(rf, u * .12f, u * .12f, line);
            fill.setColor(0xFF161616);
            rf.set(-u * .4f, -u * .2f, u * .95f, u * .72f);
            c.drawRoundRect(rf, u * .12f, u * .12f, fill);
            c.drawRoundRect(rf, u * .12f, u * .12f, line);
        } else {
            for (int i = -1; i <= 1; i++) c.drawLine(-u * .72f, i * u * .5f, u * .72f, i * u * .5f, line);
        }
    }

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
        trigPath(e, path, 2 * dp);
        fill.setPathEffect(round); line.setPathEffect(round);
        fill.setColor(0xB0000000);
        c.save(); c.translate(0, 3 * dp); c.drawPath(path, fill); c.restore();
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
            final int c1 = led(1), c2 = led(2);
            line.setColor(Color.WHITE);
            line.setShader(sh("tring" + top + themeKey(), h, () -> new LinearGradient(0, -h / 2, 0, h / 2,
                    new int[] { c1, c2 }, null, Shader.TileMode.CLAMP)));
            line.setStrokeWidth(Math.max(3 * dp, h * .028f));
            c.drawPath(path, line);
            line.setShader(null);
        }
        fill.setPathEffect(null); line.setPathEffect(null);
        float lx = 0;   // nome centralizado no gatilho
        String lab = e.label.isEmpty() && !e.outs.isEmpty() ? Outs.shortLabel(e.outs.get(0).o) : e.label;
        text.setTypeface(bold);
        text.setTextSize(h * (lab.length() <= 2 ? .26f : .2f));
        text.setColor(0xFFD2D2D2);
        text.setShadowLayer(2 * dp, 0, 1.5f * dp, 0xC0000000);
        c.drawText(lab, lx, h * .09f, text);
        text.clearShadowLayer();
        boolean rel = false;
        for (Out u : e.outs) if (u.rel) rel = true;
        if (e.outs.size() > 1 || rel) {
            fill.setColor(led(2));
            c.drawCircle(lx, -h * .28f, 3 * dp, fill);
        }
    }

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
                final int c1 = led(1), c2 = led(2);
                line.setColor(Color.WHITE);
                line.setShader(sh("dring" + themeKey(), r, () -> new LinearGradient(-w, -r * .8f, w, -r * .15f,
                        new int[] { c1, c2 }, null, Shader.TileMode.CLAMP)));
                line.setStrokeWidth(Math.max(2.5f * dp, r * .035f));
                c.drawPath(path, line);
                line.setShader(null);
            }
            fill.setPathEffect(null); line.setPathEffect(null);
            line.setColor(0xFFBDBDBD); line.setStrokeWidth(Math.max(1.4f * dp, r * .02f));
            float ay = -r * .64f;
            c.drawLine(-w * .45f, ay + w * .18f, 0, ay - w * .08f, line);
            c.drawLine(0, ay - w * .08f, w * .45f, ay + w * .18f, line);
            c.restore();
        }
    }

    private void drawMenuBtn(Canvas c, El e) {
        float r = rad(e);
        glossy(c, "m", r);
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

    private void drawFan(Canvas c) {
        float x = cx(menuEl), y = cy(menuEl), r = rad(menuEl), R = r * 3.05f;
        rf.set(x - R, y - R, x + R, y + R);
        fill.setShader(sh("fan" + x + "," + y, R, () -> new RadialGradient(x, y, R, new int[] { 0xF0141414, 0xE0181818, 0x00181818 },
                new float[] { 0, .85f, 1 }, Shader.TileMode.CLAMP)));
        c.drawArc(rf, -14, 208, true, fill);
        fill.setShader(null);
        line.setColor(0x40000000); line.setStrokeWidth(2 * dp);
        for (float a : new float[] { 151.5f, 110.5f, 69.5f, 28.5f }) {
            double rad = Math.toRadians(a);
            c.drawLine(x + (float) Math.cos(rad) * r * 1.1f, y + (float) Math.sin(rad) * r * 1.1f,
                    x + (float) Math.cos(rad) * R * .92f, y + (float) Math.sin(rad) * R * .92f, line);
        }
        String[] lab = { "Personalizar", "Teclado", "Mouse", "Giroscópio", "Jogadores" };
        for (int i = 0; i < MENU_ANG.length; i++) {
            float ix = menuItemX(i), iy = menuItemY(i), u = r * .26f;
            if (i == 0) drawSliders(c, ix, iy, u);
            else if (i == 1) drawKbIcon(c, ix, iy, u);
            else if (i == 2) drawCursor(c, ix, iy, u, 0xFFF0F0F0);
            else if (i == 3) drawWheel(c, ix, iy, u, cfg.gyro != 0 ? led(2) : 0xFFF0F0F0);
            else drawPlayers(c, ix, iy, u);
            text.setTypeface(regular); text.setTextSize(Math.max(10 * dp, r * .19f));
            text.setColor(i == 3 && cfg.gyro != 0 ? led(2) : 0xFFBDBDBD);
            c.drawText(i == 3 && cfg.gyro != 0 ? lab[i] + " ●" : lab[i], ix, iy + u * 2.2f, text);
        }
    }

    /** Ícone de volante (giroscópio). */
    private void drawWheel(Canvas c, float x, float y, float u, int col) {
        line.setColor(col); line.setStrokeWidth(Math.max(1.8f * dp, u * .16f));
        c.drawCircle(x, y, u, line);
        c.drawCircle(x, y, u * .28f, line);
        c.drawLine(x - u, y - u * .05f, x - u * .28f, y, line);
        c.drawLine(x + u * .28f, y, x + u, y - u * .05f, line);
        c.drawLine(x, y + u * .28f, x, y + u, line);
    }

    /** Ícone de duas pessoas (jogadores). */
    private void drawPlayers(Canvas c, float x, float y, float u) {
        fill.setColor(0xFFF0F0F0);
        line.setColor(0xFFF0F0F0); line.setStrokeWidth(Math.max(1.8f * dp, u * .16f));
        for (int k = -1; k <= 1; k += 2) {
            float px = x + k * u * .5f;
            c.drawCircle(px, y - u * .45f, u * .3f, fill);
            rf.set(px - u * .55f, y - u * .05f, px + u * .55f, y + u * 1.05f);
            c.drawArc(rf, 180, 180, true, fill);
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

    private void drawCursor(Canvas c, float x, float y, float u, int col) {
        path.reset();
        path.moveTo(x - u * .5f, y - u);
        path.lineTo(x - u * .5f, y + u * .55f);
        path.lineTo(x - u * .1f, y + u * .2f);
        path.lineTo(x + u * .2f, y + u * .9f);
        path.lineTo(x + u * .45f, y + u * .78f);
        path.lineTo(x + u * .15f, y + u * .1f);
        path.lineTo(x + u * .65f, y + u * .1f);
        path.close();
        fill.setColor(col);
        c.drawPath(path, fill);
    }

    private void drawStickIdle(Canvas c, El st, float a) {
        float x = cx(st), y = cy(st), R = rad(st) * .9f, r2 = R * .7f;
        c.save(); c.translate(x, y);
        if (a < 1) c.saveLayerAlpha(-R * 2, -R * 2, R * 2, R * 2, Math.round(a * 255));
        if (!cfg.floating) {
            float RR = stickR(st);
            line.setColor(0xFF3A3A3A); line.setStrokeWidth(3.5f * dp);
            c.drawCircle(0, 0, RR, line);
            drawKnob(c, 0, 0, RR * .82f);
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
        final int c1 = led(1), c2 = led(2);
        line.setColor(Color.WHITE);
        line.setShader(sh("sring" + themeKey(), R, () -> new SweepGradient(0, 0,
                new int[] { c2, c1, c2, c1, c2 }, null)));
        line.setStrokeWidth(Math.max(4 * dp, R * .045f));
        c.drawCircle(0, 0, R, line);
        line.setShader(null);
        drawKnob(c, t.vx * R * .82f, t.vy * R * .82f, R * .82f);
        c.restore();
    }

    private void drawKnob(Canvas c, float x, float y, float k) {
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

    // ---------- telas por cima: personalizar, teclado, mouse ----------

    private void drawEdit(Canvas c) {
        if (sel != null) {
            line.setColor(0xFF8C78FF); line.setStrokeWidth(3 * dp);
            if (sel.kind == El.AREA) {
                areaRect(sel, rf);
                rf.inset(-6 * dp, -6 * dp);
                c.drawRoundRect(rf, 20 * dp, 20 * dp, line);
            } else {
                c.save(); c.translate(cx(sel), cy(sel));
                if (sel.kind == El.TRIG) {
                    line.setPathEffect(new CornerPathEffect(12 * dp));
                    trigPath(sel, path, 8 * dp); c.drawPath(path, line);
                    line.setPathEffect(null);
                } else c.drawCircle(0, 0, rad(sel) + 8 * dp, line);
                c.restore();
            }
        }
        barLab[0] = "Concluir"; barLab[1] = "−"; barLab[2] = "+";
        barLab[3] = sel != null && sel.kind == El.AREA ? "Ajustes" : "Função";
        barLab[4] = sel != null && sel.custom ? "Excluir" : sel != null && sel.hidden ? "Mostrar" : "Ocultar";
        barLab[5] = "Adicionar"; barLab[6] = "Opções"; barLab[7] = "Restaurar";
        float h = 40 * dp, gap = 7 * dp, top = H() * .50f, pad = 13 * dp, ts = 14 * dp;
        text.setTypeface(bold);
        float total;
        float[] w = new float[barLab.length];
        do {
            text.setTextSize(ts);
            total = 0;
            for (int i = 0; i < barLab.length; i++) { w[i] = Math.max(h, text.measureText(barLab[i]) + pad * 2); total += w[i] + (i > 0 ? gap : 0); }
            if (total <= W() * .97f || ts <= 8 * dp) break;
            ts *= .92f; pad *= .9f;
        } while (true);
        float x = (W() - total) / 2;
        // fundo sólido atrás da barra e da dica
        fill.setColor(0xF0101012);
        rf.set(x - 10 * dp, top - 8 * dp, x + total + 10 * dp, top + h + 30 * dp);
        c.drawRoundRect(rf, 16 * dp, 16 * dp, fill);
        for (int i = 0; i < barLab.length; i++) {
            bar[i].set(x, top, x + w[i], top + h);
            boolean off = !barEnabled(i);
            fill.setColor(i == 0 ? led(1) : off ? 0xFF1E1E22 : 0xFF2C2C32);
            c.drawRoundRect(bar[i], 12 * dp, 12 * dp, fill);
            text.setColor(off ? Color.argb(110, 255, 255, 255) : Color.WHITE);
            c.drawText(barLab[i], bar[i].centerX(), bar[i].centerY() + text.getTextSize() * .36f, text);
            x += w[i] + gap;
        }
        text.setTypeface(regular);
        text.setTextSize(12.5f * dp);
        text.setColor(0xD0FFFFFF);
        String hint = sel == null ? "Toque num botão para escolher · arraste para mover"
                : sel.kind == El.AREA ? "Arraste para mover · pinça com dois dedos muda largura e altura"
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
        keyCloseRect();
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
                final int c1 = led(1), c2 = led(2);
                final float kw = k.r.width();
                line.setColor(Color.WHITE);
                line.setShader(sh("kring" + themeKey(), kw, () -> new LinearGradient(0, 0, kw, 0, c1, c2, Shader.TileMode.CLAMP)));
                line.setStrokeWidth(2.5f * dp);
                c.save(); c.translate(k.r.left, 0);
                rf.set(0, k.r.top, kw, k.r.bottom);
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
        rf.set(W() * .03f, H() * .2f, W() * .87f, H() * .66f);
        line.setColor(0xFF2E2E2E); line.setStrokeWidth(1.5f * dp);
        c.drawRoundRect(rf, 18 * dp, 18 * dp, line);
        float pcx = rf.centerX(), pcy = rf.centerY();
        drawCursor(c, pcx, pcy - 14 * dp, 16 * dp, 0xFFF0F0F0);
        text.setTypeface(regular); text.setTextSize(14 * dp); text.setColor(0xFF9A9A9A);
        c.drawText("Arraste para mover o mouse · toque rápido para clicar", pcx, pcy + 30 * dp, text);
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
        fill.setShader(sh("mb" + r.left + "," + r.top, h, () -> new LinearGradient(0, r.top, 0, r.bottom, 0xFF333333, 0xFF151515, Shader.TileMode.CLAMP)));
        c.drawRoundRect(r, 16 * dp, 16 * dp, fill);
        fill.setShader(null);
        if (down) {
            final int c1 = led(1), c2 = led(2);
            line.setColor(Color.WHITE);
            line.setShader(sh("mring" + r.left + themeKey(), h, () -> new LinearGradient(r.left, 0, r.right, 0, c1, c2, Shader.TileMode.CLAMP)));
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
