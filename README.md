# 流沙方块 · SandTrix（Vite 重制版）

俄罗斯方块 × 会流动坍塌的沙。**纯前端、零后端、仅作娱乐**。

本仓是原版 `流沙方块-SandTrix.zip`（多了一个 `.txt` 后缀）解压后的 **Vite + React + M3 Expressive 重制版**：
第 1 轮把经典脚本引擎转为 ESM、UI 用 `md3e-try/drop-in` 组件重新搭了一遍；
**第 2 轮修正了原版「触底即消」的玩法错误**，改为 Sandtrix / Setris 正统的「同色横贯左右墙」规则；
**第 3 轮做了全面体验增强**（7-bag、暂存、键盘连发、手势、难度预设、引导、里程碑、生涯统计、偏好记忆等）；
**第 4 轮按 Sandtrix 维基规则重写流沙物理**，落地迅速摊成 45° 平滑斜状沙堆，并附剖面诊断与经典物理 A/B 对照；
**第 5 轮实查 GitHub 同主题仓库**，把模式系统 / 自动演示 Bot / 三块预览 / 色盲调色板 / 本地榜与分享码等 9 项创新移植过来；
**第 6 轮按 Android / Google 应用习惯重排 UI**，右侧管理长列收进分组设置底页，且刻意不采用「应用图标 + 大标签名」开场头；
**第 7 轮配置名下仓库已应用的主题色插件与 APK**，加混合开发返回键穿透、简洁矢量图标，线上站支持上传图片识别主题色并配置色彩方案；
**第 8 轮增加物理质感交互动画**（落地冲击波、惯性细沙、滑塌拖尾、板面挤压回弹、按压缩放弹簧）；
**第 9 轮配了 36.57s 无缝循环 BGM**（9 类开源乐器混搭、-20.6 LUFS、独立开关、随局暂停）。
原版 11 文件原封不动留在 `legacy/sandtrix/`，随时可对照。

## 一键运行

```bash
npm install --legacy-peer-deps
npm run dev          # http://localhost:3000
npm run build        # 产物 dist/，可直接丢到任意静态托管（base: './'）
```

`npm run build` 的 `prebuild` 会先跑 `npm run verify`（引擎闭合 + drop-in 44 文件 + legacy 留档 + 零模板残留）
再生成页脚可下载的 `public/sandtrix-source.zip`，闸门失败即阻断构建。

## 这次迁移做了什么

| 项 | 原版 | 本仓 |
| --- | --- | --- |
| 构建 | 无，`file://` 双击打开，8 个经典 `<script>` 顺序加载 | Vite 8 + React 19 + TS，`npm run build` 出静态站 |
| 引擎 | `window.CFG` / `window.Game` 等全局挂载 | 7 个文件转 ESM `export const`，内部 `window.*` 全清，逻辑零改动 |
| UI | 原生 DOM + `style.css` 玻璃拟态 | React 组件 + M3 Expressive 动态取色，零 CSS 渐变 |
| 组件 | 无 | 整目录复制 `ariefenv-hash/md3e-try` 的 `drop-in/`（第 42 轮终态 **44 文件**） |
| 依赖 | 零 | `react` / `react-dom` + 构建期 Vite/Tailwind；**未改动 md3e 仓** |

### 组件迁移清单（来自 md3e drop-in，零改动）

- `aosp/dynamicColor.ts` — `buildM3Theme()`：HCT / TonalPalette 以 `tonal_spot` 忠实种子色派生整套明暗主题（四色种子可切换）
- `components/AospRippleSurface.tsx` — WebGL2 涟漪表面，包住所有按钮、色卡、图标钮
- `components/AospExpressiveSlider.tsx` — 三条「航律调参」滑块（起始节奏 / 连锁窗口 / 每级提速）
- `components/AospExpressiveSwitch.tsx` — 音效开关、触屏按钮开关（AOSP17 实时弹簧）
- `components/M3LoadingIndicator.tsx` — 标题徽标与弹层装饰（7 形 Morph）
- `icons/` — 官方 Material Symbols 内联 pathData，零 npm 图标包
- `aosp/RippleEngine.ts` / `spring.ts` / `materialShapes.ts` / `interpolators.ts` — 上述组件的引擎底座

`src/drop-in/verify.mjs` 是随包携带的零依赖自检，`npm run verify` 会连同项目自检一起跑。
Tailwind（v4）由宿主提供，满足 md3e drop-in README 里唯一保留的宿主条件；组件自身不依赖任何站点装配层。

