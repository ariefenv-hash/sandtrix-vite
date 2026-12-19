# 验证记录（第 1 轮）

## 静态闸门（`npm run verify`）

- `src/drop-in/verify.mjs`：43 文件 / 149 个相对 import / 39 条聚合导出 / 0 悬空 / 0 别名 / 0 孤岛 / publicPath 宿主无关
- `scripts/verify.mjs`：ESM 引擎 7 文件（7 个 `export const`、`window.*` 残留 0、9 个相对 import 闭合）、
  drop-in 44 文件、legacy 11 文件、零模板残留、App.tsx 确实消费 5 类组件
- `tsc --noEmit`：RC=0
- `vite build`（base `./`）：RC=0，`dist/` 5 文件（`index.html` / 2 assets / `sandtrix-source.zip` / `.nojekyll`）

## 浏览器实证（Chrome 153 + Playwright，`docs/verify-browser.json`）

**169 断言全绿**，含：

- 画布 452×708（52×84 网格 ×8 + PAD），沙漏演示逐像素渲染 320,016 非空像素
- drop-in 渲染：23 个 SVG（图标 + 7 形 Morph 加载指示器）、3 条 `role=slider`、2 枚 `role=switch`、4 枚色卡
- `--m3-primary` 由 `buildM3Theme` 注入；切换种子色重算（琥珀 → 青碧），明暗切换生效
- 开始弹层 → 开始 → 状态「航行中」；按住 ↓ 软降计分 74 分；P 暂停 / 继续；重开
- 音效开关 `aria-checked` 翻转、触屏开关强制显示、调参滑块键盘 130→135ms（写入 `CFG`）
- 关于弹窗 / Escape 关闭
- 零外链请求 / 零请求失败 / 零 JS 错误
- 390×844 窄屏：舞台纵向堆叠、粗指针自动显示触屏行、零 JS 错误

### 第 2 轮玩法回归（独立页面，9 项）

| 断言 | 实测 |
| --- | --- |
| 单块落地不自动消除 | `{score:0, total:0, grains:4, pct:0}` |
| 单块不构成横贯 | `pct:0` |
| 30/52 列显示横贯进度 | `pct:0.577`，HUD `30/52 列` |
| 未横贯不消除 | `total:0` |
| 横贯左右墙才消除 | `total:1, score:624, largest:52, maxCombo:1` |
| 斜角连通开关写入 CFG | `true → false` |
| 最小沙粒滑块写入 CFG | `8 → 10` |
| 玩法页零 JS 错误 | ✅ |

静态闸门另增 5 项规则断言：`analyze` 导出 / 旧 `findBottomClusters` 实现清零 /
`CFG` 第 2 轮参数 / 稳定帧 / 落地不再直判。完整根因与规则来源见 `docs/R2-FIX.md`。

### 第 3 轮体验断言（独立页面，17 项）

| 断言 | 实测 |
| --- | --- |
| 5 条滑块 / 5 枚开关 / 3 档难度 | ✅ |
| 暂存槽 canvas / aria-live / 引导提示条 | ✅ |
| C 键暂存生效 | `{shape, canHold:false}` |
| 同一块只能暂存一次 | 二次按 C 后 holdShape 不变 |
| 难度预设写入 CFG | 极速 → `gravity 95 / step 14` |
| 7-bag / 减弱动效开关写入 CFG | ✅ / `data-reduced=true` |
| 偏好持久化 | `sandtrix.prefs` 含 `turbo` |
| DAS/ARR 按住连发 | `col 26 → 20` |
| **悬停不误移动方块** | `col 20 → 20`（bug 回归） |
| 棋盘右滑手势 | `col 20 → 23` |
| 生涯统计字段 | `{games, clears, grains, bestCombo, bestScore, bestBand}` |
| 横贯临界提示 | 「还差 5 列就横贯！」 |
| 首次横贯里程碑 toast | 「第一道横贯」 |
| 体验页零 JS 错误 | ✅ |

静态闸门另增 R3 文件级断言：`CFG` 7 项新参数、`game.js` 6 项能力、
`audio.js` 6 个新音效、`renderer.js` 临界/晕影、`App.tsx` 10 项能力，
以及「R3 不得回潮丢失 `Grid.analyze`」。详见 `docs/R3-EXPERIENCE.md`。

截图：`docs/screenshots/sandtrix-dark-start.png`（初始暗色 + 开始弹层）、
`sandtrix-dark-playing.png`、`sandtrix-desktop.png`、`sandtrix-mobile.png`、
`sandtrix-spanning.png`（横贯判定回归）、`sandtrix-r3-start.png` /
`sandtrix-r3-playing.png` / `sandtrix-r3-enhanced.png`（第 3 轮 UI 与反馈）、
`sandtrix-r4-sandpile.png`（120 粒 45° 平滑大沙丘）/
`sandtrix-r4-profile.png`（剖面折线 Δ1/1 与诊断）、
`sandtrix-r5-modes.png`（三块预览 / 模式 HUD / 结算榜与分享码）/
`sandtrix-r5-cards.png`（对局模式 / 自动化与实验 / 调色板卡）、
`sandtrix-r6-layout.png`（桌面开局态）/ `sandtrix-r6-sheet.png`（设置底页）/
`sandtrix-r6-mobile.png`（窄屏层级）/ `sandtrix-r7-color-lab.png`（图片取色与色彩方案）/
`sandtrix-r8-physics-motion.png`（落地冲击波与惯性细沙）。

