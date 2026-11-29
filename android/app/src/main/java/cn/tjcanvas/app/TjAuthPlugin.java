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

    /** 从保险箱读出 [username, password]，读不到返回 null（原生侧内部用） */
    private String[] savedCredential() {
        String blob = prefs().getString(K_BLOB, null);
        if (blob == null) return null;
        try {
            String plain = open(blob);
            int idx = plain.indexOf('\n');
            String u = idx >= 0 ? plain.substring(0, idx) : plain;
            String p = idx >= 0 ? plain.substring(idx + 1) : "";
            if (u.isEmpty() || p.isEmpty()) return null;
            return new String[]{u, p};
        } catch (Exception e) {
            return null;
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
                + "var y=document.getElementById('yzm1Bar');"
                + "var needCode=y&&getComputedStyle(y).display!=='none';"
                + "u.value=" + jsStr(user) + ";"
                + "p.value=" + jsStr(pass) + ";"
                + "if(needCode)return 'needcode';"
                + "var f=document.getElementById('authen1Form')||document.forms['loginForm'];"
                + "if(!f)return 'other';"
                // 关键：必须走页面自己的提交函数，它才会把密码 RSA 加密后 AJAX 提交。
                // 直接 f.submit() 是明文 POST，服务端会当成坏请求并开始要验证码。
                + "try{"
                + "if(typeof window.validateLoginFields==='function'){window.validateLoginFields('authen1Form');return 'submitted';}"
                + "if(typeof window.doSubmit==='function'){window.doSubmit('j_username');return 'submitted';}"
                + "f.submit();return 'submitted';"
                + "}catch(e){return 'err:'+e.message;}"
                + "})()";
    }

    /**
     * 读取 IAM 页面上的错误/提示文案。结果用 encodeURIComponent 包成纯 ASCII，
     * 避免 evaluateJavascript 对中文做反斜杠-u 转义后不好解析。
     * 返回 'E:<text>' 错误 / 'I:<text>' 提示 / 'C:1' 出现验证码 / '' 无。
     */
    private static final String ERROR_JS = "(function(){"
            + "var e=document.getElementById('errorDivMsg');"
            + "var i=document.getElementById('infoDivMsg');"
            + "var et=e?e.innerText.replace(/\\s+/g,' ').trim():'';"
            + "var it=i?i.innerText.replace(/\\s+/g,' ').trim():'';"
            + "if(et)return encodeURIComponent('E:'+et);"
            + "if(it)return encodeURIComponent('I:'+it);"
            + "var y=document.getElementById('yzm1Bar');"
            + "if(y&&getComputedStyle(y).display!=='none')return 'C%3A1';"
            + "return '';"
            + "})()";

    /** evaluateJavascript 的返回值是 JSON 字符串，去掉引号再 URL 解码 */
    private static String decodeJs(String v) {
        if (v == null) return "";
        String s = v.trim();
        if (s.length() >= 2 && s.startsWith("\"") && s.endsWith("\"")) {
            s = s.substring(1, s.length() - 1);
        }
        if (s.isEmpty() || "null".equals(s)) return "";
        try {
            return java.net.URLDecoder.decode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }

    /** 把 IAM 的原始报错翻译成用户能看懂的一句话 */
    private static String friendlyIamError(String raw) {
        String t = raw;
        if (t.startsWith("E:")) t = t.substring(2);
        else if (t.startsWith("I:")) t = t.substring(2);
        if (t.contains("验证码")) return "NEED_CAPTCHA";
        if (t.contains("锁定") || t.contains("冻结") || t.contains("停用")) {
            return "账号已被锁定，请到统一身份认证平台解锁后再试";
        }
        if (t.contains("密码错误") || t.contains("用户名或密码") || t.contains("认证失败")) {
            String left = "";
            java.util.regex.Matcher m = java.util.regex.Pattern
                    .compile("还有\\s*(\\d+)\\s*次").matcher(t);
            if (m.find()) left = "（还可尝试 " + m.group(1) + " 次）";
            return "学号或密码不正确" + left + "，请检查后重试";
        }
        if (t.contains("二次") || t.contains("动态") || t.contains("OTP") || t.contains("短信")) {
            return "这个账号需要二次认证（动态口令/短信），暂时无法在 App 内直接登录，请改用访问令牌";
        }
        return t.isEmpty() ? "登录失败，请重试" : t;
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

    /**
     * 提交之后盯着 IAM 的报错区。IAM 出错时有时是整页重载、有时是 AJAX 就地刷新，
     * 所以这里用轮询而不是只靠 onPageFinished，两种情况都能抓到。
     * 只有真正出现错误文案才失败；没有文案就说明正在跳转，交给 collect 收尾。
     */
    private void watchIamError(final Handler ui, final WebView web, final boolean[] settled,
                               final Runnable timeout, final PluginCall call) {
        final int[] left = new int[]{25};
        final Runnable[] tick = new Runnable[1];
        tick[0] = () -> {
            if (settled[0]) return;
            if (left[0]-- <= 0) return;
            web.evaluateJavascript(ERROR_JS, ev -> {
                if (settled[0]) return;
                String text = decodeJs(ev);
                if (text.startsWith("C:")) {
                    settled[0] = true;
                    ui.removeCallbacks(timeout);
                    detach(web);
                    call.reject("NEED_CAPTCHA");
                    return;
                }
                if (text.startsWith("E:")) {
                    settled[0] = true;
                    ui.removeCallbacks(timeout);
                    detach(web);
                    call.reject(friendlyIamError(text));
                    return;
                }
                ui.postDelayed(tick[0], 1200);
            });
        };
        ui.postDelayed(tick[0], 1200);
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
                        if (submitted[0]) return;
                        view.evaluateJavascript(fillScript(username, password), value -> {
                            if (settled[0]) return;
                            String v = value == null ? "" : value;
                            if (v.contains("submitted")) {
                                submitted[0] = true;
                                watchIamError(ui, view, settled, timeout, call);
                                return;
                            }
                            if (v.contains("needcode")) {
                                settled[0] = true;
                                ui.removeCallbacks(timeout);
                                detach(web);
                                call.reject("NEED_CAPTCHA");
                            }
                            // 'other' / 'err:' 都不动，等下一次跳转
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

    /** 从 ssologin?token=..&uid=..&ts=.. 里取出三个参数，顺序 [uid, token, ts] */
    private static String[] parseSsologin(String url) {
        try {
            String qs = url.contains("?") ? url.substring(url.indexOf('?') + 1) : "";
            String uid = null, token = null, ts = null;
            for (String kv : qs.split("&")) {
                int i = kv.indexOf('=');
                if (i <= 0) continue;
                String k = kv.substring(0, i);
                String v = java.net.URLDecoder.decode(kv.substring(i + 1), "UTF-8");
                if ("uid".equals(k)) uid = v;
                else if ("token".equals(k)) token = v;
                else if ("ts".equals(k)) ts = v;
            }
            if (uid == null || token == null) return null;
            return new String[]{uid, token, ts == null ? String.valueOf(System.currentTimeMillis()) : ts};
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * 用 ssologin 带回的 uid/token/ts 换 sessionid（就是 X-Token）。
     * 这是 1.tongji 前端自己做的事，这里在原生侧直接做掉，省掉一次页面渲染。
     */
    private static String exchangeSession(String uid, String token, String ts) {
        java.net.HttpURLConnection c = null;
        try {
            String body = "{\"uid\":\"" + uid + "\",\"token\":\"" + token + "\",\"ts\":" + ts + "}";
            c = (java.net.HttpURLConnection) new java.net.URL(
                    "https://1.tongji.edu.cn/api/sessionservice/session/login").openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(15000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json;charset=UTF-8");
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Origin", "https://1.tongji.edu.cn");
            c.setRequestProperty("Referer", "https://1.tongji.edu.cn/");
            c.getOutputStream().write(body.getBytes("UTF-8"));
            if (c.getResponseCode() != 200) return null;
            java.io.InputStream in = c.getInputStream();
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            org.json.JSONObject o = new org.json.JSONObject(bo.toString("UTF-8"));
            if (o.optInt("code", -1) != 200) return null;
            return o.optJSONObject("data") == null ? null : o.getJSONObject("data").optString("sessionid", "");
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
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
            final boolean[] submitted = new boolean[]{false};
            final int[] tries = new int[]{0};

            // 复用保险箱里的凭据：1.tongji 的 client_id 与 Canvas 不同，
            // SSO 会话不一定互通，IAM 可能要求重新认证一次。
            final String[] cred = savedCredential();
            final String cu = cred == null ? "" : cred[0];
            final String cp = cred == null ? "" : cred[1];

            final Runnable timeout = () -> {
                if (settled[0]) return;
                settled[0] = true;
                detach(web);
                call.reject("教务处会话获取超时，请稍后重试");
            };
            ui.postDelayed(timeout, 60000);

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
                    if (tries[0] >= 30) {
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
                /**
                 * 必须在页面开始加载前抓 URL：ssologin 页面的脚本拿到 token 后会
                 * 立刻 history.replaceState 把查询串抹掉，等 onPageFinished 就晚了。
                 */
                @Override
                public void onPageStarted(WebView view, String u, android.graphics.Bitmap favicon) {
                    if (settled[0]) return;
                    android.util.Log.i("TjAuth", "jw page started: " + u);
                    if (u != null && u.contains("ssologin") && u.contains("token=")) {
                        final String[] q = parseSsologin(u);
                        if (q != null) {
                            view.stopLoading();
                            new Thread(() -> {
                                String sid = exchangeSession(q[0], q[1], q[2]);
                                ui.post(() -> {
                                    if (settled[0]) return;
                                    if (sid != null && !sid.isEmpty()) {
                                        settled[0] = true;
                                        ui.removeCallbacks(timeout);
                                        jwToken = sid;
                                        prefs().edit().putString(K_JW_TOKEN, sid).apply();
                                        detach(web);
                                        JSObject ret = new JSObject();
                                        ret.put("token", sid);
                                        ret.put("cached", false);
                                        call.resolve(ret);
                                        return;
                                    }
                                    ui.postDelayed(probe[0], 1200);
                                });
                            }).start();
                        }
                    }
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest req) {
                    if (!settled[0] && req != null) {
                        android.util.Log.i("TjAuth", "jw nav: " + req.getUrl());
                    }
                    return false;
                }

                @Override
                public void onPageFinished(WebView view, String u) {
                    if (settled[0]) return;
                    android.util.Log.i("TjAuth", "jw page finished: " + u);
                    // 教务处用的 client_id 与 Canvas 不同，SSO 会话可能不互通，
                    // IAM 会要求再认证一次。这时用保险箱里的凭据自动填表。
                    if (u.startsWith("https://iam.tongji.edu.cn/") && !submitted[0]) {
                        if (cu.isEmpty() || cp.isEmpty()) return;
                        submitted[0] = true;
                        view.evaluateJavascript(fillScript(cu, cp), value -> {
                            android.util.Log.i("TjAuth", "jw iam fill: " + value);
                        });
                        return;
                    }
                    // SSO 回跳地址里直接带着 uid / token / ts，可以自己换 sessionid，
                    // 不必等页面里的前端脚本跑完（弱网或明文被拦时更可靠）。
                    if (u.contains("ssologin") && u.contains("token=")) {
                        final String[] q = parseSsologin(u);
                        if (q != null) {
                            new Thread(() -> {
                                String sid = exchangeSession(q[0], q[1], q[2]);
                                ui.post(() -> {
                                    if (settled[0]) return;
                                    if (sid != null && !sid.isEmpty()) {
                                        settled[0] = true;
                                        ui.removeCallbacks(timeout);
                                        jwToken = sid;
                                        prefs().edit().putString(K_JW_TOKEN, sid).apply();
                                        detach(web);
                                        JSObject ret = new JSObject();
                                        ret.put("token", sid);
                                        ret.put("cached", false);
                                        call.resolve(ret);
                                        return;
                                    }
                                    ui.postDelayed(probe[0], 1200);
                                });
                            }).start();
                            return;
                        }
                    }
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
