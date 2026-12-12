package com.ariefenv.sandtrix;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

/**
 * 混合开发「返回键穿透」宿主。
 *
 * 系统返回键先穿透到 Web 层：evaluateJavascript 调用 window.__STX_BACK__()，
 * 由 src/theme/backPassthrough.ts 安装的处理函数决定是否消费（关闭设置底页 /
 * 关于弹窗 / history.back）。未消费才回落 WebView.goBack()，最后才 finish()。
 * 这样混合页面与原生返回键是同一条栈，不会出现「按返回直接退出应用」。
 */
public class MainActivity extends BridgeActivity {

    private boolean backPending = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() { passthroughBack(); }
        });
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { passthroughBack(); }

    private void passthroughBack() {
        if (backPending) return;
        final Bridge b = getBridge();
        if (b == null || b.getWebView() == null) { finish(); return; }
        backPending = true;
        b.getWebView().evaluateJavascript(
            "(function(){try{return window.__STX_BACK__?String(!!window.__STX_BACK__()):'false'}catch(e){return 'false'}})()",
            value -> {
                backPending = false;
                boolean handled = value != null && value.contains("true");
                if (handled) return;                    // Web 层已消费：穿透完成
                if (b.getWebView().canGoBack()) b.getWebView().goBack();
                else finish();                          // 回落到原生
            });
    }
}