### 第 7 轮 主题色插件 / APK（独立页面，17 项）

| 断言 | 实测 |
| --- | --- |
| 顶栏取色入口 / 直达第 4 分组 | `displays:['none','none','none','flex']` |
| 上传图片识别分析 | `240×240 · 有效采样 5184 像素 · 候选 5 色` |
| 候选色 / 方案预览 | 5 个候选、9 个角色 hex |
| 应用方案重算动态取色 | `#F9BA72 → #81D5CE` |
| 4 种变体 / 切换重算 | 表现 → `#FBBA66` |
| 系统色插件浏览器降级 | `浏览器 · 插件不可用`，开关 false |
| 返回键穿透 | `__STX_BACK__` 已装，底页开启时返回 true 并收起 |
| 简洁矢量图标 / 清单 | `./icon.svg` + `image/svg+xml`，无渐变 |
| 零外链 / 失败 / JS 错误 | ✅ |

### 第 8 轮 物理质感交互动画（独立页面，16 项）

| 断言 | 实测 |
| --- | --- |
| 动效层挂载 / 弹簧曲线 | `rings/sparks/trails/impacts/nudges/compression`；`cubic-bezier(0.22,1.32,0.36,1)` 0.34s |
| 底页惯性入场 | `stx-sheet-spring-in` 0.42s |
| 按下 / 松开 | `matrix(0.955,0,0,0.955,0,1.4325)` → `none` |
| 左右 / 旋转惯性细沙 | `nudges 1 · sparks 5` → `nudges 2 · sparks 13` |
| 落地冲击波 | `impacts 1 · rings 1 · sparks 36` |
| squash & stretch / 回弹落定 | `compression -0.059` → `0`，`rings 0` |
| 滑塌流动拖尾 | 峰值 8 条 |
| 消除级冲击 | `impacts 1 → 2` |
| 减弱动效 | `data-reduced=true` 全 0；交互后仍无粒子 |
| 零外链 / 失败 / JS 错误 | ✅ |

### 第 9 轮 循环 BGM（独立页面，9 项）

| 断言 | 实测 |
| --- | --- |
| 元素与双格式音源 | `loop=true · preload=none · volume=0.36 · ogg+mp3` |
| 开局不自动播放 | `paused=true` |
| 手势后起播 | `currentSrc=…/sandtrix-bgm.ogg · readyState=4 · t=0.58` |
| 命中本地音频请求 / 零外链 | `["sandtrix-bgm.ogg"]` / `[]` |
| 独立开关 / 暂停联动 | 关闭与暂停均 `paused=true` |
| 零失败 / JS 错误 | ✅ |

R6 分组断言同步为 4 组 / 9 卡 / **12 开关**（R9 新增背景音乐）。静态闸门加 R7 断言（插件文件与降级路径、
穿透宿主、矢量图标、APK 构建链、装配脚本、三个 Web 模块、判定不回潮）。
APK 由 GitHub Actions `assembleDebug` 构建（`docs/R7-THEME-PLUGIN-APK.md`）。

### 第 12 轮 纯色底板 / 紧凑首屏（独立页面，自建 Playwright）

| 断言 | 实测 |
| --- | --- |
| 次指标 chip 纯色底板 | `var(--m3-surface-container)` 计算色，非 transparent |
| 默认态 R6 布局 | tipbar 可见、顶栏 7 图标、触屏行与 3 列支持面板同在 |
| 紧凑态 | tipbar 隐藏、顶栏 3 图标隐藏、控件 DOM 不减 |
| 390×844 紧凑态二选一 | 触屏行 `display:none`、支持面板 3 列仍在 |
| 零渐变 / 零外链 / 零 4xx / 零 JS 错误 | ✅ |

静态闸门新增 R12 段（B1 底板、候选 1/3 CSS、App.tsx 锚点、零渐变、R6 与横贯判定不回潮）。
详见 `docs/R12-COMPACT-FIRST-SCREEN.md`。

## 如实留口

- 第 1 轮只改模块形态与 UI；第 2 轮改消除判定；第 3 轮改输入 / 随机 / 反馈层（判定零改动）；
  第 4 轮按规则重写沙粒物理（`analyze()` 仍零改动）；第 5 轮移植 GitHub 同主题创新点。
  **形状库、52×84 网格、存档键始终原样**，详见 `docs/R2-FIX.md` / `docs/R3-EXPERIENCE.md` /
  `docs/R4-SAND-PHYSICS.md` / `docs/R5-GITHUB-INNOVATIONS.md` / `docs/R6-ANDROID-LAYOUT.md` /
  `docs/R7-THEME-PLUGIN-APK.md` / `docs/R8-PHYSICS-MOTION.md` / `docs/R9-BGM.md`。
- Tailwind v4 是 md3e drop-in 的宿主条件，本仓已提供；组件内 `dark:` 变体与原仓一致，
  本仓用 `.stx-card [class*="text-slate"]` 覆盖为 M3 主题变量（只作用于本仓卡片）。
- `md3e-try` 仓本轮**零提交**，`src/drop-in/` 为其第 42 轮终态 44 文件的原样副本。
