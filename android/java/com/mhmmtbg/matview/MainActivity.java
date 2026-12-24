package com.mhmmtbg.matview;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.system.Os;
import android.system.OsConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** MATView'in Android kabuğu: aynı tek dosyalık sayfayı WebView'de çalıştırır; dosya açma / kaydetme sistem pencereleriyle yapılır. */
public class MainActivity extends Activity {
    private static final int RC_OPEN = 1, RC_SAVE = 2, RC_DIR = 3;
    private FrameLayout root; private WebView web; private LocalServer srv; private String home;
    private ValueCallback<Uri[]> chooser; private int pickId = -1;
    private WebView printing;
    private View custom; private WebChromeClient.CustomViewCallback customCb;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        root = new FrameLayout(this); setContentView(root);
        try { srv = LocalServer.get(this); } catch (IOException e) { Toast.makeText(this, "MATView başlatılamadı: " + e.getMessage(), Toast.LENGTH_LONG).show(); finish(); return; }
        home = "http://127.0.0.1:" + srv.port + "/";
        if (b == null) { new Thread(() -> wipe(CacheProvider.dir(this))).start(); take(getIntent()); }
        // yalnız geliştirme / otomatik deneme: "adb shell setprop debug.matview.cdp 1"
        try { Process p = Runtime.getRuntime().exec(new String[]{"getprop", "debug.matview.cdp"}); int c = p.getInputStream().read(); if (c == '1') WebView.setWebContentsDebuggingEnabled(true); } catch (IOException e) { /* yok */ }
        makeWeb();
        // sayfa güncel bir web motoru ister; telefonda "Android System WebView" Play Store'dan güncellenir
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("Chrome/(\\d+)").matcher(web.getSettings().getUserAgentString());
        if (m.find() && Integer.parseInt(m.group(1)) < 111) new android.app.AlertDialog.Builder(this).setTitle("WebView güncel değil")
            .setMessage("MATView, Android System WebView 111 veya üstünü ister (bu telefonda " + m.group(1) + "). Play Store'dan “Android System WebView” ve “Chrome” uygulamalarını güncelleyin.")
            .setPositiveButton("Play Store", (d, w) -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview"))); } catch (ActivityNotFoundException e) { /* Play Store yok */ } }).setNegativeButton("Yine de dene", null).show();
    }

