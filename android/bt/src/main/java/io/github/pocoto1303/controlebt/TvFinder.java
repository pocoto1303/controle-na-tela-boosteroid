package io.github.pocoto1303.controlebt;

import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.widget.ArrayAdapter;

import java.util.ArrayList;
import java.util.List;

/**
 * "Procurar a TV pelo celular": o celular procura os aparelhos Bluetooth por perto, pareia com o escolhido e
 * conecta como controle. Serve para as TVs que não mostram o celular quando procuram controles: um celular se
 * anuncia como "telefone" (o Android não deixa nenhum app mudar isso) e muitas TVs só listam o que se anuncia
 * como controle. Pareando a partir do celular, a TV não precisa achá-lo.
 */
@SuppressWarnings("MissingPermission")
final class TvFinder {
    interface Host {
        AlertDialog.Builder finderDialog();
        void toast(String s);
        void connectTo(BluetoothDevice d);
    }

    private final Context ctx;
    private final Host host;
    private final BluetoothAdapter ad;
    private final List<BluetoothDevice> found = new ArrayList<>();
    private final List<String> labels = new ArrayList<>();
    private ArrayAdapter<String> list;
    private AlertDialog dlg;
    private BluetoothDevice pairing;
    private boolean listening;

    TvFinder(Context c, Host h, BluetoothAdapter a) { ctx = c; host = h; ad = a; }

    private final BroadcastReceiver rx = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
            if (BluetoothDevice.ACTION_FOUND.equals(a) && d != null) add(d);
            else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(a)) {
                if (dlg != null && dlg.isShowing()) dlg.setTitle(found.isEmpty()
                        ? "Nada encontrado. Deixe a TV na tela de parear Bluetooth e procure de novo."
                        : "Escolha a TV (busca terminada)");
            } else if (BluetoothDevice.ACTION_BOND_STATE_CHANGED.equals(a) && d != null && pairing != null
                    && d.getAddress().equals(pairing.getAddress())) {
                int st = i.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, BluetoothDevice.BOND_NONE);
                if (st == BluetoothDevice.BOND_BONDED) {
                    pairing = null;
                    host.toast("Pareado com " + name(d) + ". Conectando como controle…");
                    host.connectTo(d);
                    stop();
                } else if (st == BluetoothDevice.BOND_NONE) {
                    pairing = null;
                    host.toast("O pareamento não deu certo. Confirme o código na TV e tente de novo.");
                }
            }
        }
    };

    void start() {
        if (!listening) {
            IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_FOUND);
            f.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
            f.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED);
            ctx.registerReceiver(rx, f);
            listening = true;
        }
        found.clear(); labels.clear();
        list = new ArrayAdapter<>(ctx, android.R.layout.simple_list_item_1, labels);
        dlg = host.finderDialog().setTitle("Procurando aparelhos… (deixe a TV na tela de parear Bluetooth)")
                .setAdapter(list, null)
                .setPositiveButton("Procurar de novo", null)
                .setNegativeButton("Fechar", (x, w) -> stop())
                .create();
        dlg.setOnShowListener(x -> {
            dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> scan());
            dlg.getListView().setOnItemClickListener((p, v, pos, id) -> pick(found.get(pos)));
        });
        dlg.show();
        scan();
    }

    private void scan() {
        try {
            if (ad.isDiscovering()) ad.cancelDiscovery();
            if (!ad.startDiscovery()) { host.toast("Não deu para procurar. Ligue a localização do celular e tente de novo."); return; }
            if (dlg != null) dlg.setTitle("Procurando aparelhos… (deixe a TV na tela de parear Bluetooth)");
        } catch (Exception e) { host.toast("Não deu para procurar aparelhos."); }
    }

    private void add(BluetoothDevice d) {
        for (BluetoothDevice x : found) if (x.getAddress().equals(d.getAddress())) return;
        boolean tv = isTvLike(d);
        int at = tv ? 0 : found.size();   // TVs e PCs primeiro
        if (tv) { while (at < found.size() && isTvLike(found.get(at))) at++; }
        found.add(at, d);
        labels.add(at, label(d));
        if (list != null) list.notifyDataSetChanged();
    }

    private void pick(BluetoothDevice d) {
        try { ad.cancelDiscovery(); } catch (Exception ignored) { }
        if (d.getBondState() == BluetoothDevice.BOND_BONDED) { host.connectTo(d); stop(); return; }
        pairing = d;
        host.toast("Pareando com " + name(d) + "… Confirme o código na TV e no celular.");
        try { if (!d.createBond()) { pairing = null; host.toast("Não deu para parear com " + name(d) + "."); } }
        catch (Exception e) { pairing = null; host.toast("Não deu para parear."); }
    }

    void stop() {
        try { if (ad.isDiscovering()) ad.cancelDiscovery(); } catch (Exception ignored) { }
        if (dlg != null && dlg.isShowing()) dlg.dismiss();
        dlg = null;
        if (listening && pairing == null) { try { ctx.unregisterReceiver(rx); } catch (Exception ignored) { } listening = false; }
    }

    private static boolean isTvLike(BluetoothDevice d) {
        BluetoothClass c = d.getBluetoothClass();
        if (c == null) return false;
        int dev = c.getDeviceClass(), maj = c.getMajorDeviceClass();
        return dev == BluetoothClass.Device.AUDIO_VIDEO_VIDEO_DISPLAY_AND_LOUDSPEAKER || dev == BluetoothClass.Device.AUDIO_VIDEO_VIDEO_MONITOR
                || dev == BluetoothClass.Device.AUDIO_VIDEO_SET_TOP_BOX || dev == BluetoothClass.Device.AUDIO_VIDEO_VIDEO_GAMING_TOY
                || maj == BluetoothClass.Device.Major.COMPUTER;
    }

    private static String name(BluetoothDevice d) {
        String n = null;
        try { n = d.getName(); } catch (Exception ignored) { }
        return n == null || n.isEmpty() ? d.getAddress() : n;
    }

    private static String label(BluetoothDevice d) {
        BluetoothClass c = d.getBluetoothClass();
        String kind = "";
        if (c != null) {
            int maj = c.getMajorDeviceClass();
            if (isTvLike(d)) kind = maj == BluetoothClass.Device.Major.COMPUTER ? "  (computador)" : "  (TV)";
            else if (maj == BluetoothClass.Device.Major.PHONE) kind = "  (celular)";
            else if (maj == BluetoothClass.Device.Major.AUDIO_VIDEO) kind = "  (som/vídeo)";
        }
        String b = d.getBondState() == BluetoothDevice.BOND_BONDED ? "  · já pareado" : "";
        return name(d) + kind + b;
    }
}
