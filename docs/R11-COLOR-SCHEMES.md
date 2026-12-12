# R11 · 配色方案拓展：4 → 10 变体（与实验田第 43 轮同源）

> 用户诉求：「可以拓展配色方案选择，顺带把修改往实验田里面也加一份」。
> 本轮只动色彩方案这一层：引擎、物理、判定、BGM、APK 内嵌逻辑、取值真源零改动。

## 1. 背景：为什么是「取证基准升级」而不是「补齐权限」

上一轮《ColorBlendr 主题色方案拓展分析》的结论：我们的 4 种方案取自 **A17 ThemePicker `ColorProvider.kt` L71-74 的 `styleList`**（壁纸取色时每颗种子给用户 4 个选项），CoreSpec 逐值来自 A13 `ColorScheme.kt L158-195`；ColorBlendr 的 10 种来自 **MCU 生成器全量变体**，并带 Android 13/14/root/2026-spec 门禁。

那 6 个额外变体在 **Web 上不存在 root 门禁**——MCU 的 `Scheme*` 是纯计算。ColorBlendr 的门禁是 Android 系统 overlay 权限造成的，不是色彩算法限制。因此本轮属于**新增 6 个 MCU 变体的数值依据**，不写成「补齐 Android 权限」。

## 2. 两套真源并列，前 4 项一字未动

| 组 | 变体 | 真源 |
| --- | --- | --- |
| A17 原生四选项（基线） | `tonal_spot` / `spritz` / `vibrant` / `expressive` | A13 `ColorScheme.kt L136-186` CoreSpec（本仓第 25 轮移植） |
| MCU 全量拓展（本轮） | `monochromatic` / `rainbow` / `fidelity` / `content` / `fruit_salad` / `cmf` | `material-color-utilities @ e7dd2e6`（Apache-2.0）`java/dynamiccolor/ColorSpec2021.java L1283-1466`、`java/scheme/SchemeCmf.java L54-90`、`typescript/scheme/scheme_*.ts` |

**已知并标注的口径差异**：`VIBRANT` 的 a1 chroma 在 A13 基线为 `MaxOut=130`，在 MCU 2021 spec 为 `200`。原 4 项不动，新变体各自按 MCU 取值，差异写进 `buildSchemePalettes` 分支注释，不做「悄悄统一」。

## 3. 十种方案

| id | 名称 | 依据 / 特征 |
| --- | --- | --- |
| `tonal_spot` | 柔和 | A13 基线，系统默认 |
| `vibrant` | 鲜活 | A13 基线，MaxOut 130 |
| `expressive` | 表现 | A13 基线，hue+240 / 分段旋转表 |
| `spritz` | 清冽 | A13 基线，12/8/16 中性 2/2 |
| `monochromatic` | 单色 | MCU `SchemeMonochrome`，5 个 palette 全 chroma 0 |
| `rainbow` | 彩虹 | `SchemeRainbow`：a1 48 / a2 16 / a3 (h+60,24) / 中性 0 |
| `fidelity` | 保真 | `SchemeFidelity`：a1 (h,c)、a2 max(c−32,c·0.5)、a3 = TemperatureCache 补色经 dislike 修正 |
| `content` | 内容 | `SchemeContent`：a3 = 邻色 `analogous(3,6)[2]` 经 dislike 修正 |
| `fruit_salad` | 果盘 | `SchemeFruitSalad`：a1/a2 (h−50,48/36)、a3 (h,36) |
| `cmf` | CMF | `SchemeCmf`（强制 SPEC_2026）单源比例色板 |

## 4. 实现落点

