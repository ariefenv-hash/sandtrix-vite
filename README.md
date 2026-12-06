# 流沙方块 · SandTrix（Vite 重制版）

俄罗斯方块 × 会流动坍塌的沙。**纯前端、零后端、仅作娱乐**。

本仓是原版 `流沙方块-SandTrix.zip`（多了一个 `.txt` 后缀）解压后的 **Vite + React + M3 Expressive 重制版**：
第 1 轮把经典脚本引擎转为 ESM、UI 用 `md3e-try/drop-in` 组件重新搭了一遍；
**第 2 轮修正了原版「触底即消」的玩法错误**，改为 Sandtrix / Setris 正统的「同色横贯左右墙」规则；
**第 3 轮做了全面体验增强**（7-bag、暂存、键盘连发、手势、难度预设、引导、里程碑、生涯统计、偏好记忆等）。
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

按住 ← / → 会先等 150ms 再以 45ms 间隔连发（DAS/ARR，可在「按键连发间隔」里调）。
手机浏览器（或打开「触屏按钮」开关）会出现移动 / 旋转 / 加速 / 直落按钮行；
也可直接在棋盘上**左右滑移动、上滑旋转、下滑直落**。切到后台会自动暂停。

## 玩法规则（第 2 轮修正）

1. 沙块下落途中保持刚体形状；落地后化为沙粒，由元胞自动机接管——每帧自底向上扫描，颗粒垂直下落或随机方向对角滑落。
2. **只有同色沙粒连成一条从左墙到右墙的通路才消除**：可斜角相邻、可起伏，不必平直；整带闪光 340ms 后消散，上方沙粒随之倾泻。
   **只碰到底部不算**——这正是原版「落地即消」的病根。
3. 判定在沙堆连续静止 3 帧后才做（节流 120ms），并带最小沙粒门槛（默认 8 粒，可调 6~40），避免流动中擦边误判。
4. 计分：`横贯带颗粒数 × 12 × 连锁倍率`；6 秒内连续横贯倍率递增（x1 → x1.5 → x2 …），**每次连消额外延长 0.9 秒窗口**。
5. 每 4 次消除提速一级，下落节奏加快 10ms，下限 48ms。
6. 沙粒融入顶部红色警戒线，或沙块出生点被持续堵住，游戏结束。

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
  随机、节奏与反馈层。**形状库、沙粒物理、存档键始终原样**；音效引擎只追加方法、未改原有音色。
- **正统规则来源**：Sandtrix / Setris 的「同色沙粒横贯全场」规则见 `docs/R2-FIX.md`；
  本仓按该规则重写，未照抄任何第三方实现代码。
- **Tailwind 是宿主条件**：drop-in 组件用原子类表达布局，本仓已装 v4 并由 `@tailwindcss/vite` 扫描生成；若把 `src/drop-in/` 再搬去别的项目，需同样提供 Tailwind。
- **图标为展示层装饰**：来自 drop-in 官方 Material Symbols 内联数据，不参与 AOSP 取值考据。
- **本地存储键**：`sandtrix.best` / `sandtrix.muted`（原版）、`sandtrix.prefs` / `sandtrix.lifetime`（第 3 轮）。
  不上传任何数据，纯前端。
