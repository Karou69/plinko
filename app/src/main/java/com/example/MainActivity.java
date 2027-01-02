package com.example;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;

/**
 * Cienki shell WebView dla gry Plinko Imperium: Reaktor.
 * Cała gra (UI, ekonomia, kontrakty) jest w assets/index.html budowanym z src/,
 * a gorąca ścieżka fizyki działa w natywnym rdzeniu C++20 skompilowanym do WASM.
 */
public class MainActivity extends Activity {
  private WebView webView;

  @SuppressLint("SetJavaScriptEnabled")
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    try {
      webView = new WebView(this);
    } catch (Throwable t) {
      TextView tv = new TextView(this);
      tv.setText("Plinko Imperium: WebView niedostępne na tym urządzeniu.\n" + t);
      tv.setTextColor(Color.WHITE);
      tv.setBackgroundColor(Color.BLACK);
      tv.setPadding(48, 48, 48, 48);
      setContentView(tv);
      return;
    }
    webView.setLayoutParams(new ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    webView.setBackgroundColor(Color.BLACK);
    webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
    webView.setVerticalScrollBarEnabled(false);
    webView.setHorizontalScrollBarEnabled(false);
    WebSettings settings = webView.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(true);
    settings.setAllowFileAccessFromFileURLs(false);
    settings.setAllowUniversalAccessFromFileURLs(false);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setCacheMode(WebSettings.LOAD_DEFAULT);
    settings.setUseWideViewPort(true);
    settings.setLoadWithOverviewMode(true);
    webView.setWebChromeClient(new WebChromeClient());
    webView.setWebViewClient(new WebViewClient() {
      @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
        if (req.isForMainFrame()) showError(v, String.valueOf(err.getDescription()));
      }
      @SuppressWarnings("deprecation")
      @Override public void onReceivedError(WebView v, int code, String desc, String url) {
        showError(v, desc);
      }
      private void showError(WebView v, String desc) {
        v.loadDataWithBaseURL(null,
          "<html><body style='background:#070b14;color:#fff;font-family:sans-serif;padding:24px'>"
          + "<h2>Plinko Imperium</h2><p>Nie udało się wczytać gry.</p><p>" + desc + "</p></body></html>",
          "text/html", "utf-8", null);
      }
    });
    // Android 15+/targetSdk 36 wymusza edge-to-edge: bez insets tytuł gry
    // wchodził pod pasek statusu. Padding WebView = safe-area systemu.
    webView.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
      @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
      int left, top, right, bottom;
      if (android.os.Build.VERSION.SDK_INT >= 30) {
        android.graphics.Insets bars = insets.getInsets(
            WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        left = bars.left; top = bars.top; right = bars.right; bottom = bars.bottom;
      } else {
        left = insets.getSystemWindowInsetLeft();
        top = insets.getSystemWindowInsetTop();
        right = insets.getSystemWindowInsetRight();
        bottom = insets.getSystemWindowInsetBottom();
      }
        v.setPadding(left, top, right, bottom);
        return insets;
      }
    });
    webView.addJavascriptInterface(new Object() {
      @JavascriptInterface public String getBattery() {
        Intent i = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int level = i != null ? i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) : -1;
        int scale = i != null ? i.getIntExtra(BatteryManager.EXTRA_SCALE, -1) : -1;
        int status = i != null ? i.getIntExtra(BatteryManager.EXTRA_STATUS, -1) : -1;
        double frac = (level >= 0 && scale > 0) ? (double) level / scale : 0;
        boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
        return "{\"level\":" + frac + ",\"charging\":" + charging + "}";
      }
    }, "PlinkoNative");
    setContentView(webView);
    hideSystemBars();
    webView.requestApplyInsets();
    webView.loadUrl("file:///android_asset/index.html");
  }

  private void hideSystemBars() {
    try {
      if (android.os.Build.VERSION.SDK_INT >= 30) {
        WindowInsetsController c = getWindow().getInsetsController();
        if (c != null) {
          c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
          c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
      } else {
        getWindow().getDecorView().setSystemUiVisibility(
          View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
      }
    } catch (Throwable ignored) {}
  }
  @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) hideSystemBars(); }

  @Override
  public void onBackPressed() {
    // Panel gry robi pushState: back najpierw zamyka panel przez popstate,
    // dopiero bez historii wychodzi z gry.
    if (webView != null && webView.canGoBack()) { webView.goBack(); return; }
    super.onBackPressed();
  }

  @Override
  protected void onPause() {
    if (webView != null) webView.onPause();
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (webView != null) webView.onResume();
  }

  @Override
  protected void onDestroy() {
    if (webView != null) {
      webView.destroy();
      webView = null;
    }
    super.onDestroy();
  }
}
