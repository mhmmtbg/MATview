package com.mhmmtbg.matview;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.OpenableColumns;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Sayfanın gördüğü yollar ile Android belge adresleri (content://) arasındaki eşleme. Yalnız kullanıcının sistem
 * penceresinde seçtiği dosya ve klasörlerin altına erişilir.
 *   klasör kökü: "/Download/MATView" → seçilen ağaç (kalıcı izinle hatırlanır)
 *   tek dosya  : "/kayit.mat"        → kaydetme penceresinde seçilen belge
 */
final class Files {
    private static final String BIN = "application/octet-stream";
    private final Context ctx;
    private final ContentResolver cr;
    private final SharedPreferences prefs;
    private final Map<String, Uri> docs = new HashMap<>();
    private final Map<String, Uri> roots = new LinkedHashMap<>();
    private final Map<String, String[]> ids = new HashMap<>();           // yol → {belge kimliği, mime}
    private final Map<String, OutputStream> open = new HashMap<>();      // parça parça yazılan dosyalar

    Files(Context c) {
        ctx = c.getApplicationContext(); cr = ctx.getContentResolver(); prefs = ctx.getSharedPreferences("klasorler", 0);
        for (Map.Entry<String, ?> e : prefs.getAll().entrySet()) if (e.getValue() instanceof String) roots.put(e.getKey(), Uri.parse((String) e.getValue()));
    }

    private static String clean(String s) { return s.replaceAll("[\\\\/\\x00-\\x1f]", "_"); }

    String name(Uri u) {
        try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) return clean(c.getString(0)); } catch (Exception e) { /* sağlayıcı ad vermiyor */ }
        String s = u.getLastPathSegment(); return clean(s == null ? "dosya" : s.replaceAll("^.*[/:]", ""));
    }
    long size(Uri u) {
        try (Cursor c = cr.query(u, new String[]{OpenableColumns.SIZE}, null, null, null)) { if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0); } catch (Exception e) { /* bilinmiyor */ }
        return -1;
    }

    synchronized String addDoc(Uri u) { String p = "/" + name(u); closeQuiet(p); docs.put(p, u); return p; }

    synchronized String addTree(Uri tree) {
        String id = DocumentsContract.getTreeDocumentId(tree), p;
        if ("com.android.externalstorage.documents".equals(tree.getAuthority()) && id.indexOf(':') >= 0) {
            String[] a = id.split(":", 2); p = ("primary".equals(a[0]) ? "" : "/" + clean(a[0])) + (a[1].isEmpty() ? "/Telefon" : "/" + a[1]);
        } else p = "/" + name(DocumentsContract.buildDocumentUriUsingTree(tree, id));
        cr.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        roots.put(p, tree); prefs.edit().putString(p, tree.toString()).apply(); ids.clear();
        return p;
    }
    synchronized boolean allowed(String p) {
        Uri r = roots.get(p); if (r == null) return false;
        for (UriPermission u : cr.getPersistedUriPermissions()) if (u.getUri().equals(r) && u.isWritePermission()) {
            try { return find(p) != null; } catch (Exception e) { return false; }
        }
        roots.remove(p); prefs.edit().remove(p).apply(); return false;
    }

    private String rootOf(String p) {
        String best = null;
        for (String r : roots.keySet()) if ((p.equals(r) || p.startsWith(r + "/")) && (best == null || r.length() > best.length())) best = r;
        return best;
    }
    private static String parent(String p) { int i = p.lastIndexOf('/'); return i <= 0 ? "/" : p.substring(0, i); }
    private static String base(String p) { return p.substring(p.lastIndexOf('/') + 1); }

    /** yolun belgesi; yoksa null */
    private String[] find(String p) throws IOException {
        String[] hit = ids.get(p); if (hit != null) return hit;
        String r = rootOf(p); if (r == null) throw new IOException("izin verilmeyen yol");
        if (p.equals(r)) { hit = new String[]{DocumentsContract.getTreeDocumentId(roots.get(r)), Document.MIME_TYPE_DIR}; ids.put(p, hit); return hit; }
        String par = parent(p); String[] d = find(par); if (d == null || !Document.MIME_TYPE_DIR.equals(d[1])) return null;
        children(roots.get(r), par, d[0], null);
        return ids.get(p);
    }
    private void children(Uri tree, String path, String docId, JSONArray out) throws IOException {
        Uri q = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        try (Cursor c = cr.query(q, new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED}, null, null, null)) {
            if (c == null) throw new IOException("klasör okunamadı");
            while (c.moveToNext()) {
                String nm = c.getString(1), mt = c.getString(2); if (nm == null) continue;
                ids.put(path + "/" + nm, new String[]{c.getString(0), mt == null ? BIN : mt});
                if (out != null) try { out.put(new JSONObject().put("name", nm).put("dir", Document.MIME_TYPE_DIR.equals(mt)).put("size", c.isNull(3) ? 0 : c.getLong(3)).put("mtime", c.isNull(4) ? 0 : c.getLong(4))); } catch (org.json.JSONException e) { throw new IOException(e); }
            }
        } catch (RuntimeException e) { throw new IOException("klasör okunamadı: " + e.getMessage(), e); }
    }
    private Uri uriOf(String p, String id) { return DocumentsContract.buildDocumentUriUsingTree(roots.get(rootOf(p)), id); }

    private String[] create(String p, String mime) throws IOException {
        String par = parent(p); String[] d = mkdir(par);
        Uri u; try { u = DocumentsContract.createDocument(cr, uriOf(p, d[0]), mime, base(p)); } catch (RuntimeException e) { throw new IOException(e.getMessage(), e); }
        if (u == null) throw new IOException("oluşturulamadı: " + base(p));
        String[] r = {DocumentsContract.getDocumentId(u), mime}; ids.put(p, r); return r;
    }
    synchronized String[] mkdir(String p) throws IOException { check(p); String[] d = find(p); if (d == null) d = create(p, Document.MIME_TYPE_DIR); if (!Document.MIME_TYPE_DIR.equals(d[1])) throw new IOException("klasör değil: " + base(p)); return d; }

    private static void check(String p) throws IOException {
        if (p == null || !p.startsWith("/")) throw new IOException("izin verilmeyen yol");
        for (String s : p.substring(1).split("/", -1)) if (s.isEmpty() || s.equals(".") || s.equals("..")) throw new IOException("izin verilmeyen yol");
    }

    synchronized JSONArray list(String p) throws IOException { check(p); String[] d = find(p); if (d == null) throw new IOException("klasör yok: " + p); ids.keySet().removeIf(k -> k.startsWith(p + "/")); JSONArray a = new JSONArray(); children(roots.get(rootOf(p)), p, d[0], a); return a; }

    synchronized boolean exists(String p) throws IOException { check(p); return find(p) != null; }

    private Uri fileUri(String p) throws IOException { check(p); Uri u = docs.get(p); if (u != null) return u; String[] d = find(p); if (d == null) throw new IOException("dosya yok: " + base(p)); return uriOf(p, d[0]); }
    InputStream read(String p) throws IOException { Uri u; synchronized (this) { u = fileUri(p); } InputStream in = cr.openInputStream(u); if (in == null) throw new IOException("açılamadı"); return in; }
    InputStream read(Uri u) throws IOException { InputStream in = cr.openInputStream(u); if (in == null) throw new IOException("açılamadı"); return in; }

    /** yazma akışı: ilk parça dosyayı sıfırlar, sonrakiler açık akışa eklenir */
    synchronized OutputStream write(String p, boolean append) throws IOException {
        check(p); OutputStream o = open.get(p);
        if (append && o != null) return o;
        if (o != null) { open.remove(p); o.close(); }
        Uri u = docs.get(p); if (u == null) { String[] d = find(p); if (d == null) d = create(p, BIN); u = uriOf(p, d[0]); }
        try { o = cr.openOutputStream(u, append ? "wa" : "wt"); } catch (RuntimeException e) { throw new IOException(e.getMessage(), e); }
        if (o == null) throw new IOException("yazmak için açılamadı"); open.put(p, o); return o;
    }
    synchronized void close(String p) throws IOException { OutputStream o = open.remove(p); if (o != null) o.close(); }
    private void closeQuiet(String p) { try { close(p); } catch (IOException e) { /* yeniden yazılacak */ } }
    synchronized void remove(String p) throws IOException {
        check(p); closeQuiet(p); Uri u = docs.remove(p);
        if (u == null) { String[] d = find(p); if (d == null) return; if (Document.MIME_TYPE_DIR.equals(d[1])) throw new IOException("klasör silinmez"); u = uriOf(p, d[0]); }
        ids.remove(p); try { DocumentsContract.deleteDocument(cr, u); } catch (RuntimeException e) { throw new IOException(e.getMessage(), e); }
    }
    /** dosya yöneticisinde gösterilecek klasör adresi */
    synchronized Uri folder(String p) { try { String[] d = find(p); if (d != null) return uriOf(p, d[0]); } catch (IOException e) { /* yok */ } return null; }
}
