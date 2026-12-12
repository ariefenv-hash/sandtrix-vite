# mobile · 混合开发壳与 APK

把 Web 主产物（`dist/`）装进 Capacitor Android WebView，产出可安装 APK。

| 能力 | 位置 |
| --- | --- |
| 主题色插件（名下仓库已应用的那个） | `local_modules/capacitor-material-you/`（自 `frostwaste-md3e-aosp17` 按原码复制，11 文件零改动） |
| 返回键穿透插件 | `local_modules/capacitor-back-passthrough/` |
| 返回键穿透宿主 | `patches/MainActivity.java` → `window.__STX_BACK__()` |
| 简洁矢量图标 | `patches/res/`（adaptive-icon + 单色 vector + monochrome） |
| 装配脚本 | `scripts/setup-android.mjs` |
| APK 构建 | `.github/workflows/build-apk.yml` |

## 本地/CI 构建顺序

```bash
npm install && npm run build          # Web 主产物
npm install --prefix mobile
cd mobile && npx cap add android      # 生成标准 Capacitor Android 工程
cd ../.. && node mobile/scripts/setup-android.mjs
cd mobile/android && ./gradlew assembleDebug
```

`setup-android.mjs` 做 8 件确定性工作：复制两个插件 module、改 `settings.gradle` /
`app/build.gradle`、写 `capacitor.plugins.json` 反射注册表、同步 `dist` 到
`assets/public`、写 `MainActivity.java`、覆盖矢量图标、写 `app_name`，并产出
`android/build-info.json` 摘要。

Web 侧对应实现：`src/theme/materialYou.ts`（系统 Monet 桥）、
`src/theme/imagePalette.ts`（图片取色 + 色彩方案）、
`src/theme/backPassthrough.ts`（返回键穿透）。

## 返回键穿透

```
系统返回键 → MainActivity.onBackPressed / OnBackPressedDispatcher
  → evaluateJavascript("window.__STX_BACK__()")
      true  → Web 层消费（关设置底页/关于弹窗/history.back）
      false → WebView.goBack() → finish()
```

插件 `BackPassthrough` 另提供 `backPressed` 事件、`consumeBack()` 回报与
`isAvailable()`，供其它混合页面订阅；主路径不依赖异步 listener，避免竞态。

## 取色来源优先级

1. 用户上传图片识别的种子色（Web 侧，配置色彩方案变体）
2. Android 12+ 系统 Monet 完整 31 角色（插件，可开关）
3. Android 8.1–11 壁纸种子 → HCT 派生
4. 浏览器 / 无插件 → 内置种子

配色变体 `tonal_spot / vibrant / expressive / spritz` 复用 `drop-in/aosp/dynamicColor.ts`，
与线上站同一真源。
