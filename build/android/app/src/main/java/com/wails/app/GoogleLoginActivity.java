package com.wails.app;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Dedicated WebView for the optional Android Google/YouTube Music login.
 *
 * The session is read from CookieManager only after the flow lands on YouTube
 * Music, then stored through WailsBridge's EncryptedSharedPreferences. Cookies
 * never cross JavaScript, logs, SQLite or config files.
 */
public class GoogleLoginActivity extends Activity {
    private static final String TAG = "StefaniGoogleLogin";
    private static final String LOGIN_URL =
            "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F";

    private WebView webView;
    private boolean finished = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(11, 11, 14));
        setContentView(webView, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                inspectPage(url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                String issue = issueForNavigationError(request != null && request.isForMainFrame());
                if (!issue.isEmpty()) {
                    finishWithIssue(issue);
                }
            }
        });
        webView.loadUrl(LOGIN_URL);
    }

    private void inspectPage(String url) {
        if (finished || url == null) return;
        String host = Uri.parse(url).getHost();
        if (host == null) return;
        host = host.toLowerCase();
        if (host.endsWith("music.youtube.com") || host.equals("www.youtube.com") || host.equals("youtube.com")) {
            if (captureSession()) {
                finishWithIssue("");
            }
            return;
        }
        if (host.contains("accounts.google.com")) {
            webView.evaluateJavascript(
                    "(document.body && document.body.innerText) ? document.body.innerText : ''",
                    value -> {
                        String issue = issueForBlockedPage(value);
                        if (!issue.isEmpty()) {
                            finishWithIssue(issue);
                        }
                    });
        }
    }

    private boolean isBlockedPage(String raw) {
        return isBlockedPageText(raw);
    }

    static boolean isBlockedPageText(String raw) {
        if (raw == null) return false;
        String text = raw.toLowerCase();
        return text.contains("browser or app may not be secure")
                || text.contains("este navegador o aplicación no es seguro")
                || text.contains("disallowed_useragent")
                || text.contains("couldn't sign you in");
    }

    static String issueForBlockedPage(String raw) {
        return isBlockedPageText(raw) ? "blocked" : "";
    }

    static String issueForNavigationError(boolean mainFrame) {
        return mainFrame ? "network" : "";
    }

    static String issueForUserBack() {
        return "cancelled";
    }

    static void parseCookieHeader(String header, Map<String, String> values) {
        if (header == null || header.isEmpty()) return;
        for (String part : header.split(";")) {
            String item = part.trim();
            int eq = item.indexOf('=');
            if (eq <= 0) continue;
            String name = item.substring(0, eq).trim();
            String value = item.substring(eq + 1).trim();
            if (name.isEmpty() || value.isEmpty()) continue;
            values.putIfAbsent(name, value);
        }
    }

    private boolean captureSession() {
        CookieManager cookies = CookieManager.getInstance();
        String[] urls = {
                "https://music.youtube.com",
                "https://www.youtube.com"
        };
        Map<String, String> values = new LinkedHashMap<>();
        for (String url : urls) {
            parseCookieHeader(cookies.getCookie(url), values);
        }
        if (!values.containsKey("SAPISID") && !values.containsKey("__Secure-1PAPISID")) {
            return false;
        }
        try {
            JSONArray rows = new JSONArray();
            for (Map.Entry<String, String> entry : values.entrySet()) {
                JSONObject row = new JSONObject();
                row.put("name", entry.getKey());
                row.put("value", entry.getValue());
                row.put("domain", ".youtube.com");
                row.put("path", "/");
                row.put("secure", true);
                rows.put(row);
            }
            JSONObject document = new JSONObject();
            document.put("cookies", rows);
            WailsBridge.storeGoogleSession(document.toString());
            return true;
        } catch (Exception e) {
            Log.e(TAG, "session could not be serialized", e);
            return false;
        }
    }

    private void finishWithIssue(String issue) {
        if (finished) return;
        finished = true;
        WailsBridge.emitAccountClosed(issue);
        finish();
    }

    @Override
    public void onBackPressed() {
        finishWithIssue(issueForUserBack());
    }

    @Override
    protected void onDestroy() {
        if (!finished) {
            // The activity was destroyed without a result (for example the
            // system reclaimed it): report a cancelled attempt to unblock UI.
            finishWithIssue(issueForUserBack());
        }
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
