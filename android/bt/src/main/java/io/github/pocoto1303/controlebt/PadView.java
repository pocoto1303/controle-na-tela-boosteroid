package io.github.pocoto1303.controlebt;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.util.SparseArray;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Tela do controle: desenha os botões, lê os toques e tem o modo de edição (mover e redimensionar). */
final class PadView extends View {

    /** Um controle na tela (botão, analógico ou direcional). Posição em fração da tela, tamanho em fração da altura. */
    static final class El {
        static final int BTN = 0, STICK = 1, DPAD = 2;
        final String id, label;
        final int type, bit, color;
        final boolean pill;
        final float dx, dy, ds;
        float x, y, s;
        boolean hidden;

        El(String id, int type, String label, int bit, float x, float y, float s, boolean pill, int color) {
            this.id = id; this.type = type; this.label = label; this.bit = bit;
            this.dx = x; this.dy = y; this.ds = s; this.pill = pill; this.color = color;
            reset();
        }

        void reset() { x = dx; y = dy; s = ds; hidden = false; }
    }

    /** Um dedo na tela e o que ele está segurando. */
    private static final class T {
        final El e;
        final float ox, oy;
        float vx, vy;
        int dir;

        T(El e, float x, float y) { this.e = e; ox = x; oy = y; }
    }

    interface Host {
        void onPad(Hid state);      // o estado do controle mudou
        void onGear();              // tocou na engrenagem
        void onEditChanged();       // layout mudou (salvar)
        void onEditDone();          // saiu do modo de edição
        void onResetAsk();          // pediu para restaurar o padrão
        void buzz();                // vibração curta
    }

