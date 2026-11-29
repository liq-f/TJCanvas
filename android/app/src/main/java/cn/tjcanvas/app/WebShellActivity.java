package cn.tjcanvas.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

/**
 * App 内嵌网页（录课回看、Canvas 网页版等）。
 *
 * 为什么不再用系统浏览器：
 * 系统浏览器有自己独立的 Cookie 空间，用户在 App 里登录过统一身份认证之后，
 * 点「浏览器打开」还是要在浏览器里重新登录一遍。
 * 这里用 App 自己的 WebView —— 它与隐藏登录 WebView 共用同一个 CookieManager，
 * 也与会话预热时建立的 look / canvas / 1.tongji 会话共用，
 * 所以打开就是已登录状态，不需要再输一次密码。
 *
 * 万一会话过期，页面会跳到 IAM 登录页，这里会用保险箱里的学号密码自动填表提交。
 */
public class WebShellActivity extends Activity {

    public static final String EXTRA_URL = "url";
    public static final String EXTRA_TITLE = "title";

    private WebView web;
    private ProgressBar bar;
    /** 每个 IAM 页面只自动提交一次，避免错误密码反复触发风控 */
    private boolean iamSubmitted;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String url = getIntent().getStringExtra(EXTRA_URL);
        if (url == null || url.isEmpty()) {
            finish();
            return;
        }

        FrameLayout root = new FrameLayout(this);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        web = new WebView(this);
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setVisibility(ViewGroup.GONE);

        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        FrameLayout.LayoutParams blp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 6);
        root.addView(bar, blp);
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setUserAgentString(s.getUserAgentString() + " TJCanvas/1.0");
        // 允许自动播放录播视频
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) {
            cm.setAcceptThirdPartyCookies(web, true);
        }

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int p) {
                bar.setProgress(p);
                bar.setVisibility(p >= 100 ? ViewGroup.GONE : ViewGroup.VISIBLE);
            }
        });

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String u, Bitmap favicon) {
                if (u != null && !u.startsWith("https://iam.tongji.edu.cn/")) iamSubmitted = false;
            }

            @Override
            public void onPageFinished(WebView view, String u) {
                CookieManager.getInstance().flush();
                tryAutoLogin(view, u);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return handleUrl(req.getUrl().toString());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String u) {
                return handleUrl(u);
            }
        });

        web.loadUrl(url);
    }

    /** 外链（非同济域名）交给系统浏览器，其余留在 App 内 */
    private boolean handleUrl(String u) {
        if (u == null) return false;
        if (u.startsWith("http://") || u.startsWith("https://")) {
            Uri uri = Uri.parse(u);
            String host = uri.getHost() == null ? "" : uri.getHost();
            if (host.endsWith("tongji.edu.cn") || host.equals("localhost")) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
                /* 没有可用浏览器就留在当前页面 */
            }
            return true;
        }
        return false;
    }

    /** 会话过期落到 IAM 登录页时，用保险箱里的凭据自动登录 */
    private void tryAutoLogin(WebView view, String u) {
        if (u == null || !u.startsWith("https://iam.tongji.edu.cn/")) return;
        if (iamSubmitted) return;
        String[] cred = CredVault.load(this);
        if (cred == null) return;
        iamSubmitted = true;
        view.evaluateJavascript(CredVault.fillScript(cred[0], cred[1]), value -> {
            android.util.Log.i("TJCanvasWeb", "iam fill: " + value);
        });
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            CookieManager.getInstance().flush();
            try {
                web.stopLoading();
                web.destroy();
            } catch (Exception ignored) {
                /* 忽略 */
            }
            web = null;
        }
        super.onDestroy();
    }
}