### UI 重制要点

- 计分 HUD 改为 5 张 M3 卡片，数值**直接写 DOM**（沿用原版 `hudCache` 思路），不触发 60fps React 重渲染
- 开始 / 暂停 / 结算三层弹层改为 React 条件渲染，主按钮全部走涟漪表面
- 右侧新增「航律调参」：滑块写入 `CFG` 单一真源，当前局即时生效（原版调参入口的代码化）
- 新增动态取色四色种子 + 明暗切换；所有 `--m3-*` 变量由 `buildM3Theme()` 注入
- 触屏按钮行保留（粗指针自动显示，也可开关强制显示），按住重复逻辑与原版一致

## 操作

| 按键 | 功能 |
| --- | --- |
| ← / → | 左右移动 |
| ↑ | 旋转（自带踢墙） |
| ↓（按住） | 加速下坠（每行 +1 分） |
| 空格 | 直落到底 |
| P | 暂停 / 继续 |
| M | 静音切换 |
| R | 重新开始 |
| C / Shift | 暂存 / 交换当前方块（每块限一次） |
| 回车 | 开始 / 结算后重开 |

侧栏可选**对局模式**（无尽 / 限时 180s / 40 横贯 / 禅）与**自动演示 Bot**、自动重开；
模式与三档难度是正交的两个轴，切换后下一局生效。

按住 ← / → 会先等 150ms 再以 45ms 间隔连发（DAS/ARR，可在「按键连发间隔」里调）。
手机浏览器（或打开「触屏按钮」开关）会出现移动 / 旋转 / 加速 / 直落按钮行；
也可直接在棋盘上**左右滑移动、上滑旋转、下滑直落**。切到后台会自动暂停。

## 玩法规则（第 2 轮修正）

1. 沙块下落途中保持刚体形状；落地后化为沙粒，由元胞自动机接管——**悬空部分垂直落下，着地部分朝更低的谷确定性下散，沿 45° 斜面连续滚落，峭差自动回填**；每帧多子步松弛，停稳后相邻列高差 ≤ 1，形成平滑斜状沙堆。
2. **只有同色沙粒连成一条从左墙到右墙的通路才消除**：可斜角相邻、可起伏，不必平直；整带闪光 340ms 后消散，上方沙粒随之倾泻。
   **只碰到底部不算**——这正是原版「落地即消」的病根。
3. 判定在沙堆连续静止 3 帧后才做（节流 120ms），并带最小沙粒门槛（默认 8 粒，可调 6~40），避免流动中擦边误判。
4. 计分：`横贯带颗粒数 × 12 × 连锁倍率`；6 秒内连续横贯倍率递增（x1 → x1.5 → x2 …），**每次连消额外延长 0.9 秒窗口**。
5. 每 4 次消除提速一级，下落节奏加快 10ms，下限 48ms。
6. 沙粒融入顶部红色警戒线，或沙块出生点被持续堵住，游戏结束。

## 第 9 轮 · 轻松向无缝循环 BGM

- **音乐**：105 BPM · C 大调五声 · 16 小节 36.57s，`|C|Am|F|G|` 四轮，配器逐轮加料再收束。
- **9 类乐器**：Galaxy 电钢 / 马林巴 / 原声贝斯 / 拨弦 / 竖笛 / 柔和弦乐 / 大钢琴 / 音乐盒 / CR-78 轻打击，逐层单独渲染。
- **不闹心**：动态分段比 1.29、`-20.6 LUFS`、峰值 -6dBFS、亮音色低通、无重 snare / 无 16 分 hihat；循环点 `|last-first|=0`，接缝无 click。
- **集成**：`public/audio/` 的 ogg（主）+ mp3（回退），`preload=none`、点开始才播、音量 0.36，设置里有独立「背景音乐」开关，暂停/切后台自动停。
- 前八轮 160 断言无回潮，新增 9 项 R9 实证，共 **169 断言全绿**；详见 `docs/R9-BGM.md`。

## 第 8 轮 · 增强物理质感的交互动画

- **纯附加层** `src/fx/physicsMotion.ts`：只读引擎状态做差分，不改判定层 / 渲染器 / 粒子系统 / drop-in。
- **五类画面动画**：落地与消除的横向冲击波椭圆环、带重力与阻尼的惯性细沙、
  `grid.color` 差分的滑塌拖尾、板面 squash & stretch（弹簧复用 drop-in `stepSpring`）、惯性视差。