    private static final int WHITE = Color.WHITE;
    final List<El> els = new ArrayList<>();
    private final SparseArray<T> touches = new SparseArray<>();
    private final Hid hid = new Hid();
    private final Host host;
    private final float dp;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG),
            text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rf = new RectF();

    float opacity = 1f;
    int status = 0;                 // 0 = desconectado, 1 = pronto (esperando a TV), 2 = conectado
    String statusText = "";
    private boolean edit;
    private El sel;
    private int dragId = -1, gearId = -1;
    private float offX, offY, pinchD0, pinchS0;
    private boolean pinch;
    private final RectF[] bar = new RectF[5];
    private static final String[] BAR = { "Concluir", "−", "+", "Ocultar", "Restaurar" };

    PadView(Context c, Host host) {
        super(c);
        this.host = host;
        dp = c.getResources().getDisplayMetrics().density;
        for (int i = 0; i < bar.length; i++) bar[i] = new RectF();
        text.setTextAlign(Paint.Align.CENTER);
        text.setFakeBoldText(true);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
        setBackgroundColor(Color.rgb(8, 10, 14));
        // layout padrão (x e y em fração da tela; tamanho em fração da altura)
        int g = Color.rgb(108, 200, 60), r = Color.rgb(235, 80, 70), b = Color.rgb(70, 150, 245), y = Color.rgb(245, 200, 50);
        add(new El("lt", El.BTN, "LT", Hid.LT, .08f, .13f, .15f, true, WHITE));
        add(new El("lb", El.BTN, "LB", Hid.LB, .21f, .13f, .15f, true, WHITE));
        add(new El("rb", El.BTN, "RB", Hid.RB, .79f, .13f, .15f, true, WHITE));
        add(new El("rt", El.BTN, "RT", Hid.RT, .92f, .13f, .15f, true, WHITE));
        add(new El("view", El.BTN, "", Hid.VIEW, .40f, .30f, .12f, false, WHITE));
        add(new El("home", El.BTN, "", Hid.HOME, .50f, .30f, .13f, false, WHITE));
        add(new El("menu", El.BTN, "", Hid.MENU, .60f, .30f, .12f, false, WHITE));
        add(new El("ls", El.STICK, "", 0, .15f, .52f, .40f, false, WHITE));
        add(new El("dpad", El.DPAD, "", 0, .33f, .80f, .32f, false, WHITE));
        add(new El("rs", El.STICK, "", 0, .67f, .78f, .34f, false, WHITE));
        add(new El("l3", El.BTN, "L3", Hid.L3, .06f, .86f, .12f, false, WHITE));
        add(new El("r3", El.BTN, "R3", Hid.R3, .51f, .84f, .12f, false, WHITE));
        add(new El("a", El.BTN, "A", Hid.A, .865f, .72f, .17f, false, g));
        add(new El("b", El.BTN, "B", Hid.B, .945f, .54f, .17f, false, r));
        add(new El("x", El.BTN, "X", Hid.X, .785f, .54f, .17f, false, b));
        add(new El("y", El.BTN, "Y", Hid.Y, .865f, .36f, .17f, false, y));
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
                    e.hidden = o.optBoolean("h", false);
                }
            }
        } catch (Exception ignored) { }
        invalidate();
    }

    void resetLayout() { for (El e : els) e.reset(); sel = null; invalidate(); host.onEditChanged(); }

    void setEdit(boolean on) {
        edit = on; sel = null; dragId = -1; pinch = false;
        touches.clear(); changed();
    }

    boolean isEdit() { return edit; }

    void releaseAll() { touches.clear(); changed(); }

    // ---------- geometria ----------

    private float W() { return getWidth(); }
    private float H() { return getHeight(); }
    private float cx(El e) { return e.x * W(); }
    private float cy(El e) { return e.y * H(); }
    private float rad(El e) { return e.s * H() / 2; }
    private float pillW(El e) { return e.s * H() * 1.35f; }
    private float pillH(El e) { return e.s * H() * .72f; }
    private float gearX() { return W() / 2; }
    private float gearY() { return 26 * dp; }
    private float gearR() { return 17 * dp; }

    /** Distância "normalizada" do toque ao controle (< 1 = em cima dele), ou -1 se fora. */
    private float hitScore(El e, float x, float y) {
        float dx = x - cx(e), dy = y - cy(e);
        if (e.pill) {
            float hw = pillW(e) / 2 * 1.15f, hh = pillH(e) / 2 * 1.3f;
            if (Math.abs(dx) > hw || Math.abs(dy) > hh) return -1;
            return Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
        }
        float r = rad(e) * (e.type == El.BTN ? 1.15f : 1.1f);
        float d = (float) Math.hypot(dx, dy) / r;
        return d <= 1 ? d : -1;
    }

    private El find(float x, float y, boolean withHidden) {
        El best = null; float bs = 9;
        for (El e : els) {
            if (e.hidden && !withHidden) continue;
            float s = hitScore(e, x, y);
            if (s >= 0 && s < bs) { bs = s; best = e; }
        }
        return best;
    }

    private boolean onGear(float x, float y) {
        return Math.hypot(x - gearX(), y - gearY()) < gearR() * 1.6f;
    }

    // ---------- toques ----------

    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        if (edit) { editTouch(ev); return true; }
        int a = ev.getActionMasked();
        switch (a) {
            case MotionEvent.ACTION_DOWN:
            case MotionEvent.ACTION_POINTER_DOWN: {
                int i = ev.getActionIndex(), id = ev.getPointerId(i);
                float x = ev.getX(i), y = ev.getY(i);
                El e = find(x, y, false);
                if (e == null) { if (onGear(x, y)) gearId = id; break; }
                T t = new T(e, x, y);
                touches.put(id, t);
                move(t, x, y);
                if (e.type == El.BTN) host.buzz();
                changed();
                break;
            }
            case MotionEvent.ACTION_MOVE: {
                boolean any = false;
                for (int i = 0; i < ev.getPointerCount(); i++) {
                    T t = touches.get(ev.getPointerId(i));
                    if (t != null && t.e.type != El.BTN) { move(t, ev.getX(i), ev.getY(i)); any = true; }
                }
                if (any) changed();
                break;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_POINTER_UP: {
                int i = ev.getActionIndex(), id = ev.getPointerId(i);
                if (id == gearId) { gearId = -1; if (onGear(ev.getX(i), ev.getY(i))) host.onGear(); }
                if (touches.get(id) != null) { touches.remove(id); changed(); }
                break;
            }
            case MotionEvent.ACTION_CANCEL:
                gearId = -1; touches.clear(); changed();
                break;
        }
        return true;
    }

    private void move(T t, float x, float y) {
        El e = t.e;
        if (e.type == El.STICK) {
            // a bolinha acompanha o dedo a partir de onde ele encostou (não pula para o dedo)
            float range = rad(e) * .75f;
            float vx = (x - t.ox) / range, vy = (y - t.oy) / range, m = (float) Math.hypot(vx, vy);
            if (m > 1) { vx /= m; vy /= m; }
            t.vx = vx; t.vy = vy;
        } else if (e.type == El.DPAD) {
            float dx = x - cx(e), dy = y - cy(e), d = (float) Math.hypot(dx, dy);
            int dir = 0;
            if (d > rad(e) * .18f) {
                float nx = dx / d, ny = dy / d;
                if (ny < -.38f) dir |= Hid.UP;
                if (ny > .38f) dir |= Hid.DOWN;
                if (nx < -.38f) dir |= Hid.LEFT;
                if (nx > .38f) dir |= Hid.RIGHT;
            }
            if ((dir & ~t.dir) != 0) host.buzz();
            t.dir = dir;
        }
    }

    private void changed() {
        hid.clear();
        for (int i = 0; i < touches.size(); i++) {
            T t = touches.valueAt(i);
            El e = t.e;
            if (e.type == El.BTN) hid.buttons |= 1 << e.bit;
            else if (e.type == El.DPAD) hid.dpad |= t.dir;
            else if (e.id.equals("ls")) { hid.lx = t.vx; hid.ly = t.vy; }
            else { hid.rx = t.vx; hid.ry = t.vy; }
        }
        host.onPad(hid);
        invalidate();
    }

    private T touchOf(El e) {
        for (int i = 0; i < touches.size(); i++) if (touches.valueAt(i).e == e) return touches.valueAt(i);
        return null;
    }

    // ---------- modo de edição ----------

    private void editTouch(MotionEvent ev) {
        int a = ev.getActionMasked();
        switch (a) {
            case MotionEvent.ACTION_DOWN: {
                float x = ev.getX(), y = ev.getY();
                for (int i = 0; i < bar.length; i++) if (bar[i].contains(x, y)) { barAction(i); return; }
                sel = find(x, y, true);
                if (sel != null) { dragId = ev.getPointerId(0); offX = x - cx(sel); offY = y - cy(sel); }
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
        switch (i) {
            case 0: edit = false; sel = null; host.onEditDone(); break;
            case 1: if (sel != null) { sel.s = clamp(sel.s / 1.12f, .06f, .8f); host.onEditChanged(); } break;
            case 2: if (sel != null) { sel.s = clamp(sel.s * 1.12f, .06f, .8f); host.onEditChanged(); } break;
            case 3: if (sel != null) { sel.hidden = !sel.hidden; host.onEditChanged(); } break;
            case 4: host.onResetAsk(); break;
        }
        invalidate();
    }

    // ---------- desenho ----------

    @Override
    protected void onDraw(Canvas c) {
        float op = edit ? 1f : opacity;
        for (El e : els) {
            if (e.hidden && !edit) continue;
            float alpha = e.hidden ? .3f : op;
            T t = touchOf(e);
            if (e.type == El.STICK) drawStick(c, e, t, alpha);
            else if (e.type == El.DPAD) drawDpad(c, e, t == null ? 0 : t.dir, alpha);
            else drawButton(c, e, t != null, alpha);
            if (edit && e == sel) {
                line.setColor(Color.rgb(140, 120, 255)); line.setStrokeWidth(3 * dp);
                if (e.pill) { box(e, 8 * dp); c.drawRoundRect(rf, rf.height() / 2, rf.height() / 2, line); }
                else c.drawCircle(cx(e), cy(e), rad(e) + 8 * dp, line);
            }
        }
        if (edit) drawBar(c); else drawGear(c);
    }

    private void box(El e, float grow) {
        float w = pillW(e) / 2 + grow, h = pillH(e) / 2 + grow;
        rf.set(cx(e) - w, cy(e) - h, cx(e) + w, cy(e) + h);
    }

    private void drawButton(Canvas c, El e, boolean down, float a) {
        float x = cx(e), y = cy(e), r = rad(e);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(down ? Color.argb((int) (150 * a), 255, 255, 255) : Color.argb((int) (110 * a), 20, 22, 30));
        line.setColor(Color.argb((int) (210 * a), 255, 255, 255));
        line.setStrokeWidth(2 * dp);
        if (e.pill) {
            box(e, 0);
            c.drawRoundRect(rf, rf.height() / 2, rf.height() / 2, fill);
            c.drawRoundRect(rf, rf.height() / 2, rf.height() / 2, line);
        } else {
            c.drawCircle(x, y, r, fill);
            c.drawCircle(x, y, r, line);
        }
        int col = down ? Color.rgb(15, 15, 20) : e.color;
        if (e.label.isEmpty()) { drawIcon(c, e, Color.argb((int) (255 * a), Color.red(col), Color.green(col), Color.blue(col))); return; }
        text.setColor(Color.argb((int) (255 * a), Color.red(col), Color.green(col), Color.blue(col)));
        float ts = (e.pill ? pillH(e) * .5f : r * .8f);
        text.setTextSize(ts);
        c.drawText(e.label, x, y + ts * .36f, text);
    }

    private void drawIcon(Canvas c, El e, int col) {
        float x = cx(e), y = cy(e), u = rad(e) * .42f;
        line.setColor(col); line.setStrokeWidth(Math.max(1.5f * dp, u * .22f));
        switch (e.id) {
            case "view": // duas janelinhas
                rf.set(x - u * .9f, y - u * .7f, x + u * .3f, y + u * .3f);
                c.drawRoundRect(rf, u * .15f, u * .15f, line);
                path.reset();
                path.moveTo(x - u * .3f, y + u * .7f); path.lineTo(x + u * .9f, y + u * .7f);
                path.lineTo(x + u * .9f, y - u * .3f);
                c.drawPath(path, line);
                break;
            case "menu": // três linhas
                for (int i = -1; i <= 1; i++) c.drawLine(x - u * .8f, y + i * u * .55f, x + u * .8f, y + i * u * .55f, line);
                break;
            default: // casinha
                path.reset();
                path.moveTo(x - u, y - u * .05f); path.lineTo(x, y - u); path.lineTo(x + u, y - u * .05f);
                path.moveTo(x - u * .7f, y - u * .3f); path.lineTo(x - u * .7f, y + u * .85f);
                path.lineTo(x + u * .7f, y + u * .85f); path.lineTo(x + u * .7f, y - u * .3f);
                c.drawPath(path, line);
        }
    }

    private void drawStick(Canvas c, El e, T t, float a) {
        float x = cx(e), y = cy(e), r = rad(e);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(Color.argb((int) (90 * a), 20, 22, 30));
        c.drawCircle(x, y, r, fill);
        line.setColor(Color.argb((int) (190 * a), 255, 255, 255)); line.setStrokeWidth(2 * dp);
        c.drawCircle(x, y, r, line);
        float kx = x, ky = y;
        if (t != null) { kx += t.vx * r * .55f; ky += t.vy * r * .55f; }
        fill.setColor(Color.argb((int) ((t != null ? 200 : 150) * a), 255, 255, 255));
        c.drawCircle(kx, ky, r * .38f, fill);
    }

    private void drawDpad(Canvas c, El e, int dir, float a) {
        float x = cx(e), y = cy(e), r = rad(e), w = r * .36f;
        int[] bits = { Hid.UP, Hid.RIGHT, Hid.DOWN, Hid.LEFT };
        for (int i = 0; i < 4; i++) {
            c.save();
            c.rotate(i * 90, x, y);
            rf.set(x - w, y - r, x + w, y - w * .9f);
            boolean on = (dir & bits[i]) != 0;
            fill.setStyle(Paint.Style.FILL);
            fill.setColor(on ? Color.argb((int) (170 * a), 255, 255, 255) : Color.argb((int) (110 * a), 20, 22, 30));
            c.drawRoundRect(rf, w * .4f, w * .4f, fill);
            line.setColor(Color.argb((int) (200 * a), 255, 255, 255)); line.setStrokeWidth(2 * dp);
            c.drawRoundRect(rf, w * .4f, w * .4f, line);
            // setinha
            fill.setColor(on ? Color.argb((int) (255 * a), 15, 15, 20) : Color.argb((int) (230 * a), 255, 255, 255));
            path.reset();
            float ay = y - r * .7f;
            path.moveTo(x, ay - w * .35f); path.lineTo(x + w * .4f, ay + w * .2f); path.lineTo(x - w * .4f, ay + w * .2f);
            path.close();
            c.drawPath(path, fill);
            c.restore();
        }
    }

    private void drawGear(Canvas c) {
        float x = gearX(), y = gearY(), r = gearR();
        int col = Color.argb((int) (200 * Math.max(opacity, .5f)), 255, 255, 255);
        line.setColor(col); line.setStrokeWidth(2 * dp);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(Color.argb(110, 20, 22, 30));
        c.drawCircle(x, y, r, fill);
        // engrenagem: anel com 8 dentes
        float g = r * .5f;
        c.drawCircle(x, y, g * .45f, line);
        for (int i = 0; i < 8; i++) {
            double ang = i * Math.PI / 4;
            float sx = (float) Math.cos(ang), sy = (float) Math.sin(ang);
            c.drawLine(x + sx * g * .72f, y + sy * g * .72f, x + sx * g * 1.05f, y + sy * g * 1.05f, line);
        }
        c.drawCircle(x, y, g * .75f, line);
        // bolinha de status
        fill.setColor(status == 2 ? Color.rgb(80, 210, 110) : status == 1 ? Color.rgb(245, 180, 40) : Color.rgb(235, 80, 70));
        c.drawCircle(x + r * .75f, y - r * .75f, 4.5f * dp, fill);
        if (status != 2) {
            text.setFakeBoldText(false);
            text.setTextSize(13 * dp);
            text.setColor(Color.argb(200, 255, 255, 255));
            c.drawText(statusText, x, y + r + 20 * dp, text);
            text.setFakeBoldText(true);
        }
    }

    private void drawBar(Canvas c) {
        float h = 40 * dp, gap = 8 * dp, top = 8 * dp, pad = 16 * dp;
        text.setTextSize(15 * dp);
        BAR[3] = sel != null && sel.hidden ? "Mostrar" : "Ocultar";
        float total = 0;
        float[] w = new float[BAR.length];
        for (int i = 0; i < BAR.length; i++) { w[i] = Math.max(h, text.measureText(BAR[i]) + pad * 2); total += w[i] + (i > 0 ? gap : 0); }
        float x = (W() - total) / 2;
        for (int i = 0; i < BAR.length; i++) {
            bar[i].set(x, top, x + w[i], top + h);
            boolean off = (i >= 1 && i <= 3) && sel == null;
            fill.setStyle(Paint.Style.FILL);
            fill.setColor(i == 0 ? Color.rgb(124, 108, 255) : Color.argb(off ? 120 : 235, 40, 42, 52));
            c.drawRoundRect(bar[i], 12 * dp, 12 * dp, fill);
            text.setColor(off ? Color.argb(110, 255, 255, 255) : WHITE);
            c.drawText(BAR[i], bar[i].centerX(), bar[i].centerY() + 5.5f * dp, text);
            x += w[i] + gap;
        }
        text.setFakeBoldText(false);
        text.setTextSize(13 * dp);
        text.setColor(Color.argb(190, 255, 255, 255));
        String hint = sel == null ? "Toque num botão para escolher. Arraste para mover."
                : "Arraste para mover · Pinça com dois dedos ou − / + para o tamanho";
        c.drawText(hint, W() / 2, top + h + 22 * dp, text);
        text.setFakeBoldText(true);
    }

    static float clamp(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
}
