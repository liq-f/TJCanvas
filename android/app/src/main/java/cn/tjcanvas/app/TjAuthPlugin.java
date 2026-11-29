package cn.tjcanvas.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.view.ViewGroup;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.security.KeyStore;
import java.util.LinkedHashMap;
import java.util.Map;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * 同济统一身份认证登录 + 本地凭据保险箱。
 *
 * 为什么用隐藏 WebView 而不是直接 POST：
 * IAM 的登录表单会经过 ActionAuthChain / AuthnEngine 多跳，还可能有验证码、
 * 二次认证等分支。用真实 WebView 跑完整流程最稳，而且登录后拿到的 Cookie
 * 会留在 WebView 的 CookieStore 里 —— CapacitorHttp 与它共用同一个
 * CookieHandler，所以 Canvas / 教务处 / 录课平台都能直接带着会话访问。
 */
@CapacitorPlugin(name = "TjAuth")
public class TjAuthPlugin extends Plugin {

    private static final String AUTH_URL =
            "https://iam.tongji.edu.cn/idp/oauth2/authorize"
                    + "?client_id=SYS20230086"
                    + "&redirect_uri=https%3A%2F%2Fcanvas.tongji.edu.cn%2Flogin%2Foauth2%2Fcallback"
                    + "&response_type=code&scope=openid+profile+email";

    /** 登录成功后要顺便建立会话的站点（SSO 会自动放行） */
    private static final String[] WARMUP_URLS = {
            "https://canvas.tongji.edu.cn/",
            "https://look.tongji.edu.cn/education/?tenant_code=222",
            "https://1.tongji.edu.cn/",
    };

    private static final String[] COOKIE_HOSTS = {
            "https://canvas.tongji.edu.cn/",
            "https://iam.tongji.edu.cn/",
            "https://look.tongji.edu.cn/",
            "https://1.tongji.edu.cn/",
    };

    private static final String PREFS = "tjcanvas_secure";
    private static final String K_ALIAS = "tjcanvas_cred_key";
    private static final String K_BLOB = "cred_blob";
    private static final String K_JW_TOKEN = "jw_token";

    /** 1.tongji 的会话令牌（X-Token 头），换到后缓存起来 */
    private String jwToken;

    /** 读 sessionStorage / localStorage 里的 sessionid —— 1.tongji 用它当 X-Token */
    private static final String READ_JW_TOKEN_JS =
            "(function(){try{"
                    + "var t=sessionStorage.getItem('sessionid')||localStorage.getItem('sessionid');"
                    + "return t?String(t):'';"
                    + "}catch(e){return '';}})()";

    /* ------------------------------ 凭据保险箱 ------------------------------ */

    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(K_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(K_ALIAS, null)).getSecretKey();
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(
                K_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return kg.generateKey();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private String seal(String plain) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = c.getIV();
        byte[] ct = c.doFinal(plain.getBytes("UTF-8"));
        byte[] out = new byte[iv.length + ct.length];
        System.arraycopy(iv, 0, out, 0, iv.length);
        System.arraycopy(ct, 0, out, iv.length, ct.length);
        return Base64.encodeToString(out, Base64.NO_WRAP);
    }

    private String open(String blob) throws Exception {
        byte[] all = Base64.decode(blob, Base64.NO_WRAP);
        byte[] iv = new byte[12];
        byte[] ct = new byte[all.length - 12];
        System.arraycopy(all, 0, iv, 0, 12);
        System.arraycopy(all, 12, ct, 0, ct.length);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
        return new String(c.doFinal(ct), "UTF-8");
    }

    @PluginMethod
    public void saveCredentials(PluginCall call) {
        String username = call.getString("username", "");
        String password = call.getString("password", "");
        if (username.isEmpty() || password.isEmpty()) {
            call.reject("学号和密码都不能为空");
            return;
        }
        try {
            String blob = seal(username + "\n" + password);
            prefs().edit().putString(K_BLOB, blob).apply();
            JSObject ret = new JSObject();
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("保存凭据失败：" + e.getMessage());
        }
    }

