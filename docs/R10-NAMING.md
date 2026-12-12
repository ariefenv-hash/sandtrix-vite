# 第 10 轮：仓库别称与 HUD 文案消歧

## 缘由

用户澄清：**「航志」是另一个仓库 `frostwaste-md3e` 的别称**，不是本仓，也不是本仓里的功能名。
此前本仓 HUD 与设置页借用了这套航海文案，出现「航志」「航况」「航志模式」等字样，导致对话里说「航志」时会在「另一个仓」与「流沙方块的界面文字」之间漂移，用户不得不用完整网址消歧。

## 指代约定（本仓唯一口径）

- **「航志」** = `frostwaste-md3e`（另一个独立仓，MD3 Expressive 全量 Vite 版），**不是本仓**。
- **本仓** = `ariefenv-hash/sandtrix-vite`，线上 https://ariefenv-hash.github.io/sandtrix-vite/ 。
- `docs/R7-THEME-PLUGIN-APK.md` 中的「星墟·轨道航志 AOSP17 版」是**引用第三方仓的正式名称**，属来源标注，保留不改。

## 本轮替换（仅文案，零逻辑改动）

| 位置 | 原 | 现 |
|---|---|---|
| HUD 模式 chip 标签 | 航志 | **模式** |
| HUD 状态 chip 标签 | 航况 | **状态** |
| 设置「玩法」分组卡标题 | 航志模式 | **对局模式** |
| 模式按钮 `ariaLabel` | 航志模式 X | **对局模式 X** |
| 模式切换 live 播报 | 航志模式：X | **对局模式：X** |

值文案保留：`无尽 00:00` / `航行中` / `待启航` / `已暂停` / `自动演示` / `流沙停息` 属玩法状态描述，不是仓库别称。

同步范围：`src/App.tsx`、`README.md`、`docs/MIGRATION.md`、`docs/R5-GITHUB-INNOVATIONS.md`、
`docs/R6-ANDROID-LAYOUT.md`、`docs/VERIFY.md`、`scripts/verify.mjs`、`verify_browser.cjs`、
`docs/verify-browser.json`、`public/sandtrix-source.zip`（重新打包）。

## 闸门

`tsc --noEmit` 0 · `npm run verify` 全绿 · `vite build` 0 · Chrome + Playwright **169 断言全绿**（含更新后的「对局模式 4 档」「模式 HUD chip 就位」「状态=航行中」）。
`src/drop-in/` 44 文件、`src/engine/` 7 文件、`grid.js` 物理与横贯判定、`CFG` 取值零改动。
