# 第 1 轮 · SandTrix → Vite + M3 Expressive 迁移记录

## 输入

`/data/inputs/流沙方块-SandTrix.zip.txt` —— 实为 ZIP（文件头 `PK\x03\x04`，22,113 B），
仅扩展名多了 `.txt`。去掉后缀后 `testzip()` 通过，含 11 文件（8 JS + 1 CSS + 1 HTML + 1 README），
全部原封不动留档到 `legacy/sandtrix/`。

## 逐文件迁移

| 原文件 | 处置 | 变化 |
| --- | --- | --- |
| `js/config.js` | → `src/game/config.js` | 去 IIFE 外壳，`window.CFG` → `export const CFG`；**全部取值零改动** |
| `js/audio.js` | → `src/game/audio.js` | `window.AudioFX` → `export const AudioFX`；`window.localStorage` → `localStorage`；WebAudio 合成逻辑零改动 |
| `js/particles.js` | → `src/game/particles.js` | `window.FX` → `export const FX` |
| `js/grid.js` | → `src/game/grid.js` | `import { CFG }`；`window.CFG/Grid` → 局部；元胞自动机零改动 |
| `js/piece.js` | → `src/game/piece.js` | `import { CFG, Grid }`；旋转踢墙零改动 |
| `js/renderer.js` | → `src/game/renderer.js` | `import { CFG }`；离屏 ImageData 渲染零改动 |
| `js/game.js` | → `src/game/game.js` | `import { CFG, Grid, Piece, FX, AudioFX }`；状态机/计分/连锁零改动 |
| `js/main.js` | **重写为 `src/App.tsx`** | 输入/HUD/弹层/主循环 React 化；`updateNextPreview()` 与 `hudCache` 思路逐行保留 |
| `css/style.css` | **重写为 `src/index.css`** | 玻璃拟态/渐变 → M3 Expressive 动态取色大圆角，零 CSS 渐变 |
| `index.html` | → 新 `index.html` | Vite 入口；原版留档 `legacy/` |

转换由 `make_project.py` 脚本化执行（仅剥离 IIFE 外壳、替换 `window.` 前缀、补 import/export），
转换后逐文件核对：7 个 `export const` 全在、`window.*` 残留 0、相对 import 闭合。

## 组件迁移（未改动 md3e 仓）

整目录复制 `ariefenv-hash/md3e-try` 的 `drop-in/`（第 42 轮终态，**44 文件**）到 `src/drop-in/`。
包含该轮修好的宿主无关 `lib/publicPath.ts` 与随包零依赖自检 `verify.mjs`。
**md3e 仓本身零提交**——这正是「迁移到 Vite 后再用组件」的目的。

UI 实际消费：`buildM3Theme` / `hexToRgb01` / `AospRippleSurface` / `AospExpressiveSlider` /
`AospExpressiveSwitch` / `M3LoadingIndicator` / `icons`（Play、Pause、Volume2、Sliders、
Sun、Moon、Palette、RotateCcw、Keyboard、ChevronLeft/Right、Bolt、Star、X、Check、RefreshCw）。
涟漪引擎、实时弹簧、7 形 Morph、HCT 取色均为组件自带底座。

## 构建与验证

- `npm run verify`：`node src/drop-in/verify.mjs`（43 文件 / 149 import / 39 导出 / 0 悬空）
  + `node scripts/verify.mjs`（引擎闭合 / drop-in 44 / legacy 11 / 零模板残留）
- `npm run lint`：`tsc --noEmit`
- `npm run build`：`Vite` 产物 `dist/`（base `./`，子路径与本地静态服务均可直接打开）
- Chrome + Playwright 浏览器实证：见 `docs/verify-browser.json`
- `npm run archive`：`public/sandtrix-source.zip` 源码包，随 dist 一起部署

## 如实留口

- 游戏逻辑、形状库、配色、参数、音效、存档键全部原样；**本轮不是玩法增强轮**。
- Tailwind v4 是 md3e drop-in 的唯一宿主条件，本仓已满足；再搬迁时需同样提供。
- `legacy/` 保留原版 8 个经典脚本，供逐行对照「声明与实现一致」，不参与构建（tsconfig 已 exclude）。

---

# 第 2 轮 · 玩法修正（触底即消 → 同色横贯）

用户反馈「所有方块落到底部都会自动判定为消除」。根因：原版 `grid.js` 的
`findBottomClusters()` 从底行出发做同色四连通，**触底即整簇消除**；而流沙场里
每块落地后沙粒必然铺到底行并触底，等价于落地即消，玩法崩坏。

联网检索 Sandtrix / Setris / Sandtris 的正统规则后，改为：**同色沙粒形成一条
从左墙连到右墙的通路（可斜角相邻、可起伏）才整带消散**。详见 `docs/R2-FIX.md`。