- **交互反馈**：按钮 `:active` 压入 + 弹簧回弹、底页惯性入场、HUD 数值弹跳；
  键盘 / 触屏 / 手势共 12 处注入 `nudge`。
- **减弱动效**：`setReduced()` 清空动画层，CSS 由 `data-reduced` 与
  `prefers-reduced-motion` 双重守卫。
- 前七轮 144 断言无回潮，新增 16 项 R8 实证，共 **160 断言全绿**；详见 `docs/R8-PHYSICS-MOTION.md`。

## 第 7 轮 · 主题色插件与 APK / 返回键穿透 / 图片取色

- **主题色插件**：从名下仓库 `frostwaste-md3e-aosp17/local_modules/capacitor-material-you` 按原码复制 11 文件，
  配置到 Capacitor 8 混合壳（`com.ariefenv.sandtrix`）；Web 侧 `src/theme/materialYou.ts` 读取系统 Monet 31 角色，
  浏览器安全降级、回前台刷新。
- **APK**：`.github/workflows/build-apk.yml` 在 CI 上 `npx cap add android` → 装配脚本 → `assembleDebug`；
  产物同时作为 artifact 与线上站 `downloads/sandtrix-debug.apk` 提供（debug 签名）。
- **返回键穿透**：新增 `capacitor-back-passthrough` 插件 + `MainActivity` 覆写返回键，
  先 `evaluateJavascript("window.__STX_BACK__()")` 问 Web 层，未消费才 `goBack() / finish()`。
- **简洁矢量图标**：adaptive-icon + 单色 vector 沙漏 + monochrome；线上站 `icon.svg` / `manifest.webmanifest`。
- **线上图片取色**：设置底页第 4 分组「取色」与顶栏直达入口；上传图片 → canvas 感知量化 → 5 个候选种子 →
  HCT 派生 31 角色 → 4 种方案变体（柔和/鲜活/表现/清冽）实时重算 `--m3-*`。
- 判定层、`src/drop-in/` 44 文件、名下仓库与 `md3e-try` 仓零改动；详见 `docs/R7-THEME-PLUGIN-APK.md`。
- **APK 下载**：`https://ariefenv-hash.github.io/sandtrix-vite/downloads/sandtrix-debug.apk`（debug 签名，约 8.5 MB）。

## 第 6 轮 · 安卓式布局重排

按普通安卓 / Google 应用的排版习惯重排；**明确不采用**部分构建规范要求的
「应用图标 + 大标签名称」开场头——由图标启动后应直接呈现内容。

- **M3 small top app bar**：56px 一行、16px 小标题 + 操作图标；删除 54px 品牌图标、30px 大标题与副标题，全页无 `<h1>`。棋盘上沿 y=167，首屏直达内容。
- **右侧管理块收敛**：9 张卡 / 660px 的长列 → 常驻支持面板 3 张局内卡（下 N 块 / 暂存 / 沙堆剖面，444px）+ **modal bottom sheet** 里的 6 张管理卡。
- **设置底页分组**：玩法 / 物理 / 外观 三个 primary tab；`max-height: 78vh` 内滚，drag handle + scrim，Escape / 关闭按钮 / 点击遮罩均可收起。
- **M3 navigation bar**：对局 / 设置 / 关于，固定底部带 active indicator。
- **HUD 收紧**：9 个 chip 单行横向滚动，主指标大字、次指标小字。
- **窄屏**：预览/暂存/剖面收成 3 列条置于棋盘上方，底栏贴底。

底页常驻 DOM 按需显隐，9 滑块 / 10 开关的计数与能力不回潮；横贯判定、物理引擎、
`src/drop-in/` 44 文件零改动。完整取舍与实测见 `docs/R6-ANDROID-LAYOUT.md`。

## 第 5 轮 · GitHub 同主题创新点移植

实查 `api.github.com`，11 组关键词去重 **95 个仓库**，确认同题材开源生态存在且活跃：
`Mjoyufull/Setrixtui`（★155，Rust/Ratatui）、`PascalCorpsman/sandtris`（★17）、
`ask-tao/sand-tetris-h5`（★9，1:1 复刻 Sand Blast）、`lishuceo/sand-tetris`（★3，Phaser 双层网格）、
`mxple/Sandtris-GBA`（★5）、`kkjusdoit/SandBlastCopy2026`（★6）、
`sandtris/sandtris.github.io`（sandtris.com 的公开 p5.js 源码）等。完整清单、逐文件出处与
「未摘清单」见 `docs/R5-GITHUB-INNOVATIONS.md`。

**摘过来的 9 项**（只取机制设计，不复制代码/素材）：

