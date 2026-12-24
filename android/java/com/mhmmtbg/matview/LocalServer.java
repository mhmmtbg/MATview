package com.mhmmtbg.matview;

import android.content.Context;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.util.Base64;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.MulticastSocket;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

/**
 * Uygulamanın içindeki küçük sunucu: yalnız 127.0.0.1'i dinler. Sayfayı verir (böylece yerel dosya yazma ve işçiler
 * aynı kökende çalışır), dosya köprüsünü (launcher/fsbridge.go ile aynı istekler) ve canlı UDP'yi (launcher/live ile aynı
 * WebSocket iletileri) sağlar. Sayfa dışındaki her istek, yalnız sayfanın bildiği rastgele anahtarı ister.
 */
final class LocalServer {
    private static final int PORT = 48127;   // sabit: ayarlar (localStorage / IndexedDB) kökene bağlıdır
    final String token; final int port; final Files files; final List<Uri> shared = new ArrayList<>();
    private final Context ctx; private final ServerSocket ss;
    private static LocalServer inst;

    static synchronized LocalServer get(Context c) throws IOException { if (inst == null) inst = new LocalServer(c.getApplicationContext()); return inst; }

    private LocalServer(Context c) throws IOException {
        ctx = c; files = new Files(c);
        byte[] k = new byte[24]; new SecureRandom().nextBytes(k); StringBuilder sb = new StringBuilder("saf-"); for (byte b : k) sb.append(String.format("%02x", b)); token = sb.toString();
        ServerSocket s = null; InetAddress lo = InetAddress.getByAddress(new byte[]{127, 0, 0, 1});
        for (int i = 0; i <= 10 && s == null; i++) { ServerSocket t = new ServerSocket(); try { t.setReuseAddress(true); t.bind(new InetSocketAddress(lo, i < 10 ? PORT + i : 0), 64); s = t; } catch (IOException e) { t.close(); if (i == 10) throw e; } }
        ss = s; port = s.getLocalPort();
        Thread th = new Thread(() -> { while (true) { try { Socket x = ss.accept(); new Thread(() -> serve(x), "mv-http").start(); } catch (IOException e) { if (ss.isClosed()) return; } } }, "mv-accept"); th.setDaemon(true); th.start();
    }

    private static final class Req { String method, path; final Map<String, String> q = new HashMap<>(), h = new HashMap<>(); }

    private static String line(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder(); int c;
        while ((c = in.read()) >= 0) { if (c == '\n') { int n = sb.length(); if (n > 0 && sb.charAt(n - 1) == '\r') sb.setLength(n - 1); return sb.toString(); } sb.append((char) c); if (sb.length() > 65536) throw new IOException("başlık uzun"); }
        return sb.length() == 0 ? null : sb.toString();
    }
    private void serve(Socket s) {
        try (Socket x = s) {
            x.setTcpNoDelay(true); x.setReceiveBufferSize(1 << 20);
            InputStream in = new BufferedInputStream(x.getInputStream(), 1 << 16); OutputStream out = new BufferedOutputStream(x.getOutputStream(), 1 << 16);
            while (true) {
                String l = line(in); if (l == null) return; if (l.isEmpty()) continue;
                String[] a = l.split(" "); if (a.length < 2) return;
                Req r = new Req(); r.method = a[0]; int qi = a[1].indexOf('?'); r.path = qi < 0 ? a[1] : a[1].substring(0, qi);
                if (qi >= 0) for (String kv : a[1].substring(qi + 1).split("&")) { int e = kv.indexOf('='); if (e > 0) r.q.put(kv.substring(0, e), URLDecoder.decode(kv.substring(e + 1), "UTF-8")); }
                while ((l = line(in)) != null && !l.isEmpty()) { int c = l.indexOf(':'); if (c > 0) r.h.put(l.substring(0, c).trim().toLowerCase(Locale.ROOT), l.substring(c + 1).trim()); }
                if (!handle(r, in, out, x)) return;
                out.flush();
            }
        } catch (IOException e) { /* bağlantı kapandı */ }
    }

