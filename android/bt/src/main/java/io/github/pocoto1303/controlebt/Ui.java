package io.github.pocoto1303.controlebt;

import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Typeface;
import android.text.InputFilter;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;

import java.util.function.Consumer;
import java.util.function.IntConsumer;
import java.util.function.IntFunction;

/** Pedacinhos de tela para as janelas de configuração (feitas em código, sem XML). */
final class Ui {
    final Context c;
    final float dp;

    Ui(AlertDialog.Builder b) {
        c = b.getContext();
        dp = c.getResources().getDisplayMetrics().density;
    }

    int px(float v) { return Math.round(v * dp); }

    LinearLayout col() {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(px(20), px(8), px(20), px(8));
        return l;
    }

    ScrollView scroll(View v) {
        ScrollView s = new ScrollView(c);
        s.addView(v);
        return s;
    }

    TextView title(String t) {
        TextView v = new TextView(c);
        v.setText(t);
        v.setTextSize(15);
        v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setPadding(0, px(16), 0, px(4));
        return v;
    }

    TextView note(String t) {
        TextView v = new TextView(c);
        v.setText(t);
        v.setTextSize(12.5f);
        v.setAlpha(.7f);
        v.setPadding(0, 0, 0, px(6));
        return v;
    }

    /** Controle deslizante com o valor escrito ao lado. */
    View slider(String label, int min, int max, int step, int value, IntFunction<String> fmt, IntConsumer onChange) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(0, px(6), 0, px(2));
        TextView t = new TextView(c);
        t.setTextSize(14);
        t.setText(label + ": " + fmt.apply(value));
        SeekBar s = new SeekBar(c);
        s.setMax((max - min) / step);
        s.setProgress((Math.max(min, Math.min(max, value)) - min) / step);
        s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar b, int p, boolean user) {
                int v = min + p * step;
                t.setText(label + ": " + fmt.apply(v));
                if (user) onChange.accept(v);
            }
            @Override public void onStartTrackingTouch(SeekBar b) { }
            @Override public void onStopTrackingTouch(SeekBar b) { }
        });
        l.addView(t);
        l.addView(s);
        return l;
    }

    Switch toggle(String label, boolean value, Consumer<Boolean> onChange) {
        Switch s = new Switch(c);
        s.setText(label);
        s.setTextSize(14);
        s.setChecked(value);
        s.setPadding(0, px(8), 0, px(8));
        s.setOnCheckedChangeListener((b, v) -> onChange.accept(v));
        return s;
    }

    Button button(String label, Runnable onClick) {
        Button b = new Button(c);
        b.setText(label);
        b.setAllCaps(false);
        b.setOnClickListener(v -> onClick.run());
        return b;
    }

    /** Linha com vários botões lado a lado. */
    LinearLayout row(View... views) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        for (View v : views) l.addView(v, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        return l;
    }

    EditText edit(String value, String hint, int max) {
        EditText e = new EditText(c);
        e.setText(value);
        e.setHint(hint);
        e.setSingleLine(true);
        e.setFilters(new InputFilter[] { new InputFilter.LengthFilter(max) });
        return e;
    }

    /** Cartão com fundo levemente diferente (para cada função do botão). */
    LinearLayout card() {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(px(12), px(6), px(12), px(6));
        l.setBackgroundColor(0x18FFFFFF);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, px(6), 0, px(6));
        l.setLayoutParams(lp);
        return l;
    }
}
