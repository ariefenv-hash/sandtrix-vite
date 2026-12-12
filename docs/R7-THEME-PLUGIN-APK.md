# 第 7 轮 · 主题色插件与 APK、返回键穿透、矢量图标、线上图片取色

> 用户要求：配置主题色插件（名下仓库里有应用的）与 APK；给混合开发插件加返回键穿透；
> 图标配置采用简洁矢量；线上站内加入上传图片、识别分析主题色并配置色彩方案。

## 一、主题色插件：来自名下仓库里已经应用的那个

用户名下 `frostwaste-md3e-aosp17`（星墟·轨道航志 AOSP17 版）里已有
`local_modules/capacitor-material-you`，且该仓的 `capacitor.config.json` 已把它配置在应用里。
本轮**按原码复制这 11 个文件**到 `mobile/local_modules/capacitor-material-you/`，一字未改：

```
LICENSE · README.md · package.json · tsconfig.json
src/definitions.ts · src/index.ts · src/web.ts
android/build.gradle · android/proguard-rules.pro
android/src/main/AndroidManifest.xml
android/src/main/java/com/materialyou/capacitor/MaterialYouPlugin.java
```

插件能力（与名下仓库 README 一致）：Android 12+ 通过 `DynamicColors.wrapContextIfAvailable`
解析 31 个 MD3 角色、浅深两套一次返回；8.1–11 降级为 `WallpaperColors.primaryColor`
种子色；纯浏览器 `available: false` 安全降级；回前台重读以跟随壁纸变化。

Web 侧新建 `src/theme/materialYou.ts`，沿用名下仓库 `src/theme/monet-bridge.js` 的纪律：
不 import `@capacitor/core`，只取 `window.Capacitor.Plugins.MaterialYou`，
Proxy 只活在局部变量、对外只返回纯数据、带 2.5s 超时、永不 reject；
`rolesToCssVars()` 把 camelCase 的 31 角色映射到本仓 `--m3-*` kebab 变量。

## 二、配置到混合壳与 APK

`mobile/capacitor.config.json`：`appId=com.ariefenv.sandtrix`、`appName=流沙方块`、
`webDir=../dist`，关闭混合内容与 HTTP 插件。`mobile/package.json` 固定
Capacitor 8.6.2（与名下插件 devDep 同版本线）。

`mobile/scripts/setup-android.mjs` 在 `npx cap add android` 生成的标准工程上做 8 步确定性装配：

1. 复制两个本地插件 module 到 `mobile/android/<name>/`
2. `settings.gradle` 追加 `include` 与 `projectDir`
3. `app/build.gradle` 的 `dependencies` 追加 `implementation project(...)`
4. 写 `assets/capacitor.plugins.json` 反射注册表（含两个本地插件 classpath）
5. 把最新 `dist/` 同步到 `assets/public/`（APK 与线上站同源）
6. 写 `MainActivity.java`（自适应 Capacitor 的 `getBridge()` / `AppCompatActivity`）
7. 覆盖简洁矢量图标资源
8. 写 `strings.xml` 的 `app_name`，产出 `android/build-info.json` 摘要

APK 由 `.github/workflows/build-apk.yml` 在 GitHub Actions 上构建（本地沙盒无 Android SDK）：
runner 预装 Android SDK（platforms;android-36 / build-tools;36.0.0）、JDK 21、Node 22，
`npm install && npm run build` → `npm install --prefix mobile && npx cap add android`
→ 装配脚本 → `./gradlew assembleDebug`。

## 三、混合开发插件的「返回键穿透」

新增 `mobile/local_modules/capacitor-back-passthrough/`（Java + TS + Web 降级），
并给出宿主 `mobile/patches/MainActivity.java`：

```
系统返回键 → onBackPressed / OnBackPressedDispatcher
  → evaluateJavascript("window.__STX_BACK__()")
       true  → Web 层消费（关设置底页 / 关于弹窗 / history.back），原生不动
       false → WebView.canGoBack() ? goBack() : finish()
```

主路径直接问 Web 层，避免异步 listener 竞态；插件另提供 `backPressed` 事件广播、
`consumeBack()` 回报、`isAvailable()` 能力查询，供其它混合页面统一订阅。
Web 侧 `src/theme/backPassthrough.ts` 安装 `window.__STX_BACK__`，
浏览器中降级为 popstate 且**不再自激调用 history.back()**。

## 四、图标：简洁矢量

- Android：`adaptive-icon`（`mipmap-anydpi-v26`）+ 单色 `vector` 前景，
  路径只有「上下两条 + 两个三角」的沙漏几何，无渐变/无阴影，附 `monochrome`；
  背景色复用 Capacitor 模板的 `ic_launcher_background.xml`（改写色值而非重复定义）。
- 线上站：`public/icon.svg`（2 个 path 组）+ `public/manifest.webmanifest`，
  `index.html` 挂相对路径 favicon/manifest，与 vite `base: './'` 一致。

## 五、线上站：上传图片 → 识别主题色 → 配置色彩方案

设置底页新增第 4 个分组「取色」（`SHEET_TABS` 4 组），small top app bar 加
`打开取色` 直达入口；线上站与 APK 内嵌的是同一份 `dist`。

`src/theme/imagePalette.ts`：

1. `createImageBitmap` → canvas 降采样 72×72
2. 跳过透明/近黑/纯白，5 bit 感知量化直方图
3. 按「人口（平方根抑制大背景）× 彩度 × 中等明度偏好」打分，合并相近色，取 top 5 候选
4. `deriveScheme(seed, variant, dark)` 复用 `drop-in/aosp/dynamicColor.ts` 的 HCT 真源