    private static void head(OutputStream o, int st, String type, long len, String extra) throws IOException {
        o.write(("HTTP/1.1 " + st + " x\r\nContent-Type: " + type + "\r\nContent-Length: " + len + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n" + extra + "\r\n").getBytes(StandardCharsets.UTF_8));
    }
    private static void text(OutputStream o, int st, String t) throws IOException { byte[] b = t.getBytes(StandardCharsets.UTF_8); head(o, st, "text/plain; charset=utf-8", b.length, ""); o.write(b); }

    private boolean handle(Req r, InputStream in, OutputStream out, Socket s) throws IOException {
        // yalnız kendi adresimiz: başka bir alan adının 127.0.0.1'e çözülmesiyle gelen istek (DNS yeniden bağlama) reddedilir
        if (!("127.0.0.1:" + port).equals(r.h.get("host"))) { text(out, 403, "yetkisiz"); return false; }
        long body = 0; try { String cl = r.h.get("content-length"); if (cl != null) body = Long.parseLong(cl); } catch (NumberFormatException e) { return false; }
        if (r.path.equals("/") || r.path.equals("/index.html")) { page(out); return true; }
        if (r.path.equals("/favicon.ico")) { text(out, 404, ""); return true; }
        if (!MessageDigest.isEqual(String.valueOf(r.q.get("t")).getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) { text(out, 403, "yetkisiz"); return false; }
        String p = r.q.get("p"); long[] left = {body};
        try {
            switch (r.path) {
                case "/write": write(p, "1".equals(r.q.get("a")), in, left); head(out, 200, "text/plain", 0, ""); return true;
                case "/close": files.close(p); break;
                case "/mkdir": files.mkdir(p); break;
                case "/remove": files.remove(p); break;
                case "/list": { byte[] b = files.list(p).toString().getBytes(StandardCharsets.UTF_8); head(out, 200, "application/json", b.length, ""); out.write(b); return true; }
                case "/exists": text(out, 200, files.exists(p) ? "1" : "0"); return true;
                case "/read": return stream(files.read(p), out);
                case "/shared": { Uri u; synchronized (shared) { u = shared.get(Integer.parseInt(r.q.get("i"))); } return stream(files.read(u), out); }
                case "/ports": text(out, 200, "[]"); return true;
                case "/udp": { WS ws = WS.accept(r.h, in, out, s); if (ws != null) udp(ws, r.q); return false; }
                case "/serial": { WS ws = WS.accept(r.h, in, out, s); if (ws != null) { ws.text("error", "Android sürümünde seri port desteklenmiyor; UDP kullanın."); ws.close(); } return false; }
                default: text(out, 404, "yok"); return false;
            }
            head(out, 200, "text/plain", 0, ""); return true;
        } catch (IOException | RuntimeException e) {
            byte[] d = new byte[1 << 16]; while (left[0] > 0) { int n = in.read(d, 0, (int) Math.min(d.length, left[0])); if (n < 0) break; left[0] -= n; }   // gövde boşaltılır: tarayıcı yanıtı okuyabilsin
            text(out, 500, e.getMessage() == null ? e.toString() : e.getMessage()); return true;
        }
    }
    private void write(String p, boolean append, InputStream in, long[] left) throws IOException {
        OutputStream o = files.write(p, append); byte[] b = new byte[1 << 18];
        while (left[0] > 0) { int n = in.read(b, 0, (int) Math.min(b.length, left[0])); if (n < 0) throw new EOFException(); left[0] -= n; o.write(b, 0, n); }
        o.flush();
    }
    private void page(OutputStream out) throws IOException {
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(4 << 20); byte[] b = new byte[1 << 16]; int n;
        try (InputStream a = ctx.getAssets().open("matview.html")) { while ((n = a.read(b)) > 0) bo.write(b, 0, n); }
        head(out, 200, "text/html; charset=utf-8", bo.size(), "Cross-Origin-Opener-Policy: same-origin\r\nCross-Origin-Embedder-Policy: require-corp\r\n"); bo.writeTo(out);
    }
    /** uzunluk önceden kesin bilinmeyebilir: parçalı aktarım; yarıda kesilirse son parça yazılmaz ve sayfa hata görür */
    private static boolean stream(InputStream src, OutputStream out) throws IOException {
        try (InputStream in = src) {
            out.write("HTTP/1.1 200 x\r\nContent-Type: application/octet-stream\r\nTransfer-Encoding: chunked\r\nCache-Control: no-store\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
            byte[] b = new byte[1 << 18]; int n;
            try { while ((n = in.read(b)) > 0) { out.write((Integer.toHexString(n) + "\r\n").getBytes(StandardCharsets.US_ASCII)); out.write(b, 0, n); out.write(13); out.write(10); } }
            catch (IOException e) { out.flush(); return false; }
            out.write("0\r\n\r\n".getBytes(StandardCharsets.US_ASCII)); return true;
        }
    }

    // ---- canlı UDP ----
    private void udp(WS ws, Map<String, String> q) {
        String local = or(q.get("local")), src = or(q.get("src")), mc = or(q.get("mcast")); int pt = 0; try { pt = Integer.parseInt(or(q.get("port"))); } catch (NumberFormatException e) { /* aşağıda */ }
        WifiManager.MulticastLock lock = null; DatagramSocket ds = null;
        try {
            if (pt < 1 || pt > 65535) { ws.text("error", "Geçersiz UDP portu: " + or(q.get("port"))); return; }
            if (!mc.isEmpty()) {
                InetAddress g = ip(mc); if (g == null || !g.isMulticastAddress()) { ws.text("error", "Geçersiz multicast adresi: " + mc); return; }
                WifiManager w = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE); if (w != null) { lock = w.createMulticastLock("matview"); lock.acquire(); }
                MulticastSocket ms = new MulticastSocket(pt); ds = ms; NetworkInterface ni = local.isEmpty() ? null : NetworkInterface.getByInetAddress(ip(local)); ms.joinGroup(new InetSocketAddress(g, pt), ni);
            } else {
                InetAddress la = local.isEmpty() ? null : ip(local); if (!local.isEmpty() && la == null) { ws.text("error", "Geçersiz yerel IP adresi: " + local); return; }
                ds = new DatagramSocket(null); ds.setReuseAddress(true); ds.bind(la == null ? new InetSocketAddress(pt) : new InetSocketAddress(la, pt));
            }
            ds.setReceiveBufferSize(8 << 20);
            StringBuilder ips = new StringBuilder(); for (NetworkInterface n : java.util.Collections.list(NetworkInterface.getNetworkInterfaces())) for (InetAddress a : java.util.Collections.list(n.getInetAddresses())) if (!a.isLoopbackAddress() && a instanceof java.net.Inet4Address) ips.append(ips.length() > 0 ? ", " : "").append(a.getHostAddress());
            ws.text("info", "UDP dinleniyor: " + (local.isEmpty() ? "tüm arayüzler" : local) + ":" + pt + (ips.length() > 0 ? " · telefonun adresi " + ips : "") + (src.isEmpty() ? "" : " · yalnız kaynak " + src) + (mc.isEmpty() ? "" : " · multicast " + mc));
            final DatagramSocket fds = ds; ws.onClose = fds::close; ws.startReader();
            InetAddress sa = src.isEmpty() ? null : ip(src); byte[] b = new byte[65536]; DatagramPacket pk = new DatagramPacket(b, b.length);
            while (true) { pk.setLength(b.length); ds.receive(pk); if (sa != null && !sa.equals(pk.getAddress())) continue; ws.send(2, b, pk.getLength()); }
        } catch (IOException | RuntimeException e) { try { if (!ws.closed) ws.text("error", "UDP hatası (" + pt + "): " + e.getMessage()); } catch (IOException x) { /* kapalı */ } }
        finally { if (ds != null) ds.close(); if (lock != null) lock.release(); ws.close(); }
    }
    private static String or(String s) { return s == null ? "" : s.trim(); }
    private static InetAddress ip(String s) { try { return s.matches("[0-9.]+|[0-9a-fA-F:]*:[0-9a-fA-F:.]*") ? InetAddress.getByName(s) : null; } catch (IOException e) { return null; } }

    /** gelen çerçevelerden yalnız kapatma işlenir (istemci veri göndermez) */
    static final class WS {
        private final OutputStream out; private final InputStream in; private final Socket s; volatile boolean closed; Runnable onClose;
        private WS(InputStream i, OutputStream o, Socket x) { in = i; out = o; s = x; }
        static WS accept(Map<String, String> h, InputStream in, OutputStream out, Socket s) throws IOException {
            String k = h.get("sec-websocket-key"); if (k == null) { LocalServer.text(out, 400, "websocket bekleniyor"); return null; }
            try { byte[] d = MessageDigest.getInstance("SHA-1").digest((k + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.US_ASCII));
                out.write(("HTTP/1.1 101 x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + Base64.encodeToString(d, Base64.NO_WRAP) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII)); out.flush(); }
            catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
            return new WS(in, out, s);
        }
        synchronized void send(int op, byte[] p, int n) throws IOException {
            out.write(0x80 | op); if (n < 126) out.write(n); else { out.write(126); out.write(n >> 8); out.write(n); }   // UDP iletisi en çok 64 KB
            out.write(p, 0, n); out.flush();
        }
        void text(String type, String msg) throws IOException { try { byte[] b = new JSONObject().put("type", type).put("msg", msg).toString().getBytes(StandardCharsets.UTF_8); send(1, b, b.length); } catch (org.json.JSONException e) { throw new IOException(e); } }
        void startReader() {
            Thread t = new Thread(() -> { try { while (true) { int a = in.read(), b = in.read(); if (a < 0 || b < 0) break; long n = b & 127; if (n == 126) n = (in.read() << 8) | in.read(); else if (n == 127) break; if ((b & 128) != 0) n += 4; while (n-- > 0) if (in.read() < 0) break; if ((a & 15) == 8) break; } } catch (IOException e) { /* kapandı */ } close(); }, "mv-ws"); t.setDaemon(true); t.start();
        }
        void close() { if (closed) return; closed = true; try { synchronized (this) { out.write(0x88); out.write(0); out.flush(); } } catch (IOException e) { /* kapalı */ } if (onClose != null) onClose.run(); try { s.close(); } catch (IOException e) { /* kapalı */ } }
    }
}
