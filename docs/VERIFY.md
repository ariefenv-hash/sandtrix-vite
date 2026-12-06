# 验证记录（第 1 轮）

## 静态闸门（`npm run verify`）

- `src/drop-in/verify.mjs`：43 文件 / 149 个相对 import / 39 条聚合导出 / 0 悬空 / 0 别名 / 0 孤岛 / publicPath 宿主无关
- `scripts/verify.mjs`：ESM 引擎 7 文件（7 个 `export const`、`window.*` 残留 0、9 个相对 import 闭合）、
  drop-in 44 文件、legacy 11 文件、零模板残留、App.tsx 确实消费 5 类组件
- `tsc --noEmit`：RC=0
- `vite build`（base `./`）：RC=0，`dist/` 5 文件（`index.html` / 2 assets / `sandtrix-source.zip` / `.nojekyll`）

## 浏览器实证（Chrome 153 + Playwright，`docs/verify-browser.json`）

**28 断言全绿**，含：

- 画布 452×708（52×84 网格 ×8 + PAD），沙漏演示逐像素渲染 320,016 非空像素
- drop-in 渲染：23 个 SVG（图标 + 7 形 Morph 加载指示器）、3 条 `role=slider`、2 枚 `role=switch`、4 枚色卡
- `--m3-primary` 由 `buildM3Theme` 注入；切换种子色重算（琥珀 → 青碧），明暗切换生效
- 开始弹层 → 开始 → 航况「航行中」；按住 ↓ 软降计分 74 分；P 暂停 / 继续；重开
- 音效开关 `aria-checked` 翻转、触屏开关强制显示、调参滑块键盘 130→135ms（写入 `CFG`）
- 关于弹窗 / Escape 关闭
- 零外链请求 / 零请求失败 / 零 JS 错误
- 390×844 窄屏：舞台纵向堆叠、粗指针自动显示触屏行、零 JS 错误

截图：`docs/screenshots/sandtrix-dark-start.png`（初始暗色 + 开始弹层）、
`sandtrix-dark-playing.png`、`sandtrix-desktop.png`、`sandtrix-mobile.png`。

## 如实留口

- 游戏逻辑未增强；`legacy/` 原版 11 文件逐字节留档，转换仅改模块形态。
- Tailwind v4 是 md3e drop-in 的宿主条件，本仓已提供；组件内 `dark:` 变体与原仓一致，
  本仓用 `.stx-card [class*="text-slate"]` 覆盖为 M3 主题变量（只作用于本仓卡片）。
- `md3e-try` 仓本轮**零提交**，`src/drop-in/` 为其第 42 轮终态 44 文件的原样副本。
