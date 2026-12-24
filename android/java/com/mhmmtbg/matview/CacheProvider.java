package com.mhmmtbg.matview;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Rastgele erişilemeyen kaynaklardan (bazı bulut sağlayıcıları) önbelleğe alınan dosyaları WebView'e verir. Dışa kapalıdır. */
public class CacheProvider extends ContentProvider {
    static final String AUTH = "com.mhmmtbg.matview.cache";
    static File dir(android.content.Context c) { File d = new File(c.getCacheDir(), "acilan"); d.mkdirs(); return d; }
    static Uri uri(File f) { return new Uri.Builder().scheme("content").authority(AUTH).appendPath(f.getParentFile().getName()).appendPath(f.getName()).build(); }

    private File file(Uri u) throws FileNotFoundException {
        java.util.List<String> s = u.getPathSegments();
        if (s.size() != 2 || s.get(0).startsWith(".") || s.get(0).indexOf('/') >= 0 || s.get(1).indexOf('/') >= 0 || s.get(1).equals("..")) throw new FileNotFoundException();
        return new File(new File(dir(getContext()), s.get(0)), s.get(1));
    }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try { File f = file(u); c.addRow(new Object[]{f.getName(), f.length()}); } catch (FileNotFoundException e) { /* boş */ }
        return c;
    }
    @Override public String getType(Uri u) { return "application/octet-stream"; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
