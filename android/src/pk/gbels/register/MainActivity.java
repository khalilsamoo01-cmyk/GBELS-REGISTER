package pk.gbels.register;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Parcelable;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Shows the register. By default it is the copy inside the app, kept on this phone. */
public class MainActivity extends Activity {
    // An address Google keeps free for files inside an app. Nothing is loaded from the internet for it.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final int PICK = 1;
    private static final int KEEP = 2;

    private FrameLayout frame;
    private WebView web;
    private ValueCallback<Uri[]> waiting;
    private File photo;
    private File keeping;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        frame = new FrameLayout(this);
        frame.setBackgroundColor(0xFF084548);
        // On new Android versions the app reaches behind the bars and the keyboard, so leave room for them.
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(insets);
        });
        setContentView(frame);
        makeWeb();
        for (File old : listOf(FileShelf.folder(this).listFiles())) old.delete();
        if (!openLink(getIntent())) openRegister();
    }

    /** The school website can hand its address to the app: gbelsregister://school?repo=name/school */
    private boolean openLink(Intent intent) {
        Uri u = intent == null ? null : intent.getData();
        if (u == null || !"gbelsregister".equals(u.getScheme()) || u.isOpaque()) return false;
        String repo = u.getQueryParameter("repo");
        if (repo == null || !repo.matches("[A-Za-z0-9-]{1,60}/[A-Za-z0-9._-]{1,100}")) return false;
        web.loadUrl(HOME + "#/connect?repo=" + Uri.encode(repo));
        return true;
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openLink(intent);
    }

    /** Paints the strips behind the clock and the buttons in the colour of the page, light or dark. */
    void bars(String color, boolean darkIcons) {
        int c;
        try { c = android.graphics.Color.parseColor(color.trim()); } catch (IllegalArgumentException e) { return; }
        frame.setBackgroundColor(c);
        web.setBackgroundColor(c);
        getWindow().setStatusBarColor(c);
        getWindow().setNavigationBarColor(c);
        android.view.View v = getWindow().getDecorView();
        int flags = v.getSystemUiVisibility() & ~(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (darkIcons) flags |= android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        v.setSystemUiVisibility(flags);
    }

    private static List<File> listOf(File[] files) {
        List<File> out = new ArrayList<>();
        if (files != null) for (File f : files) out.add(f);
        return out;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void makeWeb() {
        web = new WebView(this);
        web.setBackgroundColor(0xFFE9F0EF);
        frame.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setTextZoom(Math.min(115, s.getTextZoom()));
        web.addJavascriptInterface(new PhoneBridge(this), "GBELSApp");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chooser());
    }

    private String online() { return getSharedPreferences("app", MODE_PRIVATE).getString("online", ""); }

    void openRegister() { web.loadUrl(online().isEmpty() ? HOME : online() + "/"); }

    void setOnline(String address) {
        String clean = address == null ? "" : address.trim();
        if (!clean.isEmpty() && !clean.startsWith("https://")) return;
        getSharedPreferences("app", MODE_PRIVATE).edit().putString("online", clean).apply();
        openRegister();
        web.clearHistory();
    }

    private final class Pages extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null ? "/" : u.getPath();
            String asset = "/".equals(path) ? "index.html" : "/offline".equals(path) ? "offline.html" : null;
            try {
                if (asset != null) return new WebResourceResponse("text/html", "utf-8", getAssets().open(asset));
            } catch (IOException ignored) { /* answered below */ }
            WebResourceResponse none = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            none.setStatusCodeAndReasonPhrase(404, "Not here");
            return none;
        }

        // Only the register itself opens in the app. Every other address goes to the browser.
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String host = String.valueOf(u.getHost());
            if ("https".equals(u.getScheme()) && (HOST.equals(host) || (!online().isEmpty() && host.equals(Uri.parse(online()).getHost())))) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { say("No app on this phone can open this."); }
            return true;
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !HOST.equals(request.getUrl().getHost())) view.loadUrl(HOME + "offline");
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            frame.removeView(web);
            web.destroy();
            makeWeb();
            openRegister();
            return true;
        }
    }

    /* ---------- choosing a photo, a scan or an Excel file ---------- */
    private final class Chooser extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (waiting != null) waiting.onReceiveValue(null);
            waiting = callback;
            photo = null;
            List<String> types = new ArrayList<>();
            boolean pictures = false;
            for (String t : params.getAcceptTypes()) for (String one : t.split(",")) {
                String type = one.trim();
                if (type.startsWith("image/")) pictures = true;
                if (type.contains("/")) types.add(type);
            }
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
            if (pictures && types.size() == 1) pick.setType("image/*");
            else {
                pick.setType("*/*");
                // Many phones do not know the type of an .xlsx or .zip file, so those are not narrowed down.
                if (pictures) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
            }
            Intent choose = Intent.createChooser(pick, pictures ? "Take a photo or choose one" : "Choose the file");
            if (pictures) {
                Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                if (camera.resolveActivity(getPackageManager()) != null) {
                    photo = new File(FileShelf.folder(MainActivity.this), "photo-" + System.currentTimeMillis() + ".jpg");
                    try {
                        if (photo.createNewFile()) {
                            Uri to = FileShelf.uriFor(photo);
                            camera.putExtra(MediaStore.EXTRA_OUTPUT, to);
                            camera.setClipData(ClipData.newRawUri("", to));
                            camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            choose.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Parcelable[] {camera});
                        }
                    } catch (IOException e) { photo = null; }
                }
            }
            try { startActivityForResult(choose, PICK); } catch (ActivityNotFoundException e) {
                waiting.onReceiveValue(null);
                waiting = null;
                say("No app on this phone can choose files.");
            }
            return true;
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK) {
            ValueCallback<Uri[]> to = waiting;
            waiting = null;
            if (to == null) return;
            Uri chosen = result == RESULT_OK && data != null ? data.getData() : null;
            if (chosen == null && result == RESULT_OK && photo != null && photo.length() > 0) chosen = FileShelf.uriFor(photo);
            to.onReceiveValue(chosen == null ? null : new Uri[] {chosen});
        } else if (code == KEEP && keeping != null) {
            File from = keeping;
            keeping = null;
            if (result != RESULT_OK || data == null || data.getData() == null) { from.delete(); return; }
            try { PhoneBridge.copy(new FileInputStream(from), getContentResolver().openOutputStream(data.getData())); say(from.getName() + " is saved."); } catch (IOException e) { say("The phone could not save this file."); }
            from.delete();
        }
    }

    void askWhereToKeep(File file, String mime) {
        keeping = file;
        try {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, file.getName()), KEEP);
        } catch (ActivityNotFoundException e) { say("This phone cannot save files from the app."); }
    }

    void showFile(File file, String mime) {
        Uri u = FileShelf.uriFor(file);
        Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        view.setClipData(ClipData.newRawUri("", u));
        try { startActivity(view); } catch (ActivityNotFoundException e) { say("No app on this phone can open this scan."); }
    }

    /* ---------- printing on A4 ---------- */
    void printPage(String title, int marginMm) {
        PrintManager printers = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (printers == null) { say("This phone cannot print."); return; }
        int mils = Math.round(marginMm / 25.4f * 1000f);
        PrintAttributes a4 = new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                .setMinMargins(new PrintAttributes.Margins(mils, mils, mils, mils))
                .build();
        try { printers.print(title, web.createPrintDocumentAdapter(title), a4); } catch (RuntimeException e) { say("Printing did not start. Try again."); }
    }

    private void say(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    /* ---------- the Back button ---------- */
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.registerBack ? window.registerBack() : 'leave'", answer -> {
            if (answer != null && answer.contains("leave")) moveTaskToBack(true);
        });
    }

    @Override protected void onDestroy() {
        if (waiting != null) { waiting.onReceiveValue(null); waiting = null; }
        frame.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
