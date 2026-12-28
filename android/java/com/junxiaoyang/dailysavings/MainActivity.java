package com.junxiaoyang.dailysavings;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

import java.util.Calendar;
import java.util.HashMap;
import java.util.Map;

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
    private static final String CRASH_LOG = "last_crash.txt";

    /* ------------------------------ 应用内更新 ------------------------------ */
    private static final int APK_VERSION_CODE = 11;
    private static final String APK_VERSION_NAME = "1.0.10";
    private static final int BUILTIN_WWW_VERSION = 29;
    private static final String UPDATE_PREFS = "daily_savings_update";
    private static final String KEY_WWW_VERSION = "www_version";
    private static final String KEY_NOTIFIED_WWW = "notified_www_version";
    private static final String REPO_API = "https://api.github.com/repos/JunXiaoYang-yyds/daily-savings-android/contents/";
    private static final String RAW_FALLBACK = "https://raw.githubusercontent.com/JunXiaoYang-yyds/daily-savings-android/main/";
    private static final String RELEASE_BASE = "https://github.com/JunXiaoYang-yyds/daily-savings-android/releases/download/";
    private static final String[] WWW_FILES = {"index.html", "app.js"};

    private WebView webView;
    private ValueCallback<Uri[]> pendingCallback;
    private String pendingUpdateMsg;
    private String pendingUpdateNotes;
    private boolean pendingUpdateHasApk;
    private int pendingUpdateWwwVer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 全局兜底：任何未捕获异常先写到本机文件，下次打开时显示出来
        installCrashHandler();

        String last = readCrashLog();
        if (last != null && last.length() > 0) {
            showCrashScreen(last);
            return;
        }

        try {
            startApp();
        } catch (Throwable t) {
            writeCrashLog(t);
            showCrashScreen(readCrashLog());
        }
    }

    private void startApp() {
        try { setupWindow(); } catch (Throwable ignored) { }
        // 桌面图标不在这里切换：setComponentEnabledSetting 改 launcher 入口会让系统杀进程（用户看到的是闪退）。
        // 页面切主题时只通过桥记录目标图标，真正切换放在 onStop（离开应用、回到桌面时）执行。
        try { ensureChannel(this); } catch (Throwable ignored) { }
        try { ReminderReceiver.schedule(this); } catch (Throwable ignored) { }
        try { NotificationHelper.showIfDueToday(this); } catch (Throwable ignored) { }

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
                    deferIconSync = true;
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                askNotificationPermissionIfNeeded();
                // 热更 reload 完成后再通知页面，避免 evaluateJavascript 抢在旧文档卸载前丢失
                if (pendingUpdateMsg != null) {
                    String msg = pendingUpdateMsg;
                    String notes = pendingUpdateNotes;
                    boolean hasApk = pendingUpdateHasApk;
                    int ver = pendingUpdateWwwVer;
                    pendingUpdateMsg = null;
                    pendingUpdateNotes = null;
                    pendingUpdateHasApk = false;
                    pendingUpdateWwwVer = 0;
                    notifyPage(msg, hasApk, notes, ver);
                }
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

        // 启动时静默检查更新（后台线程，失败不影响使用）
        new Thread(new Runnable() {
            @Override
            public void run() {
                checkUpdate(false);
            }
        }).start();
    }

    /* ------------------------------ 应用内更新 ------------------------------ */

    /** 页面「检查更新」按钮调用；manual=true 时无论有无更新都回提示。 */
    void checkUpdate(final boolean manual) {
        try {
            String bust = "&t=" + System.currentTimeMillis();
            String json = fetchText(REPO_API + "update.json?ref=main" + bust,
                    RAW_FALLBACK + "update.json?t=" + System.currentTimeMillis());
            if (json == null) {
                if (manual) notifyPage("检查更新失败：连不上 GitHub（可稍后重试）", false);
                return;
            }
            JSONObject info = new JSONObject(json);
            int wwwVer = info.optInt("wwwVersion", BUILTIN_WWW_VERSION);
            int apkVer = info.optInt("apkVersionCode", APK_VERSION_CODE);
            final String apkName = info.optString("apkVersionName", "");
            final String apkTag = info.optString("apkTag", "");
            final String apkAsset = info.optString("apkAsset", "");
            final String notes = info.optString("notes", "");
            pendingApkUrl = (apkTag.length() > 0 && apkAsset.length() > 0)
                    ? RELEASE_BASE + apkTag + "/" + apkAsset : "";

            boolean pageChanged = false;
            if (wwwVer > currentWwwVersion()) {
                pageChanged = downloadWwwFiles();
                if (pageChanged) {
                    getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE).edit()
                            .putInt(KEY_WWW_VERSION, wwwVer).apply();
                }
            }

            boolean apkNew = apkVer > APK_VERSION_CODE && pendingApkUrl.length() > 0;
            if (pageChanged) {
                // 先排好提示，再 reload；onPageFinished 在新页面就绪后投递更新总结
                pendingUpdateMsg = apkNew
                        ? ("发现新版本 " + apkName + "，点「更新」一键安装") : "页面已更新到最新版";
                pendingUpdateNotes = notes;
                pendingUpdateHasApk = apkNew;
                pendingUpdateWwwVer = wwwVer;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (webView != null) {
                            webView.reload();
                        }
                    }
                });
                postUpdateNotification(wwwVer, notes);
            } else if (apkNew) {
                notifyPage("发现新版本 " + apkName + "，点「更新」一键安装", true, notes, wwwVer);
            } else if (manual) {
                notifyPage("已是最新版本（" + APK_VERSION_NAME + "）", false);
            }
        } catch (Throwable t) {
            if (manual) notifyPage("检查更新失败：" + t.getMessage(), false);
        }
    }

    private String pendingApkUrl = "";

    private int currentWwwVersion() {
        return getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE)
                .getInt(KEY_WWW_VERSION, BUILTIN_WWW_VERSION);
    }

    /** 把新版页面资源下载到 filesDir/www/，优先于 assets 加载。 */
    private boolean downloadWwwFiles() {
        File dir = new File(getFilesDir(), "www");
        if (!dir.exists() && !dir.mkdirs()) {
            return false;
        }
        for (String name : WWW_FILES) {
            String bust = "&t=" + System.currentTimeMillis();
            String text = fetchText(REPO_API + "android/www/" + name + "?ref=main" + bust,
                    RAW_FALLBACK + "android/www/" + name + "?t=" + System.currentTimeMillis());
            if (text == null || text.length() < 200) {
                return false;
            }
            File tmp = new File(dir, name + ".tmp");
            File dst = new File(dir, name);
            try {
                FileOutputStream fos = new FileOutputStream(tmp);
                fos.write(text.getBytes(StandardCharsets.UTF_8));
                fos.flush();
                fos.close();
                if (!tmp.renameTo(dst)) {
                    return false;
                }
            } catch (Exception e) {
                return false;
            }
        }
        return true;
    }

    private String fetchText(String primary, String fallback) {
        String s = httpGet(primary);
        if (s == null) {
            s = httpGet(fallback);
        }
        return s;
    }

    private String httpGet(String urlStr) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(urlStr);
            c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            c.setRequestMethod("GET");
            c.setRequestProperty("User-Agent", "DailySavingsApp/1.0");
            c.setRequestProperty("Accept", "application/vnd.github.raw+json");
            c.setRequestProperty("Cache-Control", "no-cache");
            if (c.getResponseCode() != 200) {
                return null;
            }
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            in.close();
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Throwable t) {
            return null;
        } finally {
            if (c != null) {
                c.disconnect();
            }
        }
    }

    private void notifyPage(final String msg, final boolean hasApkUpdate) {
        notifyPage(msg, hasApkUpdate, "", 0);
    }

    /** 把更新结果与本次更新内容摘要传给页面。 */
    private void notifyPage(final String msg, final boolean hasApkUpdate,
                            final String notes, final int wwwVer) {
        evalJs("window.__dsOnUpdate && window.__dsOnUpdate("
                + JSONObject.quote(msg) + ","
                + (hasApkUpdate ? "true" : "false") + ","
                + JSONObject.quote(notes == null ? "" : notes) + ","
                + wwwVer + ")");
    }

    /** 热更完成后发系统通知栏提醒，总结本次更新内容（同一页面版本只通知一次）。 */
    private void postUpdateNotification(int wwwVer, String notes) {
        try {
            SharedPreferences sp = getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE);
            if (sp.getInt(KEY_NOTIFIED_WWW, 0) >= wwwVer) {
                return;
            }
            ensureChannel(this);
            Intent open = new Intent(this, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(this, 0, open, flags);
            String clean = notes == null ? "" : notes.trim().replace("\r", "").replace("\n", " ");
            String summary = clean.length() > 110 ? clean.substring(0, 110) + "…" : clean;
            android.app.Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                b = new android.app.Notification.Builder(this, NOTIF_CHANNEL_ID);
            } else {
                b = new android.app.Notification.Builder(this);
                b.setPriority(android.app.Notification.PRIORITY_DEFAULT);
            }
            b.setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle("每日存钱罐已更新 · 页面 v" + wwwVer)
                    .setContentText(summary.length() > 0 ? summary : "打开 App 查看本次更新内容")
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setStyle(new android.app.Notification.BigTextStyle().bigText(
                            clean.length() > 0 ? clean : "打开 App 查看本次更新内容"));
            android.app.NotificationManager nm =
                    (android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            nm.notify(1002, b.build());
            sp.edit().putInt(KEY_NOTIFIED_WWW, wwwVer).apply();
        } catch (Throwable ignored) {
        }
    }

    /** 页面「更新」按钮调用：下载新 APK 并拉起系统安装界面（只需点一次「安装」）。 */
    void installApk() {
        if (pendingApkUrl.length() == 0) {
            toast("没有待安装的新版本");
            return;
        }
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(pendingApkUrl));
            req.setTitle("每日存钱罐更新");
            req.setDescription("下载完成后点「安装」即可");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "daily-savings-update.apk");
            req.setMimeType("application/vnd.android.package-archive");
            final long id = dm.enqueue(req);

            BroadcastReceiver onDone = new BroadcastReceiver() {
                @Override
                public void onReceive(Context ctx, Intent i) {
                    long got = i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                    if (got != id) {
                        return;
                    }
                    try {
                        Uri uri = dm.getUriForDownloadedFile(id);
                        if (uri != null) {
                            Intent ins = new Intent(Intent.ACTION_VIEW);
                            ins.setDataAndType(uri, "application/vnd.android.package-archive");
                            ins.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(ins);
                        }
                        unregisterReceiver(this);
                    } catch (Throwable ignored) {
                    }
                }
            };
            IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(onDone, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(onDone, filter);
            }
            toast("开始下载新版本，完成后会弹出安装界面");
        } catch (Throwable t) {
            toast("下载失败：" + t.getMessage());
        }
    }

    /* ------------------------------ 崩溃诊断 ------------------------------ */

    private void installCrashHandler() {
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override
            public void uncaughtException(Thread thread, Throwable t) {
                try {
                    writeCrashLog(t);
                } catch (Throwable ignored) {
                }
                if (prev != null) {
                    prev.uncaughtException(thread, t);
                }
            }
        });
    }

    private void writeCrashLog(Throwable t) {
        try {
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            String header = "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")"
                    + " / " + Build.MANUFACTURER + " " + Build.MODEL + "\n";
            FileOutputStream fos = openFileOutput(CRASH_LOG, MODE_PRIVATE);
            fos.write((header + sw.toString()).getBytes(StandardCharsets.UTF_8));
            fos.flush();
            fos.close();
        } catch (Throwable ignored) {
        }
    }

    private String readCrashLog() {
        try {
            InputStream in = openFileInput(CRASH_LOG);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            in.close();
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    /** 崩溃后不再白屏闪退，直接把堆栈显示出来，方便截图定位。 */
    private void showCrashScreen(String log) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(PAGE_BG);
        root.setPadding(24, 48, 24, 24);

        TextView title = new TextView(this);
        title.setText("启动失败（错误详情）");
        title.setTextColor(Color.rgb(14, 74, 56));
        title.setTextSize(20);
        root.addView(title);

        TextView hint = new TextView(this);
        hint.setText("把下面这段截图发给我，就能定位问题。点「清除并重试」可再次尝试启动。");
        hint.setTextColor(Color.rgb(90, 90, 90));
        hint.setTextSize(13);
        hint.setPadding(0, 8, 0, 16);
        root.addView(hint);

        ScrollView scroll = new ScrollView(this);
        TextView body = new TextView(this);
        body.setText(log == null ? "(无日志)" : log);
        body.setTextColor(Color.rgb(30, 30, 30));
        body.setTextSize(11);
        body.setTextIsSelectable(true);
        scroll.addView(body);
        root.addView(scroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));

        Button retry = new Button(this);
        retry.setText("清除并重试");
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    deleteFile(CRASH_LOG);
                } catch (Throwable ignored) {
                }
                recreate();
            }
        });
        root.addView(retry, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        setContentView(root);
    }

    private WebResourceResponse serveAsset(String relPath) {
        if (relPath == null || relPath.indexOf("..") >= 0) {
            return notFound();
        }
        try {
            // 优先加载热更新下载到本机 filesDir 的新版页面
            File local = new File(new File(getFilesDir(), "www"), relPath);
            InputStream in = local.isFile() ? new FileInputStream(local)
                    : getAssets().open(ASSET_DIR + "/" + relPath);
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
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse(mime, "utf-8", 200, "OK", headers, in);
        } catch (Throwable e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                new ByteArrayInputStream("not found".getBytes(StandardCharsets.UTF_8)));
    }

    private void setupWindow() {
        Window window = getWindow();
        window.setStatusBarColor(PAGE_BG);
        window.setNavigationBarColor(PAGE_BG);
        // 只用低版本就存在 API，避免 ART 校验到高版本类型导致整类 VerifyError
        if (Build.VERSION.SDK_INT >= 23) {
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            window.getDecorView().setSystemUiVisibility(flags);
        }
    }

    /* ------------------------------ 主题桌面图标与系统栏 ------------------------------ */

    private static final String[] ICON_THEMES = {"forest", "amber", "ocean", "night", "candy", "comic", "bubble", "aurora", "starry", "neon", "rainbow"};
    private static final String ICON_PREFS = "daily_savings_icon";
    private static final String KEY_ICON_THEME = "icon_theme";
    /** 跳去系统文件选择器/浏览器等外部界面时置 true：本次 onStop 先不切图标，避免外部界面被系统杀进程打断。 */
    private boolean deferIconSync = false;

    /**
     * 只记录目标桌面图标，不立即改 activity-alias。
     * Android 在 alias 开关变化时会杀掉应用进程（表现为切换主题后闪退），所以真正切换延后到 onStop。
     */
    void rememberAppIcon(String preset) {
        try {
            String name = normalizeIconTheme(preset);
            SharedPreferences sp = getSharedPreferences(ICON_PREFS, MODE_PRIVATE);
            if (!name.equals(sp.getString(KEY_ICON_THEME, "forest"))) {
                sp.edit().putString(KEY_ICON_THEME, name).commit();
            }
        } catch (Throwable ignored) {
        }
    }

    /** 按主题名切换桌面图标（activity-alias）；已一致时不重复操作。由 onStop 调用。 */
    void applyAppIcon(String preset) {
        try {
            String name = normalizeIconTheme(preset);
            SharedPreferences sp = getSharedPreferences(ICON_PREFS, MODE_PRIVATE);
            if (!name.equals(sp.getString(KEY_ICON_THEME, "forest"))) {
                sp.edit().putString(KEY_ICON_THEME, name).commit();
            }
            String pkg = getPackageName();
            PackageManager pm = getPackageManager();
            ComponentName target = new ComponentName(pkg, pkg + ".Launcher" + iconAliasSuffix(name));
            boolean targetOn = isAliasEnabled(pm, target, "forest".equals(name));
            boolean othersOff = true;
            for (String t : ICON_THEMES) {
                if (t.equals(name)) {
                    continue;
                }
                ComponentName cn = new ComponentName(pkg, pkg + ".Launcher" + iconAliasSuffix(t));
                if (isAliasEnabled(pm, cn, false)) {
                    othersOff = false;
                }
            }
            if (targetOn && othersOff) {
                return;
            }
            // 先启用目标 alias，再关闭其余，避免出现「一个入口都没有」的瞬间
            pm.setComponentEnabledSetting(target,
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (String t : ICON_THEMES) {
                if (t.equals(name)) {
                    continue;
                }
                ComponentName cn = new ComponentName(pkg, pkg + ".Launcher" + iconAliasSuffix(t));
                pm.setComponentEnabledSetting(cn,
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
            }
        } catch (Throwable ignored) {
        }
    }

    private static String normalizeIconTheme(String preset) {
        if (preset != null) {
            for (String t : ICON_THEMES) {
                if (t.equals(preset)) {
                    return t;
                }
            }
        }
        return "forest";
    }

    private static String iconAliasSuffix(String name) {
        if ("amber".equals(name)) {
            return "Amber";
        }
        if ("ocean".equals(name)) {
            return "Ocean";
        }
        if ("night".equals(name)) {
            return "Night";
        }
        if ("candy".equals(name)) {
            return "Candy";
        }
        if ("comic".equals(name)) {
            return "Comic";
        }
        if ("bubble".equals(name)) {
            return "Bubble";
        }
        if ("aurora".equals(name)) {
            return "Aurora";
        }
        if ("starry".equals(name)) {
            return "Starry";
        }
        if ("neon".equals(name)) {
            return "Neon";
        }
        if ("rainbow".equals(name)) {
            return "Rainbow";
        }
        return "Forest";
    }

    private boolean isAliasEnabled(PackageManager pm, ComponentName cn, boolean defaultOn) {
        int st = pm.getComponentEnabledSetting(cn);
        if (st == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
            return true;
        }
        if (st == PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                || st == PackageManager.COMPONENT_ENABLED_STATE_DISABLED_USER) {
            return false;
        }
        return defaultOn;
    }

    /** 页面主题切换时同步系统状态栏 / 导航栏底色与图标明暗。 */
    private void applyWindowTheme(String bgHex, boolean dark) {
        try {
            int color = Color.parseColor(bgHex);
            Window window = getWindow();
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
            if (Build.VERSION.SDK_INT >= 23) {
                int flags = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (!dark && Build.VERSION.SDK_INT >= 26) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                window.getDecorView().setSystemUiVisibility(flags);
            }
            if (webView != null) {
                webView.setBackgroundColor(color);
            }
        } catch (Throwable ignored) {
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
    protected void onStop() {
        super.onStop();
        try {
            if (deferIconSync) {
                deferIconSync = false;
            } else {
                applyAppIcon(getSharedPreferences(ICON_PREFS, MODE_PRIVATE).getString(KEY_ICON_THEME, "forest"));
            }
        } catch (Throwable ignored) {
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

        /** 页面「检查更新」按钮：后台拉取版本信息并热更新页面。 */
        @JavascriptInterface
        public void checkUpdate() {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    MainActivity.this.checkUpdate(true);
                }
            }).start();
        }

        /** 页面「更新」按钮：下载新 APK 并拉起安装界面。 */
        @JavascriptInterface
        public void installApk() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    MainActivity.this.installApk();
                }
            });
        }

        /** 页面保存自定义提醒：写入偏好并重排闹钟。 */
        @JavascriptInterface
        public void setReminder(final boolean enabled, final int hour, final int minute) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotificationHelper.saveReminder(MainActivity.this, enabled, hour, minute);
                    ReminderReceiver.schedule(MainActivity.this);
                    Calendar now = Calendar.getInstance();
                    int cur = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
                    int target = NotificationHelper.getHour(MainActivity.this) * 60
                            + NotificationHelper.getMinute(MainActivity.this);
                    if (enabled && cur >= target) {
                        NotificationHelper.markShown(MainActivity.this);
                    }
                    toast(enabled
                            ? ("已设置每天 " + pad2(NotificationHelper.getHour(MainActivity.this))
                                + ":" + pad2(NotificationHelper.getMinute(MainActivity.this)) + " 提醒")
                            : "已关闭每日提醒");
                }
            });
        }

        /** 页面保存提醒（支持每日 / 每周 / 每月，跟随存钱模式）：写入偏好并重排闹钟，静默不弹原生提示。 */
        @JavascriptInterface
        public void setReminderEx(final boolean enabled, final int hour, final int minute,
                                  final String mode, final int weekday, final int monthday) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    NotificationHelper.saveReminder(MainActivity.this, enabled, hour, minute, mode, weekday, monthday);
                    ReminderReceiver.schedule(MainActivity.this);
                    Calendar now = Calendar.getInstance();
                    int cur = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
                    int target = NotificationHelper.getHour(MainActivity.this) * 60
                            + NotificationHelper.getMinute(MainActivity.this);
                    if (enabled && cur >= target) {
                        NotificationHelper.markShown(MainActivity.this);
                    }
                }
            });
        }

        /** 读取当前提醒设置，供页面回填。 */
        @JavascriptInterface
        public String getReminder() {
            return NotificationHelper.reminderJson(MainActivity.this);
        }

        /** 用户开启提醒时主动申请通知权限（Android 13+）。 */
        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    askNotificationPermissionIfNeeded();
                }
            });
        }

        /** 页面切换主题时只登记目标桌面图标；真正切换在 onStop（离开应用后）执行，避免切主题时闪退。 */
        @JavascriptInterface
        public void requestAppIcon(final String preset) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    rememberAppIcon(preset);
                }
            });
        }

        /** 兼容旧页面（≤v14）：同样只登记，不再即时切换 alias。 */
        @JavascriptInterface
        public void setAppIcon(final String preset) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    rememberAppIcon(preset);
                }
            });
        }

        /** 页面切换主题时同步系统栏配色（深色主题去掉深色图标标志）。 */
        @JavascriptInterface
        public void setWindowTheme(final String bgHex, final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyWindowTheme(bgHex, dark);
                }
            });
        }
    }

    private static String pad2(int n) {
        return n < 10 ? "0" + n : String.valueOf(n);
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
            deferIconSync = true;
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
            deferIconSync = true;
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
        String mode = NotificationHelper.getMode(ctx);
        String notifText = "week".equals(mode) ? ctx.getString(R.string.notif_text_week)
                : ("month".equals(mode) ? ctx.getString(R.string.notif_text_month)
                : ctx.getString(R.string.notif_text_day));
        b.setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(ctx.getString(R.string.notif_title))
                .setContentText(notifText)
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
