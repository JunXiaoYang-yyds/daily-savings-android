package com.junxiaoyang.dailysavings;

import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 每日存钱罐：一个只装本机页面的 WebView 壳。
 * 页面资源在 assets/www 里，通过 https://ds.local/ 拦截提供，数据存在该来源的 localStorage 中，完全离线。
 */
public class MainActivity extends Activity {

    static final String BASE_URL = "https://ds.local/";
    private static final String ASSET_DIR = "www";
    private static final String NOTIF_CHANNEL_ID = "daily_savings_reminder";
    private static final int REQ_PICK_BACKUP = 1001;
    private static final int REQ_NOTIF_PERM = 1002;
    private static final int PAGE_BG = 0xFFF6F1E7;

    private WebView webView;
    private ValueCallback<Uri[]> pendingCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        setupWindow();
        ensureChannel(this);
        ReminderReceiver.schedule(this);
        NotificationHelper.showIfDueToday(this);

        webView = new WebView(this);
        webView.setBackgroundColor(PAGE_BG);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (u != null && "https".equals(u.getScheme()) && "ds.local".equals(u.getHost())) {
                    String path = u.getPath();
                    if (path == null || path.length() == 0 || "/".equals(path)) {
                        path = "/index.html";
                    }
                    return serveAsset(path.substring(1));
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && url.startsWith(BASE_URL)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                askNotificationPermissionIfNeeded();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                return launchBackupPicker(callback);
            }
        });

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        setContentView(webView);
        webView.loadUrl(BASE_URL + "index.html");
    }

    private WebResourceResponse serveAsset(String relPath) {
        if (relPath == null || relPath.indexOf("..") >= 0) {
            return notFound();
        }
        try {
            InputStream in = getAssets().open(ASSET_DIR + "/" + relPath);
            String mime;
            if (relPath.endsWith(".js")) {
                mime = "application/javascript";
            } else if (relPath.endsWith(".css")) {
                mime = "text/css";
            } else if (relPath.endsWith(".json")) {
                mime = "application/json";
            } else if (relPath.endsWith(".svg")) {
                mime = "image/svg+xml";
            } else if (relPath.endsWith(".png")) {
                mime = "image/png";
            } else {
                mime = "text/html";
            }
            return new WebResourceResponse(mime, "utf-8", in);
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                new ByteArrayInputStream("not found".getBytes(StandardCharsets.UTF_8)));
    }

    private void setupWindow() {
        Window window = getWindow();
        window.setStatusBarColor(PAGE_BG);
        window.setNavigationBarColor(PAGE_BG);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = window.getInsetsController();
            if (c != null) {
                c.setSystemBarsAppearance(
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
        } else if (Build.VERSION.SDK_INT >= 23) {
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            window.getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidBridge");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /* ------------------------------ 与页面互通的桥 ------------------------------ */

    private class Bridge {
        /** 导出备份：写到系统「下载」目录，无需存储权限。 */
        @JavascriptInterface
        public void saveBackup(final String json, final String fileName) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    doSaveBackup(json, fileName);
                }
            });
        }

        /** 导入备份：拉起系统文件选择器。 */
        @JavascriptInterface
        public void pickBackup() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    launchLegacyPicker();
                }
            });
        }
    }

    private void doSaveBackup(String json, String fileName) {
        String name = (fileName == null || fileName.length() == 0) ? "存钱记录.json" : fileName;
        name = name.replace('/', '_').replace('\\', '_').replace(":", "_");
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                Api29.saveToDownloads(this, json, name);
                toast("已导出到「下载」：" + name);
            } else {
                File dir = getExternalFilesDir(null);
                if (dir == null) {
                    dir = getFilesDir();
                }
                File out = new File(dir, name);
                FileOutputStream fos = new FileOutputStream(out);
                fos.write(json.getBytes(StandardCharsets.UTF_8));
                fos.flush();
                fos.close();
                toast("已导出到：" + out.getAbsolutePath());
            }
        } catch (Exception e) {
            toast("保存备份失败：" + e.getMessage());
        }
    }

    /** Android 10+ 的 MediaStore.Downloads 写法单独放一层，避免低版本校验到新 API。 */
    private static final class Api29 {
        static void saveToDownloads(MainActivity act, String json, String name) throws Exception {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = act.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new IOException("无法创建下载文件");
            }
            OutputStream os = act.getContentResolver().openOutputStream(uri);
            if (os == null) {
                throw new IOException("无法写入下载文件");
            }
            os.write(json.getBytes(StandardCharsets.UTF_8));
            os.flush();
            os.close();
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            act.getContentResolver().update(uri, values, null, null);
        }
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    /** 旧路径：WebChromeClient 未接管 onShowFileChooser 时使用。 */
    private void launchLegacyPicker() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain"});
        try {
            startActivityForResult(intent, REQ_PICK_BACKUP);
        } catch (Exception e) {
            toast("没有可用的文件选择器");
            evalJs("window.__dsOnImportError && window.__dsOnImportError('没有可用的文件选择器')");
        }
    }

    private boolean launchBackupPicker(final ValueCallback<Uri[]> callback) {
        if (pendingCallback != null) {
            pendingCallback.onReceiveValue(null);
            pendingCallback = null;
        }
        pendingCallback = callback;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain"});
        try {
            startActivityForResult(intent, REQ_PICK_BACKUP);
            return true;
        } catch (Exception e) {
            pendingCallback = null;
            toast("没有可用的文件选择器");
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_PICK_BACKUP) {
            Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
            if (pendingCallback != null) {
                ValueCallback<Uri[]> cb = pendingCallback;
                pendingCallback = null;
                if (uri == null) {
                    cb.onReceiveValue(null);
                } else {
                    cb.onReceiveValue(new Uri[]{uri});
                }
                return;
            }
            if (uri != null) {
                deliverBackup(uri);
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void deliverBackup(Uri uri) {
        try {
            InputStream in = getContentResolver().openInputStream(uri);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            in.close();
            String text = new String(out.toByteArray(), StandardCharsets.UTF_8);
            evalJs("window.__dsOnImport && window.__dsOnImport(" + JSONObject.quote(text) + ")");
        } catch (Exception e) {
            evalJs("window.__dsOnImportError && window.__dsOnImportError('读取文件失败')");
        }
    }

    private void evalJs(final String js) {
        if (webView == null) {
            return;
        }
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(js, null);
                }
            }
        });
    }

    /* ------------------------------ 通知提醒 ------------------------------ */

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(NOTIF_CHANNEL_ID, ctx.getString(R.string.notif_channel_name), NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription(ctx.getString(R.string.notif_channel_desc));
            nm.createNotificationChannel(ch);
        }
    }

    /** 发一条通知；点击后回到 MainActivity。 */
    static void postReminder(Context ctx) {
        ensureChannel(ctx);
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, flags);

        android.app.Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new android.app.Notification.Builder(ctx, NOTIF_CHANNEL_ID);
        } else {
            b = new android.app.Notification.Builder(ctx);
            b.setPriority(android.app.Notification.PRIORITY_DEFAULT);
        }
        b.setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(ctx.getString(R.string.notif_title))
                .setContentText(ctx.getString(R.string.notif_text))
                .setContentIntent(pi)
                .setAutoCancel(true);
        android.app.NotificationManager nm = (android.app.NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.notify(1001, b.build());
    }

    private void askNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF_PERM);
            }
        }
    }
}
