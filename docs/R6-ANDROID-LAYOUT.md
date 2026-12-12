# 第 6 轮 · 按 Android / Google 应用习惯重排 UI

> 用户要求：按普通安卓、谷歌之类的应用重排 UI；当前右侧管理块内容太多、太长；
> 并明确指出——有些构建标准会要求把**应用图标与大标签名称**整在内容最上侧，
> **这个可以选择不采用**：由图标打开应用后应直接呈现内容，没必要再多此一举呈现图标和名称。

## 一、设计判断：不采用「图标 + 大标签」开场头

M3 的 top app bar 有 small / medium / large 三类，后两类会带大号折叠标题，
部分网页/桌面构建规范还喜欢在内容最上侧堆一个 launcher 图标加品牌名。
本轮**明确不采用**：

- 删除 `.stx-brand-mark`（54px 圆角图标，内含 `M3LoadingIndicator`）
- 删除 30px 大标题 `.stx-title` 与副标题 `.stx-subtitle`（`SAND·TRIX — 会流动坍塌的俄罗斯方块`）
- 全页无 `<h1>`；不再引入 `M3LoadingIndicator`
- 改为 **M3 small top app bar**：56px 一行、16px 小标题 + 必要操作图标（暂停/重开/音效/明暗/设置/关于）

理由正是用户给出的那条：从图标启动之后，第一屏就该是应用内容。
实测棋盘上沿在 **y=167**（appbar 56 + 紧凑 HUD + 少量间距），内容直达，没有品牌头占位。
注意：**开始弹层仍然保留**，那是游戏对局的状态层（规则说明 + 开始按钮），
不是应用图标/大标签头；点击开始即进入棋盘内容。

## 二、按安卓/Google 应用惯例做的映射

| 惯例 | 本轮落地 |
| --- | --- |
| Small top app bar（标题 + action icons） | `.stx-appbar`，sticky 顶栏，36px 图标按钮 |
| 主内容区优先、支持面板短 | `.stx-stage`：棋盘 + `.stx-support` 仅 3 张局内信息卡 |
| Navigation bar（3~5 个目的地 + active indicator） | `.stx-navbar`：对局 / 设置 / 关于，固定底部、active pill |
| Modal bottom sheet（设置/筛选类内容） | `.stx-sheet`：drag handle + scrim + 标题 + 关闭，限高 78vh 内滚 |
| Primary tabs 分组 | `.stx-sheet-tabs`：玩法 / 物理 / 外观，一次只显示一页 |
| 信息密度分层、单行 HUD | 9 个 chip 收成一行横向滚动，主指标大字、次指标小字透明底 |
| 窄屏紧凑层级 | 预览/暂存/剖面收成 3 列条置于棋盘上方，底栏贴底、触屏按钮保留 |

## 三、右侧管理块怎么收敛的

原来 `<aside className="stx-side">` 是 **9 张卡的纵向长列**（268px 宽），
包含下一块、暂存、操控台、航律调参、难度预设、流沙物理、航志模式、自动化与实验、动态取色。
实测高度 **660px**，已经超过棋盘 650px，正是「太多、太长」的来源。

重排后：

- **常驻支持面板** `.stx-support`（216px）：只留 3 张**局内信息**卡
  ——「下 N 块」「暂存」「沙堆剖面」（canvas + 诊断行）。实测高度 **444px**，短于棋盘 650px。
- **设置底页** `.stx-sheet` 收走 6 张**管理卡**，分三组：
  - **玩法**：操控台、难度预设、航志模式、航律调参
  - **物理**：自动化与实验（含休止角档位、松弛子步、经典随机沙 A/B）
  - **外观**：动态取色 + 页脚说明与源码包链接
- 休止角/子步/经典随机沙这些**调参项**从常驻剖面卡移入物理分组；
  剖面折线本身是状态信息，继续常驻可见（诊断节流 180ms 不变）。