本轮改动文件：`src/game/config.js`（6 项新参数）、`grid.js`（`analyze` 横贯分析 +
`relax` 返回移动颗粒数）、`game.js`（稳定帧判定 / 连消延长 / 统计）、
`renderer.js`（落点阴影 / 进度光带 / 左右墙标记）、`src/App.tsx`（HUD / 调参 /
规则文案 / 调试句柄）、`src/index.css`。`src/drop-in/` **仍零改动**。

---

# 第 3 轮 · 全面体验增强

用户指令「全面增强体验」。本轮**不触碰第 2 轮的横贯判定**（`src/game/grid.js` 零改动），
也不触碰 `src/drop-in/`（44 文件仍零改动），集中在输入、随机、节奏、反馈与数据层。

| 文件 | 改动 |
| --- | --- |
| `src/game/config.js` | 新增 `USE_7BAG` / `KEY_DAS_MS` / `KEY_ARR_MS` / `HOLD_ENABLED` / `NEAR_SPAN_COLS` / `MILESTONE_FIRST_SPAN` / `REDUCED_MOTION` |
| `src/game/game.js` | 7-bag `nextShapeFrom()`、`hold()` 暂存、里程碑 `unlock()`、生涯统计 `loadLifetime/saveLifetime()`、临界 `onNearSpan` hook；`gameOver()` 累加生涯 |
| `src/game/audio.js` | 追加 `start` / `hold` / `swipe` / `nearSpan` / `milestone` / `danger` 六个合成音，原有 7 个方法签名与音色零改动 |
| `src/game/renderer.js` | 进度光带临界脉冲、左右墙闪烁、沙堆警戒晕影 |
| `src/App.tsx` | 偏好持久化、三档难度、暂存槽、DAS/ARR、滑动手势、可见性暂停、引导提示、里程碑 toast、临界浮条、生涯结算、aria-live、减弱动效 |
| `src/index.css` | 上述 UI 的样式与动效降级规则 |

**过程中修掉一个真 bug**：手势初版只要鼠标悬停经过棋盘就会把沙块推走（未按下也响应
`pointermove`）。加 `active` 门控后修复，并在浏览器实证里加「悬停不误移动方块」回归断言。

验证从 39 断言扩到 **56 断言全绿**；静态闸门新增 R3 文件级断言。详见
`docs/R3-EXPERIENCE.md` 与 `docs/VERIFY.md`。

---

# 第 4 轮 · 流沙物理（45° 平滑斜堆）

用户反馈「落到底部应该成平滑斜状沙堆，逻辑可能需搜索，没有现成源码」。
联网只检索到规则描述、无源码，据此重写 `grid.js` 的松弛物理。

**关键如实结论**：旧 `classic` 物理最终**也能**形成 45° 平滑斜堆（沙堆模型阿贝尔性质，
最终稳态与加沙顺序无关），问题是过程——随机抖动、收敛慢（24 粒柱 21 帧 / 6 块 47 帧）、
没有低谷概念、没有峭差回填、没有显式休止角。本轮把「摊平」变成确定性、多子步、
带显式约束的过程：稳态一致，时间压到约 1/3。

| 文件 | 改动 |
| --- | --- |
| `src/game/config.js` | 新增 7 项 `SAND_*` 参数（`MODE` / `REPOSE` / `SUBSTEPS` / `SLIDE_MAX` / `DEPTH_MAX` / `BACKFILL` / `SHOW_PROFILE`） |
| `src/game/grid.js` | 重写 `tryGrain` + `relax`；新增 `fallDepth` / `sideDepth` / `columnTop` / `recomputeColumn` / `reposePass` / `profile`；**`analyze` 等判定函数零改动** |
| `src/App.tsx` | 剖面 canvas、沙堆 HUD、诊断行、休止角 / 子步滑块、经典随机沙开关、规则与关于文案 |
| `src/index.css` | 物理卡片样式 |

验证从 56 断言扩到 **75 断言全绿**；规则来源、A/B 数据与留口见 `docs/R4-SAND-PHYSICS.md`。

---

# 第 5 轮 · GitHub 同主题创新点移植

用户问「GitHub 上有同主题项目吗，有的话看一下其他创新点并摘过来」。
本轮直接调 GitHub API 检索 11 组关键词（去重 95 仓库）、读 README 与源码文件，
纠正了上一轮委托调研因读不到 GitHub 页面而误判「几乎没有开源仓库」的结论。

| 文件 | 改动 |
| --- | --- |
| `src/game/config.js` | 13 项 R5 参数 + `PALETTES` 三档调色板 |
| `src/game/game.js` | 模式计时与终止条件、预览队列（`nextQueue`/`consumeNext`/`fillQueue`）、`dupChance`、`botStep`/`evalPlacement`、`zenRelief`、旋转冷却、`onModeDone`/`onZenRelief` hooks |
| `src/game/grid.js` | `sideFree` 防穿墙、`makeOrders` 随机行序、`clearTimers.total` 两阶段动画计时 |
| `src/game/renderer.js` | 白闪→淡出两阶段消除渲染 |
| `src/game/audio.js` | `clear(combo)` 四档分级连消音 |
| `src/App.tsx` / `src/index.css` | 航志模式卡、三槽预览、自动化与实验卡、调色板、结算 Top5 榜与分享码、HUD 航志 chip |

