package pk.gbels.register;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** What the register's screens may ask of the phone: keep a file, show a scan, print, change address. */
public class PhoneBridge {
    static final class Parcel { File file; OutputStream out; String mime; String action; }

    private final MainActivity app;
    private final Map<String, Parcel> open = new HashMap<>();
    private int count = 0;

    PhoneBridge(MainActivity app) { this.app = app; }

    @JavascriptInterface public synchronized String begin(String name, String mime, String action) {
        try {
            String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim();
            if (safe.isEmpty() || safe.startsWith(".")) safe = "file";
            Parcel p = new Parcel();
            p.file = new File(FileShelf.folder(app), safe);
            p.out = new FileOutputStream(p.file);
            p.mime = mime; p.action = action;
            String id = String.valueOf(++count);
            open.put(id, p);
            return id;
        } catch (IOException e) { return ""; }
    }

    @JavascriptInterface public synchronized boolean chunk(String id, String base64) {
        Parcel p = open.get(id);
        if (p == null) return false;
        try { p.out.write(Base64.decode(base64, Base64.DEFAULT)); return true; } catch (IOException | IllegalArgumentException e) { drop(id, p); return false; }
    }

    private void drop(String id, Parcel p) {
        open.remove(id);
        try { p.out.close(); } catch (IOException ignored) { /* nothing more to do */ }
        p.file.delete();
    }

    /** Returns a sentence for the clerk, or an empty text when another screen opens. */
    @JavascriptInterface public synchronized String finish(String id) {
        Parcel p = open.remove(id);
        if (p == null) return "The phone could not save this file. Check the free space.";
        try { p.out.close(); } catch (IOException e) { p.file.delete(); return "The phone could not save this file. Check the free space."; }
        if ("open".equals(p.action)) { app.runOnUiThread(() -> app.showFile(p.file, p.mime)); return ""; }
        if (Build.VERSION.SDK_INT < 29) { app.runOnUiThread(() -> app.askWhereToKeep(p.file, p.mime)); return "Choose where to keep " + p.file.getName() + "."; }
        ContentResolver files = app.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, p.file.getName());
        v.put(MediaStore.MediaColumns.MIME_TYPE, p.mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/GBELS Register");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri place = null;
        try {
            place = files.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (place == null) throw new IOException("No place");
            copy(new FileInputStream(p.file), files.openOutputStream(place));
            v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            files.update(place, v, null, null);
            return p.file.getName() + " is saved in Downloads, in the folder GBELS Register.";
        } catch (IOException | RuntimeException e) {
            if (place != null) files.delete(place, null, null);
            return "The phone could not save this file. Check the free space.";
        } finally { p.file.delete(); }
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        if (out == null) { in.close(); throw new IOException("No place"); }
        try (InputStream a = in; OutputStream b = out) {
            byte[] part = new byte[65536]; int n;
            while ((n = a.read(part)) > 0) b.write(part, 0, n);
        }
    }

    @JavascriptInterface public void print(String title, int marginMm) { app.runOnUiThread(() -> app.printPage(title, marginMm)); }
    @JavascriptInterface public void setOnline(String address) { app.runOnUiThread(() -> app.setOnline(address)); }
    @JavascriptInterface public void bars(String color, boolean darkIcons) { app.runOnUiThread(() -> app.bars(color, darkIcons)); }
    @JavascriptInterface public void retry() { app.runOnUiThread(app::openRegister); }
}