- 底页从底部滑入，`max-height: min(78vh, 720px)` 内滚；
  Escape / 关闭按钮 / 点击遮罩三种方式收起。
- 底页**常驻 DOM、按需显隐**（`display:none` ↔ `flex`），
  这样 9 条滑块、10 枚开关的组件计数与既有能力都不因重排而丢失。

## 四、逐轮边界（继续守住）

- `Grid.analyze()` 横贯判定、`game.js` / `grid.js` 引擎逻辑**零改动**
- `src/drop-in/` 44 文件零改动，`md3e-try` 仓零提交
- 形状库、52×84 网格、存档键、音效合成器本体原样
- 本轮只动 `src/App.tsx` 的 JSX 结构、`src/index.css` 的布局样式，
  以及 `scripts/verify.mjs` / `verify_browser.cjs` 的实证口径
- 前五轮 105 项浏览器断言全部保留并通过（只是控件定位改为分组内定位）

## 五、实测（127 断言全绿）

`npm run verify` 静态闸门新增 R6 断言：不得再出现 `stx-brand-mark` / `stx-subtitle` / `<h1>` /
`M3LoadingIndicator` / `stx-side`；必须含 small app bar、navbar、sheet 三组、support、限高规则；
横贯判定不得回潮。`tsc --noEmit` / `vite build` 均 RC=0。

Chrome 153 + Playwright **127 断言全绿**（R2 39 + R3 17 + R4 19 + R5 30 + R6 22）。R6 关键数字：

```
不采用应用图标+大标签头   {brandMark:false, bigTitle:false, h1:0, subtitle:false}
small app bar            {barH:56, labelSize:16}
首屏直达内容             {boardTop:167}
常驻支持面板             3 张卡 / 444px（棋盘 650px）
管理卡                  6 张收进底页，3 个分组 tab
底栏                    3 个目的地，1 个 active
底页                    默认 display:none → 打开 702px / 900px = 78vh
分组切换                displays:['none','flex','none']
组件计数不回潮           9 滑块 / 10 开关
横贯与 45° 物理不回潮    {clusters:1, pct:1, maxStep:1, holes:0, floating:0, f:6}
窄屏                    支持面板 3 列、置棋盘上方；底栏宽 366、距底 12px
```

截图：`sandtrix-r6-layout.png`（桌面开局态：小顶栏/单行 HUD/短支持面板/底栏）、
`sandtrix-r6-sheet.png`（设置底页玩法分组）、`sandtrix-r6-mobile.png`（窄屏层级）。

## 六、如实留口

- **仍保留 16px 小标题**：M3 small app bar 的 title 是普通安卓应用的标配，
  与用户反对的「应用图标 + 大标签名称」不是一回事；若想连这行也不要，可直接去掉
  `.stx-appbar-label`，顶栏只剩操作图标。
- **底栏是网页近似**：用 fixed + active indicator 模拟系统 navigation bar，
  不是 Android 原生 `BottomNavigationView`；宽屏限宽 520px 居中，窄屏近全宽。
- **未做** navigation rail（大屏侧边导航）、FAB、独立设置 Activity/路由或多窗口尺寸类；
  当前是单页应用，设置用 bottom sheet 已足够表达「同一内容、不同管理入口」。
- **底页常驻 DOM**：为保持组件计数与避免卸载开销，隐藏时仍在 DOM 中并带 `aria-hidden`；
  这不是把设置做成第二个页面。
- **开始弹层不是品牌头**：它承担规则说明与开始/暂停/结算三种状态，属于对局内容层。
- **分组内容并非平均**：玩法 4 卡、物理 1 卡（含 4 滑块 5 开关）、外观 1 卡；
  物理分组靠内滚承载，符合「设置项集中但不同时铺开」的取舍。
- 实证脚本为适配分组显隐，改用了 `aria-label` 精确定位与「打开底页 → 切分组 → 操作」流程；
  这些是测试口径调整，不是功能删减。
