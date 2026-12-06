# 验证记录（第 1 轮）

## 静态闸门（`npm run verify`）

- `src/drop-in/verify.mjs`：43 文件 / 149 个相对 import / 39 条聚合导出 / 0 悬空 / 0 别名 / 0 孤岛 / publicPath 宿主无关
- `scripts/verify.mjs`：ESM 引擎 7 文件（7 个 `export const`、`window.*` 残留 0、9 个相对 import 闭合）、
  drop-in 44 文件、legacy 11 文件、零模板残留、App.tsx 确实消费 5 类组件
- `tsc --noEmit`：RC=0
- `vite build`（base `./`）：RC=0，`dist/` 5 文件（`index.html` / 2 assets / `sandtrix-source.zip` / `.nojekyll`）

## 浏览器实证（Chrome 153 + Playwright，`docs/verify-browser.json`）

**39 断言全绿**，含：

- 画布 452×708（52×84 网格 ×8 + PAD），沙漏演示逐像素渲染 320,016 非空像素
- drop-in 渲染：23 个 SVG（图标 + 7 形 Morph 加载指示器）、3 条 `role=slider`、2 枚 `role=switch`、4 枚色卡
- `--m3-primary` 由 `buildM3Theme` 注入；切换种子色重算（琥珀 → 青碧），明暗切换生效
- 开始弹层 → 开始 → 航况「航行中」；按住 ↓ 软降计分 74 分；P 暂停 / 继续；重开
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

截图：`docs/screenshots/sandtrix-dark-start.png`（初始暗色 + 开始弹层）、
`sandtrix-dark-playing.png`、`sandtrix-desktop.png`、`sandtrix-mobile.png`、
`sandtrix-spanning.png`（横贯判定回归）。

## 如实留口

- 第 1 轮只改模块形态与 UI；第 2 轮改消除判定与辅助层（形状库 / 沙粒物理 /
  音效 / 存档键仍原样），详见 `docs/R2-FIX.md`。
- Tailwind v4 是 md3e drop-in 的宿主条件，本仓已提供；组件内 `dark:` 变体与原仓一致，
  本仓用 `.stx-card [class*="text-slate"]` 覆盖为 M3 主题变量（只作用于本仓卡片）。
- `md3e-try` 仓本轮**零提交**，`src/drop-in/` 为其第 42 轮终态 44 文件的原样副本。