1. **模式 = 终止条件**：无尽 / 限时 180s / 40 横贯 / 禅（Setrixtui `-m` + 方块流沙禅模式）
2. **Autoplay Bot + 自动重开**：枚举 4 旋转 × 全列落点，按同色邻接/靠墙/落点高度评分（Setrixtui `src/autoplay.rs`）
3. **下 1~3 块预览队列**（Setrixtui 难度 1~3 块 / lishuceo 3 槽位）
4. **颜色重复偏置 `dupChance`**（sandtris.com `sketch.js` / Setrixtui 40·20·8%）
5. **色盲 / 高对比沙色调色板**（Setrixtui `--palette`，采用 Okabe-Ito 色板）
6. **按模式分开的本地 Top5 榜 + 成绩分享码**（Setrixtui `highscores.rs` / PascalCorpsman / sandtris.com）
7. **物理防穿墙 + 每行随机列序**（ask-tao `Board.ts` / kkjusdoit / sandtris.org）
8. **消除两阶段动画 + 旋转冷却**（ask-tao `Config.ts`）
9. **分级连消音效**（mxple/Sandtris-GBA 的 `combo1~4.raw`）

没摘的（自由拖放、双层网格、每日挑战、静态砖与道具、行饱和度消行、自定义场地/外部主题文件、
远端排行榜）都在报告里给了理由。横贯判定与 `src/drop-in/` 44 文件继续零改动。

## 第 4 轮 · 流沙物理（45° 平滑斜堆）

联网检索到的规则只有描述、**没有可移植源码**：Sandtrix 中文维基写「流沙稳定时的最大坡度为 45°」，
灰机维基写「悬空部分垂直落下，着地部分流沙下散；下散部分存在峭差时，沙粒会从理论最低点向上逆流」；
再叠加休止角（干沙 30~35°，网格里 45° = 相邻列高差 ≤ 1）与 BTW 沙堆模型的局部高差崩塌规则。
算法全部本仓自写，详见 `docs/R4-SAND-PHYSICS.md`。

- **确定性下散**：比较左右斜下可落深度，朝更低的谷滑；等深时逐子步交替，不再每粒 `Math.random()`。
- **连续滚落 + 多子步**：单子步沿斜面最多滑 4 格、每帧 2 个子步，摊平时间从 21 帧压到 **6 帧**。
- **峭差回填**：相邻列高差超过休止角时，把高列顶粒削向低列谷；夹谷、贴墙场景无洞、无悬空、不越界。
- **剖面诊断**：`Grid.profile()` 给出列高、最大高差、孔洞、悬空、稳定态；HUD 显示「坡度 N · 稳定」，侧栏画剖面折线。
- **可调 / 可对照**：休止角档位（1~3 格）、松弛子步（1~4）、「经典随机沙」开关一键切回旧物理做 A/B。
- **判定层零改动**：`analyze()` 横贯判定一字未动，R2 玩法回归仍全绿。

实测（75 断言）：24 粒高柱 → `maxStep=1 / holes=0 / floating=0`；
120 粒大沙丘 → 覆盖 22/52 列、Δ1/1；
旧物理最终堆形也平滑（沙堆模型的阿贝尔性质），但**要 21 帧才停、过程随机**，新物理 6 帧且完全可复现。

## 第 3 轮 · 全面体验增强

**输入手感**
- 键盘 DAS/ARR：按住左右键 150ms 后以 45ms 连发；间隔可调 20~120ms
- **暂存槽**（C / Shift）：存一块、随时换回，每块落地前限一次；侧栏有形状预览
- **滑动手势**：棋盘上左右滑移动、上滑旋转、下滑直落；悬停经过不会误推方块
- 切到后台（`visibilitychange`）自动暂停，回来不会发现沙堆已经堆满

**节奏与随机**
- **7-bag 形状袋**：9 种形状洗牌发牌，避免长时间不出某形状；可切回纯随机
- **三档难度预设**：休闲 / 标准 / 极速，一键改起始节奏、提速步长、连锁窗口
- 偏好（明暗、种子色、难度、形状袋、动效、触屏按钮）写入 `localStorage` 记忆；
  判定类参数仍每局从默认开始，保证公平与可复现