- `src/drop-in/aosp/dynamicColor.ts`：`ThemeVariant` 扩到 10；`buildSchemePalettes` 增 6 分支；新增 `McuTemperatureCache` / `McuDislikeAnalyzer` / `mcuTertiaryPaletteSource`（MCU TS `temperature_cache.ts` / `dislike_analyzer.ts` 与 `ColorSpec2021.java` 逐值重写，复用本文件既有 `Hct` / `Cam16` / `labFromArgb`）。**不新增 drop-in 文件**，44 文件基线不变。
- `src/drop-in/aosp/monetStyleSpec.ts`：`ThemeStyleName` 与 `THEME_STYLE_SPECS` 扩到 10（四象限预览圆的 a1/a2/a3）；`ChromaSpec` 加 `scaled` / `halfOrMinus32`；`MonetStyleSpec` 加可选 `tertiary` 走温度第三色；`THEME_STYLE_LABELS` 补 6 个**明确标为「拓展·」**的中文名（非 ThemePicker 字符串）。
- `src/theme/imagePalette.ts`：`SCHEME_VARIANTS` 4 → 10，名称与 hint 同步。
- `src/App.tsx`：方案按钮组 4 → 10；`index.css` 的 `.stx-scheme-row` 改 `flex-wrap` + 一行 4 列自适应，避免窄屏溢出。
- `scripts/verify.mjs`：新增 ⑧ 段闸门（10 变体齐备、真源锚点、A13 基线不回潮、两仓同源 SHA 比对）。
- 实验田 `md3e-try`：`drop-in/aosp/{dynamicColor,monetStyleSpec}.ts` 与 `inspect/src/aosp/` 同步；`AmbientBackdrop.tsx` 的 `STYLE_ORDER` 由 4 → 10，圆形预览卡片由 4 → 10（grid 自动换行，未改布局）。

**实验田纪律注释的关键更新**：原头注写「上游包 STYLE_ORDER 另有 rainbow/fruit_salad 二风格，本仓 `buildM3Theme` 亦未接线，按工作纪律不并入（避免可点但全站主题不切换的假演示）」。本轮把 6 个变体接进 `buildSchemePalettes` 后，该限制已消除，注释改写为「可点且全站主题真切换成立」，保留原判据供追溯。

## 5. 交叉验证（不是自己跟自己比）

把 MCU 上游 TS 与本仓两份真源分别编译为 CJS，用 Node 直接比对构造结果：

| 检查 | 结果 |
| --- | --- |
| 5 种子 × 10 变体 × 4 角色的 palette hue/chroma | **195 通过 / 5 已标注基线差异（vibrant a1 130 vs 200）/ 0 失败** |
| 温度第三色（fidelity/complement、content/analogous + dislike 修正） | **10/10 通过**（容差 0.01） |
| 预览圆四色（ColorProvider 四色映射） | **200/200 逐 hex 一致**（5 种子 × 10 变体 × 4 色） |

闸门：`npm run lint`（tsc 0 错）、`npm run verify`（drop-in 43 源 + 149 import + 44 文件 + 新 ⑧ 段）、`vite build` 全绿。新增 bundle `index-BzP_YZxg.js` / `index-BDHQptsq.css`。

## 6. 两仓同源

```
dynamicColor.ts   656c95576bc5e340…（sandtrix/src/drop-in ≡ md3e-try/drop-in ≡ md3e-try/inspect/src）
monetStyleSpec.ts 64c7f5aa2a3cf6e8…（同上三处）
```

`scripts/verify.mjs` 在实验田检出存在时会逐位比对这两份 SHA，漂移即失败。

## 7. 许可与留口

- MCU 上游是 **Apache-2.0**，本轮为逐值重写并留行号；**未复制**任何 `ColorBlendr` / `ColorBlendr-Themes` 的 GPL-3.0 源码（只借鉴字段与格式认知，取自上一轮分析报告）。
- **CMF 只移植 palette 定义**：`SchemeCmf.java` 强制 `SPEC_2026`，而本仓 `buildM3Theme` 的角色 tone 表仍是 2021 口径，未接 `ColorSpec2026` 的动态角色映射；分支注释与表格已明确标为范围裁剪。
- `errorPalette` 在 MCU 2021 spec 全变体返回 `Optional.empty()`（用 DynamicScheme 默认 error），本仓 `buildM3Theme` 一贯不派生 error token，一致。
- 10 变体在 **Web 端无任何门禁**；`MonetStyle.isAvailable()` 的 A13/A14/root/2026 条件属 Android overlay 权限模型，不适用于本仓。
- 未做真机 / 逐机型视觉比对；预览圆与全站主题切换由 Playwright 断言覆盖。