9 项移植及逐条来源、未摘清单与理由、105 断言实测见 `docs/R5-GITHUB-INNOVATIONS.md`。
**只借鉴机制，不复制代码或素材**；`Grid.analyze()` 与 `src/drop-in/` 仍零改动。

---

# 第 6 轮 · 安卓式布局重排

用户要求按普通安卓/谷歌类应用重排 UI，指出右侧管理块太多太长，
并明确「应用图标 + 大标签名」开场头可以选择不采用（启动后应直接呈现内容）。

| 文件 | 改动 |
| --- | --- |
| `src/App.tsx` | 删除 brand-mark / 大标题 / 副标题 / `<h1>` / `M3LoadingIndicator`；新增 small app bar、常驻 `.stx-support`、M3 navigation bar、常驻 DOM 的 modal bottom sheet 与 3 个 primary tab 分组；Escape 一并收起底页 |
| `src/index.css` | appbar / 紧凑 HUD / 短支持面板 / navbar / bottom sheet / tabs / 窄屏 3 列层级，`max-height: min(78vh, 720px)` |
| `scripts/verify.mjs` | 新增 R6 静态闸门（不得回潮品牌头、必须具备新布局能力与限高规则） |
| `verify_browser.cjs` | 新增 R6 实证页；前五轮断言改用分组内 `aria-label` 精确定位 |

9 张卡 / 660px → 3 张常驻卡 / 444px + 6 张管理卡收进底页；
棋盘上沿 y=167；滑块 9 / 开关 10 计数不回潮。
详细取舍、实测与留口见 `docs/R6-ANDROID-LAYOUT.md`。

---

# 第 7 轮 · 主题色插件与 APK

| 文件 | 改动 |
| --- | --- |
| `mobile/local_modules/capacitor-material-you/**` | 名下仓库 `frostwaste-md3e-aosp17` 已应用的插件，11 文件按原码复制 |
| `mobile/local_modules/capacitor-back-passthrough/**` | 新插件：`backPressed` 事件 / `consumeBack` / `isAvailable` |
| `mobile/patches/**` | 返回键穿透宿主 `MainActivity.java` + 简洁矢量 adaptive-icon |
| `mobile/scripts/setup-android.mjs` | 8 步装配（module / gradle / 插件注册表 / assets / 宿主 / 图标 / 应用名） |
| `mobile/capacitor.config.json`、`mobile/package.json` | `com.ariefenv.sandtrix` / Capacitor 8.6.2 |
| `.github/workflows/build-apk.yml` | CI 构建 debug APK + 发布到线上站下载目录 |
| `src/theme/materialYou.ts` | 系统 Monet 桥（Proxy 不外泄、永不 reject、回前台刷新） |
| `src/theme/imagePalette.ts` | 图片上传 → 感知量化 → 候选种子 → HCT 方案派生 |
| `src/theme/backPassthrough.ts` | `window.__STX_BACK__` 与 popstate 降级 |
| `src/App.tsx`、`src/index.css` | 第 4 分组「取色」、变体配置、系统色开关、顶栏入口、样式 |
| `public/icon.svg`、`public/manifest.webmanifest` | 简洁矢量图标与线上清单 |

4 组 / 9 卡 / 11 开关；144 断言全绿；APK 由 CI 产出（本地沙盒无 Android SDK）。
完整取舍与留口见 `docs/R7-THEME-PLUGIN-APK.md`。

---

# 第 8 轮 · 增强物理质感的交互动画

| 文件 | 改动 |
| --- | --- |
| `src/fx/physicsMotion.ts` | 新增纯附加动效层：事件差分 + 冲击波 / 惯性细沙 / 滑塌拖尾 / squash & stretch |
| `src/App.tsx` | 挂载动效层、frame 差分与叠加绘制、12 处 `nudge` 注入、HUD WAAPI 弹跳、减弱动效同步 |
| `src/index.css` | 按压缩放弹簧回弹、底页惯性入场、减弱动效守卫 |

判定层 / `renderer.js` / `particles.js` / `drop-in` 44 文件零改动；弹簧复用 drop-in `stepSpring`。
160 断言全绿，证据见 `docs/R8-PHYSICS-MOTION.md`。

---

# 第 9 轮 · 无缝循环 BGM

| 文件 | 改动 |
| --- | --- |
| `public/audio/sandtrix-bgm.ogg` / `.mp3` | 36.57s 开源采样渲染 BGM，ogg 主用 / mp3 回退 |
| `src/App.tsx` | `Prefs.bgm`、`<audio loop>` 双 source、`syncBgm()` 状态联动、设置「背景音乐」开关 |
| `scripts/verify.mjs` | R9 静态断言（音频体积、接入点、零外链、判定层不回潮） |

判定层 / `renderer.js` / `particles.js` / `drop-in` 44 文件零改动。
169 断言全绿，证据见 `docs/R9-BGM.md`；音乐制作脚本见交付的 `render_bgm.py`。
