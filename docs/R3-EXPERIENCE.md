# 第 3 轮 · 全面体验增强

> 用户指令：「全面增强体验」。
> 硬约束：**不动第 2 轮的横贯判定**（`src/game/grid.js` 零改动）、
> **不动 md3e drop-in**（44 文件仍原样）、`legacy/` 原版 11 文件留档。

## 一、六个维度

### 1. 输入手感

| 项 | 实现 |
| --- | --- |
| DAS/ARR | 按住 ← / → 先等 `KEY_DAS_MS=150`，再以 `KEY_ARR_MS=45` 连发；侧栏可调 20~120ms。忽略浏览器自带 `keydown.repeat`，用自己的定时器，keyup / Escape / 失焦即停 |
| 暂存槽 | `Game.hold()`：C / Shift 存一块并取下一块，之后再按与槽内交换；`G.canHold` 每块落地前限一次。侧栏 canvas 显示槽内形状与颜色 |
| 滑动手势 | 棋盘上左右滑按 26px/步实时横移（单次最多 6 步）、上滑旋转、下滑直落；`pointer-events` 只在棋盘 canvas 上 |
| 后台暂停 | `visibilitychange` + `document.hidden` → `Game.pause()` 并弹暂停层，避免切标签回来沙堆已堆满 |

### 2. 随机与节奏

- **7-bag**：9 种形状洗牌成袋逐个发放，一轮内不重复，避免长时间不出某形状；开关可切回原版纯随机。
- **三档难度**：休闲（170ms / 6ms / 9s）、标准（130ms / 10ms / 6s，默认）、极速（95ms / 14ms / 4.5s），一键写 `CFG.GRAVITY_START_MS` / `GRAVITY_STEP_MS` / `COMBO_WINDOW_MS` 并重算当前局 `gravMs`。
- **偏好记忆**：明暗、种子色、难度、形状袋、减弱动效、触屏按钮写 `sandtrix.prefs`。
  **判定类参数（斜角连通 / 最小沙粒 / 重力）不持久化**，每局从默认开始，保证公平与可复现。

### 3. 引导与反馈

- **轮播提示条**：开局后 4 条操作/规则提示每 4.6s 切换，带进度点。
- **里程碑 toast**：第一道横贯、连锁 x3、百粒长带、沙之山脉、十度横贯、五千分、Lv.5；本局内只播报一次，3.8s 消失，`pointer-events:none`。
- **横贯临界**：进度进入最后 6 列时，顶部「还差 N 列就横贯！」浮条、进度光带脉冲、左右墙闪烁、`nearSpan` 提示音，同时 `aria-live` 播报。达标或退回后自动复位。
- **警戒晕影**：`dangerRatio > 0.55` 时棋盘顶部红色渐变呼吸；减弱动效下退化为静态淡光。
- **音效**：`start` / `hold` / `swipe` / `nearSpan` / `milestone` / `danger` 六个新合成音，沿用原振荡器 + 指数包络 + 低通白噪，**零音频文件**；原有 7 个方法签名与音色零改动。

### 4. 数据

- **生涯统计** `sandtrix.lifetime`：累计局数、横贯次数、沙粒数、历史最大带 / 最高连锁 / 最高分；`gameOver()` 累加，结算页展示。
- 里程碑与生涯统计均写本地，不上传任何数据。

### 5. 可访问性 / 动效

- `aria-live="polite"` 播报消除、里程碑、暂停、开局；全控件 `focus-visible` 焦点环。
- **减弱动效**开关写 `CFG.REDUCED_MOTION` + `data-reduced`，禁用 toast / 提示 / 晕影的动画；同时跟随系统 `prefers-reduced-motion`。

### 6. UI 细节

- 开始弹层规则列表改用 `span` 包裹文本，修掉 flex 下文字被拆成多列、换行挤压的问题；卡片加宽到 364px。
- 侧栏新增「暂存」「难度预设」两张卡片；滑块 4→5、开关 3→5；新增引导条、临界浮条、toast 栈、生涯结算行。

## 二、过程中修掉的真 bug

**手势初版会在「未按下」时误推方块**：`pointermove` 监听没有门控，鼠标只是悬停经过棋盘，
`lastX` 初值 0 会被算成十几步位移，沙块瞬间横移 6 格。

调试复现：按住前 `col=26`，一次完整手势后变成 `35`（应为 `29`），多出的 6 步正是
`mouse.move()` 那次悬停 contributed。加 `active` 门控（仅 `pointerdown` 之后响应）后为 `29`。
浏览器实证里新增「**悬停不误移动方块**」回归断言锁死这个行为。

另外验证脚本本身也修了一处：侧栏多次 `locator.click()` 会把页面滚动，导致棋盘
`boundingBox()` 的 y 变成 0.25、鼠标点不到 canvas；加 `scrollIntoViewIfNeeded()` 后手势断言通过。

## 三、验证（`docs/verify-browser.json`）

Chrome 153 + Playwright **56 断言全绿**（第 2 轮 39 + 第 3 轮 17）。
其中 R2 玩法回归仍全绿，证明增强没有破坏横贯判定：

```
单块落地不自动消除   {score:0, total:0, grains:5, pct:0}
30/52 列显示横贯进度 {pct:0.577, total:0}
横贯左右墙才消除     {total:1, score:624, largest:52, maxCombo:1}
```

R3 关键实测：

```
C 键暂存生效         {shape:0, canHold:false}
同一块只能暂存一次   holdShape 不变
难度预设写入 CFG     极速 → gravity 95 / step 14
DAS/ARR 按住连发     col 26 → 20
悬停不误移动方块     col 20 → 20
棋盘右滑手势         col 20 → 23
横贯临界提示         「还差 5 列就横贯！」
首次横贯里程碑 toast 「第一道横贯」
```

静态闸门另加 R3 文件级断言（7 项 `CFG` 参数、6 项 `game.js` 能力、6 个新音效、
`renderer.js` 临界/晕影、`App.tsx` 10 项能力，以及「不得回潮丢失 `Grid.analyze`」）；
`tsc --noEmit` RC=0；`vite build` RC=0。

## 四、如实留口

- **`grid.js` 第 3 轮零改动**：横贯判定、稳定帧、进度分析完全沿用第 2 轮；
  本轮只在 `game.js` / `renderer.js` / `audio.js` / `config.js` / `App.tsx` / `index.css` 上叠加。
- **`src/drop-in/` 44 文件零改动**，`md3e-try` 仓零提交；Tailwind v4 仍由宿主提供。
- **形状库、52×84 网格、沙粒物理、存档键 `sandtrix.best` / `sandtrix.muted` 始终原样**。
- **7-bag 默认开启**：这是相对原版纯随机的体验取舍，开关可一键切回。
- **暂存是新增机制**：Sandtrix / Setris 原版没有 hold，属于本仓增强，不是还原度考据项。
- **手势只在棋盘 canvas 上**：侧栏与触屏按钮行仍走各自原有交互；窄屏粗指针下触屏按钮行自动显示。
- `__SANDTRIX__` 只读调试句柄仍仅供浏览器实证构造场景，不参与 UI 逻辑。