    private void makeWeb() {
        web = new WebView(this); root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false); s.setAllowContentAccess(true); s.setSupportZoom(false); s.setTextZoom(100); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER); web.addJavascriptInterface(new Bridge(), "MVAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString(); if (u.startsWith(home) || !r.isForMainFrame()) return false;   // uygulama başka bir siteyi kendi içinde açmaz
                if (u.startsWith("http")) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) { /* tarayıcı yok */ }
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {   // bellek yetmediğinde uygulama kapanmaz, sayfa yeniden açılır
                root.removeView(v); v.destroy(); chooser = null; makeWeb();
                Toast.makeText(MainActivity.this, "Telefonun belleği yetmedi; MATView yeniden açıldı. Daha az kanal ya da daha küçük dosya deneyin.", Toast.LENGTH_LONG).show(); return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null); chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, RC_OPEN); } catch (ActivityNotFoundException e) { chooser = null; Toast.makeText(MainActivity.this, "Bu cihazda dosya seçici yok", Toast.LENGTH_LONG).show(); return false; }
                return true;
            }
            @Override public void onShowCustomView(View v, CustomViewCallback cb) {
                if (custom != null) { cb.onCustomViewHidden(); return; }
                custom = v; customCb = cb; v.setBackgroundColor(Color.BLACK); root.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)); immersive(true);
            }
            @Override public void onHideCustomView() { if (custom == null) return; root.removeView(custom); custom = null; immersive(false); customCb.onCustomViewHidden(); customCb = null; }
        });
        web.loadUrl(home);
    }

    private void immersive(boolean on) {
        int bar = getWindow().getDecorView().getSystemUiVisibility() & View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        getWindow().getDecorView().setSystemUiVisibility(bar | (on ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : 0));
    }

    private static void wipe(File d) { File[] l = d.listFiles(); if (l != null) for (File f : l) { if (f.isDirectory()) wipe(f); f.delete(); } }

    // ---- “MATView ile aç” / paylaş ----
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (take(i)) js("window.mvaShared&&mvaShared()"); }
    private boolean take(Intent i) {
        if (i == null || i.getAction() == null) return false; List<Uri> l = new ArrayList<>();
        if (Intent.ACTION_VIEW.equals(i.getAction())) { if (i.getData() != null) l.add(i.getData()); }
        else if (Intent.ACTION_SEND.equals(i.getAction())) { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) l.add(u); }
        else if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) { ArrayList<Uri> a = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (a != null) l.addAll(a); }
        l.removeIf(u -> !"content".equals(u.getScheme()) || getPackageName().equals(u.getAuthority()) || CacheProvider.AUTH.equals(u.getAuthority()));
        if (l.isEmpty()) return false; synchronized (srv.shared) { srv.shared.addAll(l); } setIntent(new Intent()); return true;
    }

    private void js(String s) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(s, null); }); }
    private void done(int id, String path) { js("window.mvaDone&&mvaDone(" + id + "," + (path == null ? "null" : JSONObject.quote(path)) + ")"); }

    @Override protected void onActivityResult(int rc, int res, Intent d) {
        if (rc == RC_OPEN) {
            final ValueCallback<Uri[]> cb = chooser; chooser = null; if (cb == null) return;
            List<Uri> l = new ArrayList<>();
            if (res == RESULT_OK && d != null) { ClipData c = d.getClipData(); if (c != null) for (int i = 0; i < c.getItemCount(); i++) l.add(c.getItemAt(i).getUri()); else if (d.getData() != null) l.add(d.getData()); }
            if (l.isEmpty()) { cb.onReceiveValue(null); return; }
            new Thread(() -> { Uri[] a = new Uri[l.size()]; for (int i = 0; i < a.length; i++) a[i] = seekable(l.get(i)); runOnUiThread(() -> cb.onReceiveValue(a)); }).start();
        } else if (rc == RC_SAVE || rc == RC_DIR) {
            final int id = pickId; pickId = -1; final Uri u = res == RESULT_OK && d != null ? d.getData() : null; if (u == null) { done(id, null); return; }
            new Thread(() -> { try { done(id, rc == RC_SAVE ? srv.files.addDoc(u) : srv.files.addTree(u)); } catch (RuntimeException e) { runOnUiThread(() -> Toast.makeText(this, "Klasöre izin alınamadı: " + e.getMessage(), Toast.LENGTH_LONG).show()); done(id, null); } }).start();
        }
    }

    /** Sayfa dosyayı parça parça ve sırasız okur; akış olarak gelen (bulut) dosyalar önce uygulamanın önbelleğine alınır. */
    private Uri seekable(Uri u) {
        try (ParcelFileDescriptor f = getContentResolver().openFileDescriptor(u, "r")) { if (f != null) { Os.lseek(f.getFileDescriptor(), 0, OsConstants.SEEK_CUR); if (f.getStatSize() >= 0) return u; } } catch (Exception e) { /* kopyalanacak */ }
        runOnUiThread(() -> Toast.makeText(this, "Dosya indiriliyor…", Toast.LENGTH_LONG).show());
        try {
            File dir = new File(CacheProvider.dir(this), Long.toHexString(System.nanoTime())); dir.mkdirs(); File f = new File(dir, srv.files.name(u)); byte[] b = new byte[1 << 18]; int n;
            try (InputStream in = getContentResolver().openInputStream(u); FileOutputStream o = new FileOutputStream(f)) { while ((n = in.read(b)) > 0) o.write(b, 0, n); }
            return CacheProvider.uri(f);
        } catch (Exception e) { return u; }
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (custom != null) { web.getWebChromeClient().onHideCustomView(); return; }
        // açık pencere / menü / çekmece varsa sayfa kapatır; yoksa uygulama arkaya alınır (açık veriler durur)
        web.evaluateJavascript("!!(window.mvaBack&&mvaBack())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
    @Override protected void onDestroy() { if (web != null) { root.removeView(web); web.destroy(); web = null; } super.onDestroy(); }

    /** Sayfanın çağırdığı işlevler. WebView yalnız uygulamanın kendi sayfasını açar. */
    private final class Bridge {
        @JavascriptInterface public String info() { try { return new JSONObject().put("port", srv.port).put("token", srv.token).toString(); } catch (JSONException e) { return "{}"; } }
        @JavascriptInterface public String shared() {
            JSONArray a = new JSONArray(); List<Uri> l; synchronized (srv.shared) { l = new ArrayList<>(srv.shared); }
            try { for (int i = 0; i < l.size(); i++) if (l.get(i) != Uri.EMPTY) a.put(new JSONObject().put("i", i).put("name", srv.files.name(l.get(i))).put("size", srv.files.size(l.get(i)))); } catch (JSONException e) { /* boş */ }
            return a.toString();
        }
        @JavascriptInterface public void sharedDone(int i) { synchronized (srv.shared) { if (i >= 0 && i < srv.shared.size()) srv.shared.set(i, Uri.EMPTY); } }
        @JavascriptInterface public void pickSave(int id, String name) {
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name);
            start(id, i, RC_SAVE);
        }
        @JavascriptInterface public void pickDir(int id) { start(id, new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), RC_DIR); }
        private void start(int id, Intent i, int rc) { runOnUiThread(() -> { if (pickId >= 0) done(pickId, null); pickId = id; try { startActivityForResult(i, rc); } catch (ActivityNotFoundException e) { pickId = -1; done(id, null); } }); }
        @JavascriptInterface public boolean allowDir(String p) { return srv.files.allowed(p); }
        @JavascriptInterface public boolean openFolder(String p) {
            Uri u = srv.files.folder(p); if (u == null) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, DocumentsContract.Document.MIME_TYPE_DIR).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK)); return true; } catch (RuntimeException e) { return false; }
        }
        @JavascriptInterface public void awake(boolean on) { runOnUiThread(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }
        @JavascriptInterface public void copy(String t) { runOnUiThread(() -> ((android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("MATView", t))); }
        /** rapor: Android yazdırma penceresi ("PDF olarak kaydet" dahil) */
        @JavascriptInterface public void print(String html, String name) {
            runOnUiThread(() -> {
                WebView p = new WebView(MainActivity.this); printing = p;
                p.setWebViewClient(new WebViewClient() { @Override public void onPageFinished(WebView v, String u) { ((android.print.PrintManager) getSystemService(PRINT_SERVICE)).print(name, v.createPrintDocumentAdapter(name), new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS).build()); printing = null; } });
                p.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            });
        }
        @JavascriptInterface public void fullscreen(boolean on) { runOnUiThread(() -> immersive(on)); }
        @JavascriptInterface public void bars(String color, boolean light) {
            runOnUiThread(() -> { try { getWindow().setStatusBarColor(Color.parseColor(color)); View v = getWindow().getDecorView(); int f = v.getSystemUiVisibility(); v.setSystemUiVisibility(light ? f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR); } catch (IllegalArgumentException e) { /* renk biçimi */ } });
        }
    }
}