「色彩方案」支持 4 个 HCT 变体：`tonal_spot 柔和` / `vibrant 鲜活` /
`expressive 表现` / `spritz 清冽`，切换后整套 tonal palette 实时重算并注入 `--m3-*`；
方案预览展示 9 个关键角色 hex。系统色路径（Monet 完整 31 角色）可用开关优先于
HCT 派生，浏览器下自动降级为内置种子。

## 六、逐轮边界

- `Grid.analyze()` 横贯判定、`game.js` / `grid.js` 引擎逻辑零改动
- `src/drop-in/` 44 文件零改动，`md3e-try` 仓零提交
- 名下仓库 `frostwaste-md3e-aosp17` 只读，插件 11 文件按原码复制
- 第 6 轮 small top app bar / 不采用图标大标签头 / 底页限高 / navbar 3 目的地全部保留
- 本轮只新增 `src/theme/*`、扩展 `App.tsx` JSX 与主题 state、`index.css` 样式，
  以及 `mobile/**`、workflow、验证口径

### APK 产物核验（R8 重建，CI 成功 run 48976663830）

```
流沙方块-SandTrix-debug.apk   8,561,503 B · sha256 3289a6a067e9de89…
zip 条目 908 · testzip=None · APK Sig Block 42（v2 签名，debug key）
classes3.dex  → BackPassthroughPlugin / com.getcapacitor.passthrough
classes4.dex  → MaterialYouPlugin / com.materialyou.capacitor
classes7.dex  → __STX_BACK__ / passthroughBack（MainActivity）
assets/capacitor.plugins.json → 两个插件 classpath 注册
assets/public/ → 8 项（index.html / css / js / icon.svg / manifest / 源码包 / cordova 桥）
  R8 后内嵌 index-CPP3FJzu.js / index-BGQ4CzXt.css（含物理质感动效层）
res/mipmap-anydpi-v26/ic_launcher.xml → adaptive-icon + monochrome（二进制 AXML）
AndroidManifest.xml（AXML UTF-16）→ com.ariefenv.sandtrix / MainActivity
```

线上下载：`https://ariefenv-hash.github.io/sandtrix-vite/downloads/sandtrix-debug.apk`
（站内「外观」分组页脚有 `Android APK` 链接；CI 发布到 gh-pages `downloads/`，
推送脚本会保留该目录）。

## 七、实测

`npm run verify` 静态闸门新增 R7 断言：插件文件与 Monet/壁纸降级路径、
返回键穿透宿主关键字、矢量图标 adaptive/monochrome、APK 构建链、装配脚本、
Web 三模块关键 API、线上图标清单、判定层不回潮。`tsc --noEmit` 与 `vite build` RC=0。

截图：`sandtrix-r7-color-lab.png`（上传图片 / 候选主题色 / 色彩方案预览）、
测试素材 `r7-palette-test.png`（240×240 橙色主色 + 青色三角）。

Chrome + Playwright **144 断言全绿**（前六轮 127 项全部保留，R6 分组断言
由 3 组/6 卡/10 开关更新为 4 组/9 卡/11 开关）。R7 关键数字：

```
上传图片识别        240×240 · 有效采样 5184 像素 · 候选 5 色
方案预览            9 角色，hex 全部 #RRGGBB
候选色切换          第 2 候选 rgb(42,167,160)（青）
应用方案            --m3-primary #F9BA72 → #81D5CE
切换方案变体        表现 → #FBBA66
系统色降级          浏览器 · 插件不可用 / 系统完整色板开关 false
返回键穿透          __STX_BACK__ 已安装；底页开启时返回 true 并收起
简洁矢量图标        ./icon.svg + manifest，2 组 path、无渐变
零外链/失败/JS 错误 ✅
```

## 八、如实留口

- **本地沙盒没有 Android SDK / Gradle / javac，APK 由 GitHub Actions 云端构建**；
  workflow 在 `main` 上提供 `workflow_dispatch` 与 `push` 触发，产物为 artifact
  与线上站下载目录；本地核验 APK 内容时通过 GitHub blob API 取回文件。
- **debug 签名**：`assembleDebug` 产出的是 Android 调试密钥签名的可安装 APK，
  未做 release 签名 / 混淆 / Play 上架；安装前需允许「未知来源」。
- **Monet 完整色板需要 Android 12+（API 31）真机**；8.1–11 走壁纸种子 +
  HCT 派生；本文的浏览器实证只能覆盖降级路径与 Web 侧逻辑，**未做真机取色实测**。
- **返回键穿透未做真机验证**：`__STX_BACK__` 路径在浏览器里用同一函数实证过
  （返回 true 且收起底页），原生 `evaluateJavascript` 回落链只经 CI 编译校验。
- **monochrome 图标需要 Android 13+（API 33）** 才会被系统主题图标采用；
  API 26–32 用同一 vector 前景，低版本仍回退 Capacitor 模板的 PNG。
- **图片不上传服务器**：只在本地 canvas 读一次，不留文件、不发请求；
  取色结果是候选种子 + HCT 派生，不是对图片内容的语义理解。
- **系统完整色板开关**只在 `source === 'monet'` 且有浅深两套角色时生效，
  浏览器/壁纸种子路径下保持关闭，避免拿不到角色时出现半套色板。
- 色彩方案变体复用 drop-in 的 4 种 HCT variant，未新增自创调色算法；
  `SCHEME_ROLES` 只展示 9 个关键角色，完整 31 角色仍在 `M3ThemeTokens` 里。
