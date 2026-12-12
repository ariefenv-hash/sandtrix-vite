# 第 8 轮 · 增强物理质感的交互动画

> 用户要求：添一些增强物理质感的交互动画。

## 设计边界

不改 `grid.js` / `game.js` 判定层，不改 `renderer.js` / `particles.js` / `drop-in`（44 文件零改动），
不引入任何外部资源。新增 `src/fx/physicsMotion.ts` 作为**纯附加渲染层**：每帧只读引擎状态做
事件差分，在既有画布上叠加动画；交互反馈用 CSS + WAAPI。弹簧数值积分复用 drop-in 的
`stepSpring` 与 `M3_SPRING_EXPRESSIVE_FAST`（只读真源）。

## 五类物理感动画

| 动画 | 触发 | 物理含义 |
| --- | --- | --- |
| 冲击波椭圆环 | 落地 / 消除 `shake` 上升沿 | 沿沙面横向扩散的冲击，横半径 1.9–3.4×纵半径，衰减用 `(1-k)²` |
| 惯性细沙 | 左右移 / 旋转 / 直落 / 暂存 | 反方向抛沙、离心甩沙、扬尘；带 460 px/s² 重力与 0.978 空气阻尼，会落回沙面 |
| 滑塌拖尾 | `grid.color` 差分（55ms 节流） | 正在移动的沙粒画短促向下亮迹，把 45° 休止角滑塌可视化 |
| 板面 squash & stretch | 落地压缩量注入 | 压缩阶段板底暖色反光，弹簧过冲阶段顶部淡冷光，弹簧自然回弹 |
| 惯性视差 | 左右移动 / 旋转 | 整层动画横向轻移 ≤1.4px，不动 DOM 布局几何 |

事件检测完全靠差分：`piece` 从有到无（锁定落地）、`shake` 上升沿（消除冲击）、
`clearTimers` 计数、`color` 数组差分；落地撞击点取上一块沙块最底一行的中心。
上限保护：`MAX_RINGS=14` / `MAX_SPARKS=220` / `MAX_TRAILS=90`，老对象自动出队。

## 交互侧物理反馈

- **按压缩放回弹**：按钮 `:active` 时 `scale(.955) translateY(1.5px)`（触屏方向键 `.90`、
  色种 `.88`），90ms 压入；松开走 `cubic-bezier(.22, 1.32, .36, 1)` 的 340ms 弹簧回弹。
- **底页惯性入场**：`stx-sheet-spring-in` 420ms，34px 升起 → -5px 过冲 → 落定。
- **HUD 数值弹跳**：分数 / 连击变化时用 WAAPI 做 `scale(1.16)→(.975)→1` 的弹簧回落，
  不改 DOM 属性、不触发 React 重渲染。
- **注入点**：键盘（含 DAS/ARR 连发）、触屏 `bindHold` 按钮、棋盘滑动手势，共 12 处调用
  `nudge('left'|'right'|'rotate'|'slam'|'hold')`。

## 减弱动效

`CFG.REDUCED_MOTION` 同步给动效层 `setReduced()`：清空环 / 细沙 / 拖尾与弹簧，之后不再产生
任何粒子；CSS 侧由 `data-reduced="true"` 与 `@media (prefers-reduced-motion: reduce)`
双重守卫，禁用缩放、回弹与入场动画，只保留即时状态切换。

## 实测

静态闸门加 R8 断言（模块 API、弹簧真源、12 处接入、CSS 反馈、判定层不回潮）；
`tsc --noEmit` / `vite build` RC=0。Chrome + Playwright **160 断言全绿**
（R1–R7 的 144 项全部保留，新增 16 项 R8 实证）：

```
物理动效层已挂载          rings / sparks / trails / impacts / nudges / compression
按钮弹簧曲线              cubic-bezier(0.22, 1.32, 0.36, 1) · 0.34s
底页惯性入场              stx-sheet-spring-in · 0.42s
按下时物理下沉            matrix(0.955, 0, 0, 0.955, 0, 1.4325)
松开后弹簧回到原位        none
左右移动惯性细沙          nudges 1 · sparks 5
旋转离心甩沙              nudges 2 · sparks 13
落地冲击波                impacts 1 · rings 1 · sparks 36
squash & stretch 弹簧     compression -0.059（回弹过冲阶段）
弹簧回弹落定              compression 0 · rings 0 · sparks 0
沙粒滑塌流动拖尾          峰值 8 条
消除级冲击                impacts 1 → 2
减弱动效清空动画层        data-reduced=true · 全 0
减弱动效下交互无粒子      nudges 增加但 sparks / rings / trails 恒 0
零外链 / 失败 / JS 错误   ✅
```

截图：`docs/screenshots/sandtrix-r8-physics-motion.png`（落地瞬间的冲击环与惯性细沙）。

## 留口

- 动画全部是**视觉叠加层**，不改变沙粒物理参数、判定与手感数值；`Grid.relax` 的
  45° 休止角仍是唯一真源。
- 冲击环 / 细沙只是近似物理（椭圆扩散 + 匀重力 + 线性阻尼），不是流体或颗粒仿真。
- 面板 measure 走 `window.__SANDTRIX__.motionStats` 只读句柄，仅供实证与调试，不参与 UI。
- `WAAPI` 不可用时（极老 WebView）数值弹跳静默降级，其余动画不受影响。
