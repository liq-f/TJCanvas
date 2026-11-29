package cn.tjcanvas.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * 学号密码的本地保险箱：AndroidKeyStore 里的 AES-GCM 密钥 + SharedPreferences 里的密文。
 * 密钥不出 TEE/StrongBox，SharedPreferences 里只有 iv+密文，卸载 App 即失效。
 *
 * 抽成静态类是因为除了 TjAuthPlugin（登录）之外，WebShellActivity（App 内嵌网页）
 * 也要在统一身份认证页自动填表，两处必须用同一份凭据、同一个 alias。
 */
final class CredVault {

    static final String PREFS = "tjcanvas_secure";
    private static final String K_ALIAS = "tjcanvas_cred_key";
    private static final String K_BLOB = "cred_blob";

    private CredVault() {}

    private static SecretKey key() throws Exception {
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

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String seal(Context ctx, String plain) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = c.getIV();
        byte[] ct = c.doFinal(plain.getBytes("UTF-8"));
        byte[] out = new byte[iv.length + ct.length];
        System.arraycopy(iv, 0, out, 0, iv.length);
        System.arraycopy(ct, 0, out, iv.length, ct.length);
        return Base64.encodeToString(out, Base64.NO_WRAP);
    }

    static String open(Context ctx, String blob) throws Exception {
        byte[] all = Base64.decode(blob, Base64.NO_WRAP);
        byte[] iv = new byte[12];
        byte[] ct = new byte[all.length - 12];
        System.arraycopy(all, 0, iv, 0, 12);
        System.arraycopy(all, 12, ct, 0, ct.length);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
        return new String(c.doFinal(ct), "UTF-8");
    }

    static void save(Context ctx, String username, String password) throws Exception {
        prefs(ctx).edit().putString(K_BLOB, seal(ctx, username + "\n" + password)).apply();
    }

    static void clear(Context ctx) {
        prefs(ctx).edit().remove(K_BLOB).apply();
    }

    /** 读 [username, password]，没有就返回 null */
    static String[] load(Context ctx) {
        String blob = prefs(ctx).getString(K_BLOB, null);
        if (blob == null) return null;
        try {
            String plain = open(ctx, blob);
            int idx = plain.indexOf('\n');
            String u = idx >= 0 ? plain.substring(0, idx) : plain;
            String p = idx >= 0 ? plain.substring(idx + 1) : "";
            if (u.isEmpty() || p.isEmpty()) return null;
            return new String[]{u, p};
        } catch (Exception e) {
            return null;
        }
    }

    /* --------------------------- IAM 表单自动填充脚本 --------------------------- */

    static String jsStr(String s) {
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
     * 返回 'submitted' / 'other'（不是登录页，继续等跳转）/ 'needcode'（出现验证码）/ 'err:...'。
     * 必须走页面自己的 validateLoginFields / doSubmit —— 它会把密码 RSA 加密后 AJAX 提交；
     * 直接 form.submit() 是明文 POST，服务端会当成坏请求并开始要验证码。
     */
    static String fillScript(String user, String pass) {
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
                + "try{"
                + "if(typeof window.validateLoginFields==='function'){window.validateLoginFields('authen1Form');return 'submitted';}"
                + "if(typeof window.doSubmit==='function'){window.doSubmit('j_username');return 'submitted';}"
                + "f.submit();return 'submitted';"
                + "}catch(e){return 'err:'+e.message;}"
                + "})()";
    }
}
