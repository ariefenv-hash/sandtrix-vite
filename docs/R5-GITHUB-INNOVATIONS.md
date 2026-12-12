# 第 5 轮 · GitHub 同主题项目调研与创新点移植

> 用户问：「GitHub 上面有同主题的项目吗，有的话再看一下他有没有其他的创新点，并且把对应的创新点也摘过来」。
> 本轮**实际调用 GitHub API 检索仓库、读取 README 与源码**，确认项目存在，
> 提炼此前未实现的创新点，并把其中 9 项落地到本项目。

## 一、结论：有，而且不少

上一轮委托调研曾因环境读不到 GitHub 页面而得出「几乎找不到可读源码仓库」的结论，
**这个结论是错的**。本轮直接走 `api.github.com/search/repositories` 与
`/repos/{owner}/{repo}/contents`，11 组关键词去重得到 **95 个仓库**；
其中 `sand tetris` 命中 118 条、`sandtris` 51 条、`setris` 35 条、`sandtrix` 32 条。
star 数与语言为 **2026-12-12 GitHub API 实测**，非估算。

表1：主要同主题仓库（按 star 排序）

| 仓库 | ★ | 语言 | 描述 / 定位 |
| --- | --- | --- | --- |
| [Mjoyufull/Setrixtui](https://github.com/Mjoyufull/Setrixtui) | 155 | Rust | Tetris Sand game in Ratatui，终端 TUI 版，本品类 star 最高 |
| [Kziz3988/win32_sandtrix](https://github.com/Kziz3988/win32_sandtrix) | 21 | Assembly | x86 汇编 + Win32 API 小游戏，Inspired by mslivo's Sandtrix |
| [PascalCorpsman/sandtris](https://github.com/PascalCorpsman/sandtris) | 17 | Pascal | TETRIS clone with a sand simulation engine（OpenGL / Lazarus） |
| [waffflezz/PySandBlocks](https://github.com/waffflezz/PySandBlocks) | 12 | Python | Like Tetris, but sand；Pyxel 复古机 demake，MIT |
| [ahmettahasener/SandTetris](https://github.com/ahmettahasener/SandTetris) | 9 | C# | — |
| [ask-tao/sand-tetris-h5](https://github.com/ask-tao/sand-tetris-h5) | 9 | TypeScript | 1:1 复刻《Sand Blast》流沙物理的 H5 Demo（Vite） |
| [thep1ckaxe91/Sandtris](https://github.com/thep1ckaxe91/Sandtris) | 7 | C++ | C++23 重构版，GoogleTest / ASan / perf 剖析、25 帧换块动画 |
| [sahandbabali/JavaScript-Sand-Tetris](https://github.com/sahandbabali/JavaScript-Sand-Tetris) | 6 | JavaScript | 用 **block cellular automaton**（块元胞自动机）模拟重力 |
| [kkjusdoit/SandBlastCopy2026](https://github.com/kkjusdoit/SandBlastCopy2026) | 6 | Unity/C# | Unity 6 URP 竖屏版，双网格 + 每行随机列顺序 |
| [mxple/Sandtris-GBA](https://github.com/mxple/Sandtris-GBA) | 5 | C | GBA 掌机移植，带 **combo1~combo4 分级音效**资源 |
| [BambiTheLama/SandTetris](https://github.com/BambiTheLama/SandTetris) | 5 | C# | — |
| [lishuceo/sand-tetris](https://github.com/lishuceo/sand-tetris) | 3 | TypeScript | Phaser 双层网格 / 拖放 / 3 预览槽 / **每日挑战** |
| [Timovski/Sandtris](https://github.com/Timovski/Sandtris) | 3 | C++ | MAKERbuino 掌机 |
| [fchange/sand-tetris](https://github.com/fchange/sand-tetris) | 2 | JavaScript | — |
| [sandtris/sandtris.github.io](https://github.com/sandtris/sandtris.github.io) | 0 | JavaScript | **sandtris.com 的公开 p5.js 源码**（sketch.js / p5.sound / 音效 mp3） |
| [henitj/Sand-Tetris](https://github.com/henitj/Sand-Tetris) | 0 | HTML | 「行饱和度」消行，判定路线的另一条分支 |
| [ChrisPirillo/sandtris](https://github.com/ChrisPirillo/sandtris) | 0 | HTML | 单文件网页复刻 |

原作 Sandtrix / Setris（mslivo）与 sandtris.com 本身**没有公开源码仓库**（前者在 itch.io / CrazyGames，
后者只有页面），但 `sandtris/sandtris.github.io` 把 p5.js 版 `sketch.js` 公开了——
虽然被混淆，仍能读到 `difficulty`、`levelSlider`、`dupChance`、`staticChance`、
`staticbrick`（不可消除的静态砖）、sfx/music 独立音量滑块等关键设计。

## 二、读源码读出来的创新点（此前我们未实现）

### Setrixtui（★155，最值得看的一个）

README 与 `src/highscores.rs` / `src/autoplay.rs` / `src/theme.rs` 原文要点：

- **三种模式**：`Endless`（默认）/ `Timed`（`--time-limit 180`）/ `Clear40`（`--clear-lines N`，
  达到 N 后**继续玩直到堆满**，记录「达标用时」与总局时）；模式与难度是**两个正交的轴**。
- **autoplay Bot**：`src/autoplay.rs` 枚举所有 `(rotation, column)` 可达落点，
  注释写明策略是「place same-color pieces near existing same-color sand to build
  horizontal color bands」；`--auto-restart` 让 Bot 死后自动开下一局。
- **难度影响三个量**：gravity、**next-piece count 1~3**、**颜色重复偏置 40% / 20% / 8%**。
- **`--palette high-contrast | colorblind`**：只覆盖沙色调色板，UI 主题不变（可访问性）。
- **按模式分开的高分榜**：`highscores.rs` 用三行分别存 endless / timed / clear 的最高分。
- 自定义场地尺寸 `--width/--height`、btop 风格外部主题文件 `--theme FILE`、
  `--no-animation`、`--sand-settle`、双向旋转与 vim 键位、6 种沙色。

### 其他仓库

| 创新点 | 来源（实测文件） |
| --- | --- |
| **防穿墙**：右下可滑还要求「正右方也为空」 | `ask-tao/sand-tetris-h5/src/core/Board.ts`（`canGoRight`） |
| **缩放因子**：12×18 基础格 ×7 → 84×126 沙粒网格 | `ask-tao/sand-tetris-h5/src/core/Config.ts` |
| **物理与下落分离步进**：`SAND_SETTLE_INTERVAL=5ms` vs `NORMAL_DROP_INTERVAL=50ms` | 同上 |
| **消除动画两阶段**：白闪 100ms → 淡出缩小 200ms | 同上 `CLEAR_ANIMATION_*` |
| **旋转冷却** 200ms | 同上 `ROTATE_COOLDOWN` |
| **每行随机列顺序**的元胞自动机 | `kkjusdoit/SandBlastCopy2026` README「自下而上、每行随机列顺序」；sandtris.org 亦载 |
| **消除流程标记→闪烁→清空→重力再结算** | 同上（我们第 2 轮已有等价管线） |
| **分级连消音效** combo1~4 | `mxple/Sandtris-GBA/assets/audio/combo{1..4}.raw` |
| **双层网格**：逻辑 12×22 + 像素 120×220（1:10） | `lishuceo/sand-tetris/docs/GameDesignDocument.md` |
| **3 预览槽 + 自由拖放 + 连锁 + 7-Bag** | 同上 README |
| **每日挑战**：UTC 日期→种子、LCG 种子随机、Fisher-Yates、周一二 2 色 / 周末 4 色、星级与步数限制 | 同上 `docs/features/DAILY_CHALLENGE_IMPLEMENTATION.md` |
| **颜色重复偏置 `dupChance` / 静态砖 `staticbrick` / 独立音量滑块** | `sandtris/sandtris.github.io/sketch.js` |
| **行饱和度消行**（另一条判定路线） | `henitj/Sand-Tetris` README |
| **GoogleTest + ASan/UBSan + perf 火焰图**、25 帧换块动画 | `thep1ckaxe91/Sandtris` |
| **块元胞自动机**（Margolus 邻域） | `sahandbabali/JavaScript-Sand-Tetris` |
| **Pyxel demake / 3D 方块 obj / 统计模块** | `waffflezz/PySandBlocks` |
| **HighscoreEngine + FIFO** | `PascalCorpsman/sandtris/src/uHighscoreEngine.pas` |

## 三、摘过来的 9 项（含落地方式与来源）

本轮只动规则层、元层与物理细节层，**`Grid.analyze()` 横贯判定一字未动**，
`src/drop-in/` 44 文件零改动。

| # | 创新点 | 来源 | 本项目落地 |
| --- | --- | --- | --- |
| 1 | **模式 = 终止条件**（Endless / Timed / Clear40 / Zen） | [Setrixtui README Modes](https://github.com/Mjoyufull/Setrixtui)；禅模式参考方块流沙 | `CFG.MODE`；`game.update` 计时；限时 180s 到点 `overReason='timeup'`；Clear40 达标记 `modeDoneAt` 后继续玩；禅锁 Lv.1 恒速、顶到警戒区只削顶不判负；HUD「航志」chip 实时显示 |
| 2 | **Autoplay Bot + 自动重开** | [Setrixtui src/autoplay.rs](https://github.com/Mjoyufull/Setrixtui/blob/main/src/autoplay.rs) | `Game.botStep()` 枚举 4 旋转 × 全列落点，按「同色邻接 +3.2 / 靠墙 +4 / 落得低」评分，执行最优解再硬降；`BOT_INTERVAL_MS=280` 自动走子；`AUTO_RESTART` 在 onOver 后 900ms 重开 |
| 3 | **下 1~3 块预览队列** | Setrixtui 难度 1~3 块；[lishuceo](https://github.com/lishuceo/sand-tetris) 3 槽位 | `G.nextQueue` 队列 + `consumeNext/fillQueue`；侧栏 3 个预览槽，「预览块数」滑块 1~3 即时刷新 |
| 4 | **颜色重复偏置** | `sandtris/sandtris.github.io` 的 `dupChance`；Setrixtui 难度 40/20/8% | `CFG.DUP_CHANCE`（默认 0.2），出块有概率沿用上一块颜色，提升同色带可达性；「颜色重复偏置」滑块 0~0.6 |
| 5 | **沙色调色板（色盲 / 高对比）** | [Setrixtui `--palette` / theme.rs](https://github.com/Mjoyufull/Setrixtui/blob/main/src/theme.rs) | `PALETTES` 三档（普通 / 高对比 / Okabe-Ito 色盲友好），只改 `CFG.COLORS` 的 rgb，不动 HCT 主题 |
| 6 | **按模式分开的本地榜 + 成绩分享码** | [Setrixtui highscores.rs](https://github.com/Mjoyufull/Setrixtui/blob/main/src/highscores.rs)、[PascalCorpsman/sandtris](https://github.com/PascalCorpsman/sandtris)、sandtris.com 本地历史分数、lishuceo date→seed | `sandtrix.scores` 存最近 40 局，结算页显示当前模式 Top5（分数/用时/横贯数）；`SX5-<mode>-<difficulty>-<score>-<秒>-<横贯>-<校验>` 分享码 + 复制按钮 |
| 7 | **物理防穿墙 + 随机行扫描顺序** | [ask-tao Board.ts](https://github.com/ask-tao/sand-tetris-h5/blob/master/src/core/Board.ts)、[kkjusdoit](https://github.com/kkjusdoit/SandBlastCopy2026)、sandtris.org | `sideFree()` 斜滑前要求同行侧格为空；`makeOrders()` 预生成 8 组洗牌列序按行轮换，`SAND_ROW_SHUFFLE` 默认关以保持 R4 确定性 |
| 8 | **两阶段消除动画 + 旋转冷却** | [ask-tao Config.ts](https://github.com/ask-tao/sand-tetris-h5/blob/master/src/core/Config.ts) | `clearTimers` 记录 `total`；renderer 按 `CLEAR_ANIM_WHITE_MS=100 / FADE_MS=200` 做「白闪→淡出降 alpha」；`rotate()` 200ms 冷却 |
| 9 | **分级连消音效** | [mxple/Sandtris-GBA](https://github.com/mxple/Sandtris-GBA) 的 combo1~4.raw | `AudioFX.clear(combo)` 按 `ceil(combo/2)` 分 4 档音阶与音色（triangle→square），高连消加低八度铺垫 |

## 四、没摘的（及理由）

| 项 | 来源 | 不摘的理由 |
| --- | --- | --- |
| 自由拖放取代下落 | lishuceo / Sand Blast | 会颠覆本项目「键盘下落 + DAS/ARR + 落点阴影」的核心操作层，非增量 |
| 双层网格 12×22 + 120×220 | lishuceo | 我们是单一 52×84 沙粒网格，判定本就在颗粒层；引入逻辑层反而与 R2 判定冲突 |
| 每日挑战 / 星级 / 步数限制 | lishuceo | 需要关卡生成器与预设布局，属第三阶段；本轮先做模式与成绩层（分享码已含种子结构） |
| 静态砖 `staticbrick`、炸弹、选色清、void block | sandtris.com sketch.js / 商业产品 | 会动到颜色字段与消除判定纯度；品类验证过的是「少而重的救场道具」，留作开关化实验 |
| 自定义场地尺寸 / 外部主题文件 | Setrixtui `--width/--height/--theme` | 画布尺寸在 `Renderer.create` 时按 CFG 常量固化，改动牵动 ImageData 与全部坐标换算 |
| 行饱和度消行 / 虚线区域阈值 | henitj / Mable | 与「同色横贯」是两条判定路线，并列会稀释核心规则，需独立模式承载 |
| GBA / Pyxel / 汇编 / C++23 ASan 工具链 | mxple / waffflezz / Kziz3988 / thep1ckaxe91 | 平台与工程质量项，与纯前端网页无关（但我们的 105 断言实证借鉴了 GoogleTest 的思路） |
| 远端排行榜 / SDK 提交 | lishuceo / sandtris.com | 纯前端无后端；改走本地榜 + 分享码，避开账号与合规成本 |

## 五、验证（105 断言全绿）

`npm run verify` 静态闸门新增 R5 断言（14 项 `CFG` 参数、9 项 `game.js` 能力、
4 项 `grid.js` 物理细节、分级音效、10 项 `App.tsx` 能力，以及「横贯判定不得回潮」）；
`tsc --noEmit` RC=0；`vite build` RC=0。

Chrome 153 + Playwright **105 断言全绿**（R2 39 + R3 17 + R4 19 + R5 30）。R5 关键实测：

```
航志模式 4 档 / 航志 HUD / 三块预览槽 / 调色板 3 档   ✅
色盲调色板写入 CFG                    {id:'colorblind', rgb:[230,159,0]}
预览块数滑块扩到 3 块                 {n:3, len:3, synced:true}
颜色重复偏置生效                      {chance:1, colors:[2,2,2], last:2}
4 枚实验开关写入 CFG                  ✅
Bot 落点决策可执行                    {ok:true, before:0, after:9}
旋转冷却阻止连转                      {a:true, b:false, cd:200}
消除动画两阶段参数齐备                {total:340, white:100, fade:200}
模式切换不改难度参数                  {mode:'timed', grav:130}
限时模式到点判负                      {state:'over', reason:'timeup'}
按模式写入本地榜 / 结算页 Top N       ✅
成绩分享码格式                        SX5-5-TIMED-STANDARD-0-180-0-VO
禅模式恒速不加速                      {level:1, gravMs:130, state:'playing'}
Clear40 达标记录用时                  {done:true, at:16.7, total:40, state:'playing'}
防穿墙下仍 45° 平滑                  {f:6, maxStep:1, holes:0, floating:0}
随机行序物理守恒不发散                {f:6, total:20, holes:0, floating:0}
```

前四轮回归**仍全绿**：单块落地不消除、补满 52 列才消 624 分、高柱 6 帧摊成
`maxStep=1 / holes=0 / floating=0` 的斜堆、120 粒大沙丘覆盖 22/52 列。

截图：`sandtrix-r5-modes.png`（三块预览 / 航志 HUD / 结算榜与分享码）、
`sandtrix-r5-cards.png`（航志模式 / 自动化与实验 / 调色板卡）。

## 六、如实留口

- **只借鉴机制设计，不复制代码**：所有算法本仓自写（Bot 评分、队列、分享码、
  两阶段动画均为独立实现）；未导入任何上述仓库的源码、素材、字体或音频。
- **法务**：Setris 原作曾因商标与音乐收到侵权声明后下架改名，本项目命名、
  配色识别与音效继续主动避开其元素（见 R2 报告）；本轮新增的调色板为通用
  Okabe-Ito 色板，非其主题文件。
- **仓库 star / 语言来自 GitHub API 当日实测**，会随时间变化；描述里少量仓库
  README 极简或为空，故只列可核验字段，未推测实现细节。
- **Bot 是简化策略**：Setrixtui 原文自称「bot kinda sucks rn」，我们的评分函数同样是
  启发式（同色邻接 + 靠墙 + 低），没有搜索多步、不模拟沙流后果，仅用于演示与自动重开。
- **分享码不是成绩回放**：只序列化「版本/模式/难度/分数/用时/横贯数 + 校验位」，
  不含操作序列、不含随机种子回放，不能复原同一局；校验位只防手滑改码，不是防作弊。
- **禅模式的「不判负」是削顶实现**：沙顶到警戒区时清空顶部若干行继续流动，
  与方块流沙的「无失败惩罚」语义近似但不等价。
- `SAND_ROW_SHUFFLE` 默认关闭、`SAND_NO_TUNNEL` 默认开启；两者都可在「自动化与实验」卡切换，
  R4 的确定性物理与 45° 平滑实测在开启防穿墙时仍成立。
- `__SANDTRIX__` 只读调试句柄本轮补了 `AudioFX`，仍仅供浏览器实证构造场景，不参与 UI 逻辑。
