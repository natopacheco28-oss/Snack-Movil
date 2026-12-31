package com.snackmovil.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Servidor TCP local de la Caja. Permite que meseros y cocina se conecten por Wi-Fi
 * sin necesidad de una PC. Corre en primer plano para seguir activo con la pantalla apagada.
 */
public class SnackServerService extends Service {

    public static final String CHANNEL_ID = "snack_server";
    public static final int NOTIF_ID = 41;
    public static final String EXTRA_PORT = "port";
    public static final String EXTRA_TOKEN = "token";

    private static final String[] SKIP_PREFIXES = {"lo", "rmnet", "ccmni", "tun", "ppp", "p2p", "dummy", "sit", "ip6tnl", "usb", "bt", "wg", "v4-"};
    private static final String[] PREFERRED_PREFIXES = {"wlan", "eth", "swlan", "ap", "wifi"};

    private ServerSocket serverSocket;
    private Thread acceptThread;
    private SnackStore store;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;

    private volatile boolean running = false;
    private int port = 5510;
    private String token = "1208";

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        store = new SnackStore(getApplicationContext());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        port = intent != null ? intent.getIntExtra(EXTRA_PORT, 5510) : 5510;
        String t = intent != null ? intent.getStringExtra(EXTRA_TOKEN) : null;
        token = t == null || t.trim().isEmpty() ? "1208" : t.trim();
        startForeground(NOTIF_ID, buildNotification(port));
        acquireLocks();
        if (!running) startServer();
        return START_STICKY;
    }

    private void startServer() {
        running = true;
        acceptThread = new Thread(() -> {
            try {
                ServerSocket s = new ServerSocket();
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress("0.0.0.0", port));
                serverSocket = s;
                while (running) {
                    try {
                        final Socket client = s.accept();
                        new Thread(() -> handleClient(client)).start();
                    } catch (Exception e) {
                        if (!running) break;
                    }
                }
            } catch (Exception e) {
                running = false;
            }
        }, "SnackServerAccept");
        acceptThread.start();
    }

    private void handleClient(Socket socket) {
        try {
            socket.setSoTimeout(15000);
            InputStream in = socket.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int newlineAt = -1;
            while (newlineAt < 0) {
                int n;
                try {
                    n = in.read(chunk);
                } catch (SocketTimeoutException ste) {
                    break;
                }
                if (n <= 0) break;
                for (int i = 0; i < n; i++) {
                    if (chunk[i] == '\n') {
                        buf.write(chunk, 0, i);
                        newlineAt = 0;
                        break;
                    }
                }
                if (newlineAt < 0) buf.write(chunk, 0, n);
            }
            String line = new String(buf.toByteArray(), StandardCharsets.UTF_8).trim();
            if (line.isEmpty()) return;
            JSONObject req;
            try {
                req = new JSONObject(line);
            } catch (Exception e) {
                respond(socket, new JSONObject().put("ok", false).put("message", "JSON inválido."));
                return;
            }
            String reqToken = req.optString("token", "").trim();
            if (!reqToken.equals(token)) {
                respond(socket, new JSONObject().put("ok", false).put("message", "PIN incorrecto."));
                return;
            }
            JSONObject res = store.handle(req);
            respond(socket, res);
        } catch (Exception ignored) {
        } finally {
            try { socket.close(); } catch (Exception ignored) { }
        }
    }

    private void respond(Socket socket, JSONObject obj) {
        try {
            OutputStream out = socket.getOutputStream();
            out.write((obj.toString() + "\n").getBytes(StandardCharsets.UTF_8));
            out.flush();
        } catch (Exception ignored) { }
    }

    @Override
    public void onDestroy() {
        running = false;
        try { if (serverSocket != null) serverSocket.close(); } catch (Exception ignored) { }
        serverSocket = null;
        acceptThread = null;
        releaseLocks();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Servidor local", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Servidor local de Caja para meseros y cocina");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private Notification buildNotification(int port) {
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Snack Movil · Caja")
                .setContentText("Servidor local activo en el puerto " + port)
                .setSmallIcon(android.R.drawable.stat_sys_upload)
                .setOngoing(true)
                .build();
    }

    private void acquireLocks() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "snackmovil:caja");
                wakeLock.setReferenceCounted(false);
            }
            if (!wakeLock.isHeld()) wakeLock.acquire();
        } catch (Exception ignored) { }
        try {
            if (wifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "snackmovil:caja");
                wifiLock.setReferenceCounted(false);
            }
            if (!wifiLock.isHeld()) wifiLock.acquire();
        } catch (Exception ignored) { }
    }

    private void releaseLocks() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception ignored) { }
        try { if (wifiLock != null && wifiLock.isHeld()) wifiLock.release(); } catch (Exception ignored) { }
    }

    /** IP de la red Wi-Fi/Ethernet del dispositivo, ignorando datos móviles y VPN. */
    public static String pickLanIp() {
        String fallback = "";
        try {
            java.util.List<NetworkInterface> ifaces = Collections.list(NetworkInterface.getNetworkInterfaces());
            Collections.sort(ifaces, (a, b) -> {
                boolean pa = startsWithAny(a.getName().toLowerCase(), PREFERRED_PREFIXES);
                boolean pb = startsWithAny(b.getName().toLowerCase(), PREFERRED_PREFIXES);
                return pa == pb ? 0 : (pa ? -1 : 1);
            });
            for (NetworkInterface iface : ifaces) {
                String n = iface.getName().toLowerCase();
                if (startsWithAny(n, SKIP_PREFIXES)) continue;
                if (!iface.isUp()) continue;
                for (InetAddress addr : Collections.list(iface.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String ip = addr.getHostAddress();
                        if (ip == null || ip.startsWith("169.254.")) continue;
                        if (startsWithAny(n, PREFERRED_PREFIXES)) return ip;
                        if (fallback.isEmpty()) fallback = ip;
                    }
                }
            }
        } catch (Exception ignored) { }
        return fallback;
    }

    private static boolean startsWithAny(String value, String[] prefixes) {
        for (String p : prefixes) if (value.startsWith(p)) return true;
        return false;
    }
}
