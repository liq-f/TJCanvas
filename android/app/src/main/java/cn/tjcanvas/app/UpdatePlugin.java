package cn.tjcanvas.app;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 应用内更新。
 *
 * 为什么不交给系统 DownloadManager：
 * 我们的下载地址是 api.github.com 的 release asset 接口，它靠 302 跳到
 * release-assets.githubusercontent.com 才给真实字节，而且必须带
 * Accept: application/octet-stream 才不返回 JSON。DownloadManager 不让我们
 * 控制这两个细节，拿回来的会是几十 KB 的 JSON 而不是 APK。
 *
 * 为什么不用 JS 下载再写文件：
 * 前端没有文件系统权限（没装 Filesystem 插件），23 MB 走 base64 过桥也太浪费。
 * 所以下载和安装都放在原生侧，前端只管「有没有新版」和「进度条」。
 */
@CapacitorPlugin(name = "TjUpdate")
public class UpdatePlugin extends Plugin {

    private static final int MAX_REDIRECTS = 5;
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private volatile boolean cancelled = false;

    /** 下载目录：cache/updates，file_paths.xml 的 cache-path "." 已覆盖 */
    private File targetFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "jike-update.apk");
    }

    /** 已装过「允许安装未知来源」了吗（Android 8+ 需要用户单独授权） */
    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                ok = getContext().getPackageManager().canRequestPackageInstalls();
            } catch (SecurityException e) {
                // 清单里没声明 REQUEST_INSTALL_PACKAGES 时这里会抛 SecurityException，
                // 在插件线程里没人接就会把整个 App 打死。按「未授权」处理即可。
                ok = false;
            }
        }
        ret.put("granted", ok);
        call.resolve(ret);
    }

    /** 跳到系统的「安装未知应用」开关页 */
    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                i.setData(Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            }
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) {
            call.reject("无法打开安装设置：" + e.getMessage());
        }
    }

    /**
     * 下载 APK。进度通过 notifyListeners("progress", {received, total, percent}) 推给前端。
     */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("缺少下载地址");
            return;
        }
        long expectSize = call.getLong("size", 0L) == null ? 0L : call.getLong("size", 0L);
        cancelled = false;

        pool.execute(() -> {
            File out = targetFile();
            if (out.exists() && !out.delete()) {
                call.reject("无法清理旧的安装包");
                return;
            }
            HttpURLConnection conn = null;
            try {
                conn = open(url);
                int code = conn.getResponseCode();
                if (code >= 400) {
                    call.reject("下载失败：HTTP " + code);
                    return;
                }
                long total = conn.getContentLengthLong();
                if (total <= 0) total = expectSize;

                InputStream in = new BufferedInputStream(conn.getInputStream(), 64 * 1024);
                FileOutputStream fos = new FileOutputStream(out);
                byte[] buf = new byte[64 * 1024];
                long got = 0;
                long lastPush = 0;
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (cancelled) {
                        fos.close();
                        in.close();
                        out.delete();
                        call.reject("已取消");
                        return;
                    }
                    fos.write(buf, 0, n);
                    got += n;
                    long now = System.currentTimeMillis();
                    if (now - lastPush > 120) {
                        lastPush = now;
                        JSObject p = new JSObject();
                        p.put("received", got);
                        p.put("total", total);
                        p.put("percent", total > 0 ? Math.min(100, (int) (got * 100 / total)) : -1);
                        notifyListeners("progress", p);
                    }
                }
                fos.flush();
                fos.close();
                in.close();

                // 防呆：跳转链上任何一步出错都可能存下 JSON 或空文件
                if (got < 1024 * 100) {
                    out.delete();
                    call.reject("下载到的文件太小（" + got + " 字节），可能被网络拦截");
                    return;
                }

                JSObject ret = new JSObject();
                ret.put("path", out.getAbsolutePath());
                ret.put("size", got);
                call.resolve(ret);
            } catch (Exception e) {
                if (out.exists()) out.delete();
                call.reject("下载失败：" + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        call.resolve(new JSObject().put("cancelled", true));
    }

    /** 拉起系统安装界面 */
    @PluginMethod
    public void install(PluginCall call) {
        try {
            File apk = targetFile();
            if (!apk.exists()) {
                call.reject("安装包不存在，请重新下载");
                return;
            }
            String authority = getContext().getPackageName() + ".fileprovider";
            Uri uri = FileProvider.getUriForFile(getContext(), authority, apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve(new JSObject().put("launched", true));
        } catch (Exception e) {
            call.reject("无法启动安装：" + e.getMessage());
        }
    }

    /** 手动跟 302：HttpURLConnection 对跨域跳转不保证带对 header */
    private HttpURLConnection open(String url) throws Exception {
        String cur = url;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(cur).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("Accept", "application/octet-stream");
            c.setRequestProperty("User-Agent", "Jike-Android-Updater");
            int code = c.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("重定向缺少 Location");
                cur = loc.startsWith("http") ? loc : new URL(new URL(cur), loc).toString();
                continue;
            }
            return c;
        }
        throw new Exception("重定向次数过多");
    }
}