**反馈与引导**
- 首次游玩的**轮播提示条**（4 条操作/规则提示）
- **里程碑 toast**：第一道横贯、连锁 x3、百粒长带、十度横贯、五千分、Lv.5 等
- **横贯临界提示**：还差 6 列以内时顶部浮条 + 光带脉冲 + 左右墙闪烁 + 提示音
- **警戒晕影**：沙堆逼近顶部时红色渐变呼吸（减弱动效下退化为静态淡光）
- 6 种新增 WebAudio 反馈音（开始 / 暂存 / 滑动 / 临界 / 里程碑 / 警戒），仍零音频文件

**数据与可访问性**
- **生涯统计**：累计局数、横贯次数、沙粒数、历史最大带 / 最高连锁 / 最高分，结算页展示
- `aria-live` 播报消除 / 里程碑 / 暂停；全控件 `focus-visible` 焦点环
- **减弱动效**开关 + 跟随系统 `prefers-reduced-motion`

详细设计见 `docs/R3-EXPERIENCE.md`。

## 第 2 轮增强

- **横贯进度光带**：底部暗槽按「最宽同色左墙簇」跨度填充，左右墙发光标记标出必须接通的两端；HUD 实时显示 `n/52 列`。
- **落点阴影**：当前沙块的最终落点以半透明同色投在场上，方便把同色沙带对齐到墙。
- **稳定帧判定**：`Grid.relax()` 返回本帧移动颗粒数，沙静止后才判定，杜绝流动中的误消。
- **可调规则**：新增「横贯最小沙粒」滑块与「斜角连通」开关（八连通 ↔ 四连通严格模式），写入 `CFG` 即时生效。
- **结算统计**：横贯次数 / 最大带颗粒数 / 最高连锁；HUD 新增「消除」计数。

## 文件结构

```
├── index.html / vite.config.ts / tsconfig.json / package.json
├── src/
│   ├── main.tsx / App.tsx / index.css     ← React UI 外壳
│   ├── game/                              ← 7 个 ESM 引擎（逻辑零改动）
│   └── drop-in/                           ← md3e-try 第 42 轮终态 44 文件（零改动）
├── legacy/sandtrix/                       ← 原版 11 文件（含 README / css / 8 个 js）
├── public/sandtrix-source.zip             ← 构建期生成的源码包
├── scripts/verify.mjs / build-archive.mjs
└── docs/MIGRATION.md                      ← 逐文件迁移与验证记录
```

## 边界（如实说明）

- **逐轮边界**：第 1 轮只改模块形态与 UI；第 2 轮改消除判定与辅助层；第 3 轮改输入、
  随机、节奏与反馈层；**第 4 轮按规则重写沙粒物理**；**第 5 轮移植 GitHub 同主题创新点**；
  **第 6 轮按安卓习惯重排 UI**（只动 `App.tsx` JSX 与布局 CSS）；**第 7 轮加主题色插件/APK/返回键穿透/图片取色**
  （新增 `src/theme/*` 与 `mobile/**`，不改判定层）。
  `analyze()` 判定自第 2 轮起零改动；**形状库、52×84 网格、存档键始终原样**；
  音效引擎只追加/分档方法、未改合成器本体。
- **正统规则来源**：Sandtrix / Setris 的「同色沙粒横贯全场」规则见 `docs/R2-FIX.md`；
  本仓按该规则重写，未照抄任何第三方实现代码。
- **Tailwind 是宿主条件**：drop-in 组件用原子类表达布局，本仓已装 v4 并由 `@tailwindcss/vite` 扫描生成；若把 `src/drop-in/` 再搬去别的项目，需同样提供 Tailwind。
- **图标为展示层装饰**：来自 drop-in 官方 Material Symbols 内联数据，不参与 AOSP 取值考据。
- **本地存储键**：`sandtrix.best` / `sandtrix.muted`（原版）、`sandtrix.prefs` / `sandtrix.lifetime`（第 3 轮）。
  不上传任何数据，纯前端。

## 第 12 轮 · 纯色底板与紧凑首屏（B1 / B 候选 1、3）

- **B1**：HUD 次指标小字从「透明底」改为 `--m3-surface-container` 纯色底板，
  与半透明模糊背景层解耦；文字承载卡保持纯色，零 CSS 渐变。
- **紧凑首屏**（设置 → 玩法 → 操控台，默认关）：收掉引导提示条与 3 个已有等价入口的顶栏图标；
  窄屏（≤960px）下触屏按钮行与支持面板二选一，保留局内信息 3 列条。
- 开关走 `sandtrix.prefs` 的 `compact` 字段，CSS 显隐不删 DOM，R6 布局与控件计数为默认态；
  「升级二级页」按调研排序保留到最后。详见 `docs/R12-COMPACT-FIRST-SCREEN.md`。