    @PluginMethod
    public void loadCredentials(PluginCall call) {
        JSObject ret = new JSObject();
        String blob = prefs().getString(K_BLOB, null);
        if (blob == null) {
            ret.put("username", "");
            ret.put("password", "");
            call.resolve(ret);
            return;
        }
        try {
            String plain = open(blob);
            int idx = plain.indexOf('\n');
            ret.put("username", idx >= 0 ? plain.substring(0, idx) : plain);
            ret.put("password", idx >= 0 ? plain.substring(idx + 1) : "");
        } catch (Exception e) {
            ret.put("username", "");
            ret.put("password", "");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearCredentials(PluginCall call) {
        prefs().edit().remove(K_BLOB).apply();
        JSObject ret = new JSObject();
        ret.put("cleared", true);
        call.resolve(ret);
    }

    /* -------------------------------- 会话 Cookie -------------------------------- */

    private Map<String, String> readCookies() {
        CookieManager cm = CookieManager.getInstance();
        cm.flush();
        Map<String, String> out = new LinkedHashMap<>();
        for (String host : COOKIE_HOSTS) {
            String c = cm.getCookie(host);
            if (c != null && !c.isEmpty()) out.put(host, c);
        }
        return out;
    }

    @PluginMethod
    public void session(PluginCall call) {
        JSObject cookies = new JSObject();
        Map<String, String> map = readCookies();
        for (Map.Entry<String, String> e : map.entrySet()) cookies.put(e.getKey(), e.getValue());
        JSObject ret = new JSObject();
        ret.put("cookies", cookies);
        ret.put("canvas", map.containsKey("https://canvas.tongji.edu.cn/"));
        call.resolve(ret);
    }

    @PluginMethod
    public void logout(PluginCall call) {
        CookieManager cm = CookieManager.getInstance();
        for (String host : COOKIE_HOSTS) {
            String c = cm.getCookie(host);
            if (c == null) continue;
            for (String one : c.split(";")) {
                String name = one.split("=", 2)[0].trim();
                if (name.isEmpty()) continue;
                cm.setCookie(host, name + "=; Max-Age=0; Path=/");
            }
        }
        cm.flush();
        prefs().edit().remove(K_BLOB).apply();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    /* --------------------------------- 登录流程 --------------------------------- */

    private static String jsStr(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (char ch : s.toCharArray()) {
            switch (ch) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                default:
                    if (ch < 0x20) sb.append(String.format("\\u%04x", (int) ch));
                    else sb.append(ch);
            }
        }
        return sb.append('"').toString();
    }

    /**
     * 在 IAM 页面上填表并提交。
     * 返回 'loginpage'（这是登录表单，已填已提交）/ 'other'（不是登录页，继续等跳转）/
     * 'needcode'（出现验证码）/ 'err:...'。
     * 关键点：不是登录页时必须返回 'other' 而不是失败，否则中间跳转页会被误判成密码错误。
     */
    private static String fillScript(String user, String pass) {
        return "(function(){"
                + "var u=document.querySelector('input[name=\"j_username\"]');"
                + "var p=document.querySelector('input[name=\"j_password\"]');"
                + "if(!u||!p)return 'other';"
                + "var y=document.getElementById('j_checkcode');"
                + "var ybox=y?y.closest('.yzmBar'):null;"
                + "var needCode=ybox&&getComputedStyle(ybox).display!=='none';"
                + "u.value=" + jsStr(user) + ";"
                + "p.value=" + jsStr(pass) + ";"
                + "if(needCode)return 'needcode';"
                + "var f=document.getElementById('authen1Form')||document.forms['loginForm'];"
                + "if(!f)return 'loginpage';"
                + "try{f.submit();}catch(e){return 'err:'+e.message;}"
                + "return 'loginpage';"
                + "})()";
    }

    /**
     * 隐藏 WebView 必须挂到视图树上，否则部分 ROM 上不跑 JS 定时器、也不做布局，
     * IAM 的跳转脚本会卡住。挂一个 1×1 全透明、移出可视区的实例最稳。
     */
    private void attach(WebView web) {
        try {
            ViewGroup root = getActivity().findViewById(android.R.id.content);
            if (root == null) return;
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(1, 1);
            lp.leftMargin = -2;
            lp.topMargin = -2;
            web.setAlpha(0f);
            web.setVisibility(android.view.View.INVISIBLE);
            root.addView(web, lp);
        } catch (Exception ignored) {
            /* 挂不上也继续，evaluateJavascript 多数情况仍可用 */
        }
    }

    private void detach(WebView web) {
        try {
            ViewGroup root = getActivity().findViewById(android.R.id.content);
            if (root != null) root.removeView(web);
        } catch (Exception ignored) {
            /* 忽略 */
        }
        try {
            web.stopLoading();
            web.destroy();
        } catch (Exception ignored) {
            /* 忽略 */
        }
    }

    @PluginMethod
    public void login(final PluginCall call) {
        final String username = call.getString("username", "");
        final String password = call.getString("password", "");
        if (username.isEmpty() || password.isEmpty()) {
            call.reject("请填写学号和密码");
            return;
        }

        getActivity().runOnUiThread(() -> {
            final WebView web = new WebView(getActivity());
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setUserAgentString(s.getUserAgentString());
            attach(web);

            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(web, true);

            final Handler ui = new Handler(Looper.getMainLooper());
            final boolean[] settled = new boolean[]{false};
            final boolean[] submitted = new boolean[]{false};
            final int[] warmIndex = new int[]{0};

            final Runnable timeout = () -> {
                if (settled[0]) return;
                settled[0] = true;
                detach(web);
                call.reject("登录超时，请检查网络后重试");
            };
            ui.postDelayed(timeout, 120000);

            final Runnable[] collect = new Runnable[1];
            collect[0] = () -> {
                if (warmIndex[0] < WARMUP_URLS.length) {
                    String u = WARMUP_URLS[warmIndex[0]];
                    warmIndex[0] += 1;
                    ui.postDelayed(() -> web.loadUrl(u), 900);
                    return;
                }
                if (settled[0]) return;
                settled[0] = true;
                ui.removeCallbacks(timeout);
                Map<String, String> map = readCookies();
                detach(web);
                if (!map.containsKey("https://canvas.tongji.edu.cn/")) {
                    call.reject("登录没有拿到 Canvas 会话，请重试");
                    return;
                }
                JSObject cookies = new JSObject();
                for (Map.Entry<String, String> e : map.entrySet()) cookies.put(e.getKey(), e.getValue());
                JSObject ret = new JSObject();
                ret.put("cookies", cookies);
                ret.put("ok", true);
                call.resolve(ret);
            };

            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String url) {
                    if (settled[0]) return;
                    if (url.startsWith("https://canvas.tongji.edu.cn/")) {
                        // 回到 Canvas 就算登录成功，接着把其它站点的会话也建起来
                        if (!submitted[0]) return;
                        ui.removeCallbacks(timeout);
                        ui.postDelayed(collect[0], 600);
                        return;
                    }
                    if (url.startsWith("https://look.tongji.edu.cn/")
                            || url.startsWith("https://1.tongji.edu.cn/")) {
                        ui.postDelayed(collect[0], 500);
                        return;
                    }
                    if (url.startsWith("https://iam.tongji.edu.cn/")) {
                        view.evaluateJavascript(fillScript(username, password), value -> {
                            if (settled[0]) return;
                            String v = value == null ? "" : value;
                            if (v.contains("loginpage")) {
                                submitted[0] = true;
                            } else if (v.contains("needcode")) {
                                settled[0] = true;
                                ui.removeCallbacks(timeout);
                                detach(web);
                                call.reject("NEED_CAPTCHA");
                            } else if (submitted[0]) {
                                // 提交过又回到登录页 —— 账号或密码不对
                                settled[0] = true;
                                ui.removeCallbacks(timeout);
                                detach(web);
                                call.reject("学号或密码不正确");
                            }
                        });
                    }
                }
            });

            web.loadUrl(AUTH_URL);
        });
    }

    /** 让其它站点（录课、教务处）也用现有 SSO 会话握手一次 */
    @PluginMethod
    public void warmup(PluginCall call) {        final String url = call.getString("url", "");
        if (url.isEmpty()) {
            call.reject("缺少 url");
            return;
        }
        getActivity().runOnUiThread(() -> {
            final WebView web = new WebView(getActivity());
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setDomStorageEnabled(true);
            attach(web);
            final Handler ui = new Handler(Looper.getMainLooper());
            final boolean[] done = new boolean[]{false};
            final Runnable finish = () -> {
                if (done[0]) return;
                done[0] = true;
                Map<String, String> map = readCookies();
                detach(web);
                JSObject cookies = new JSObject();
                for (Map.Entry<String, String> e : map.entrySet()) cookies.put(e.getKey(), e.getValue());
                JSObject ret = new JSObject();
                ret.put("cookies", cookies);
                call.resolve(ret);
            };
            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String u) {
                    ui.postDelayed(finish, 700);
                }
            });
            ui.postDelayed(finish, 8000);
            web.loadUrl(url);
        });
    }

    /* --------------------------- 教务处（1.tongji）会话 --------------------------- */

    private String cachedJwToken() {
        if (jwToken != null && !jwToken.isEmpty()) return jwToken;
        jwToken = prefs().getString(K_JW_TOKEN, "");
        return jwToken == null ? "" : jwToken;
    }

    @PluginMethod
    public void jwToken(PluginCall call) {
        JSObject ret = new JSObject();
        String t = cachedJwToken();
        ret.put("token", t);
        ret.put("cached", !t.isEmpty());
        call.resolve(ret);
    }

    /**
     * 打开一次 1.tongji.edu.cn，让页面自己完成 code→sessionid 的交换，
     * 然后把 sessionStorage 里的 sessionid 读出来当作 X-Token 用。
     * 页面本身不显示，跑完就销毁。
     */
    @PluginMethod
    public void jwLogin(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            final WebView web = new WebView(getActivity());
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            attach(web);

            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(web, true);

            final Handler ui = new Handler(Looper.getMainLooper());
            final boolean[] settled = new boolean[]{false};
            final int[] tries = new int[]{0};

            final Runnable timeout = () -> {
                if (settled[0]) return;
                settled[0] = true;
                detach(web);
                call.reject("教务处会话获取超时，请稍后重试");
            };
            ui.postDelayed(timeout, 40000);

            final Runnable[] probe = new Runnable[1];
            probe[0] = () -> {
                if (settled[0]) return;
                web.evaluateJavascript(READ_JW_TOKEN_JS, value -> {
                    if (settled[0]) return;
                    String v = value == null ? "" : value.replace("\"", "").trim();
                    if (!v.isEmpty() && !v.equals("null")) {
                        settled[0] = true;
                        ui.removeCallbacks(timeout);
                        jwToken = v;
                        prefs().edit().putString(K_JW_TOKEN, v).apply();
                        detach(web);
                        JSObject ret = new JSObject();
                        ret.put("token", v);
                        ret.put("cached", false);
                        call.resolve(ret);
                        return;
                    }
                    tries[0] += 1;
                    if (tries[0] >= 12) {
                        settled[0] = true;
                        ui.removeCallbacks(timeout);
                        detach(web);
                        call.reject("没有拿到教务处会话，请先在 App 里用学号密码登录一次");
                        return;
                    }
                    ui.postDelayed(probe[0], 1200);
                });
            };

            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String u) {
                    if (settled[0]) return;
                    ui.postDelayed(probe[0], 1200);
                }
            });

            web.loadUrl("https://1.tongji.edu.cn/");
        });
    }

    @PluginMethod
    public void clearJwToken(PluginCall call) {
        jwToken = "";
        prefs().edit().remove(K_JW_TOKEN).apply();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }
}
