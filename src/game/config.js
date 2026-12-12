/* Vite 迁移：由经典脚本转为 ESM，配置取值零改动；原版见 legacy/sandtrix/js/config.js */
/* ============================================================
 * 流沙方块 SandTrix - 全局配置 / 调色板 / 沙块形状库
 * 纯原生 JS，零依赖。经典脚本方式挂载到 window，双击 index.html 即可游玩。
 * ============================================================ */

  // 沙粒配色（暗色底上的高亮暖色系）
  var COLORS = [
    { name: '琥珀', rgb: [255, 178, 84] },
    { name: '青碧', rgb: [84, 214, 199] },
    { name: '绯粉', rgb: [255, 112, 162] },
    { name: '紫晶', rgb: [172, 144, 252] }
  ];

  // 沙块形状：以 (0,0) 为枢轴的颗粒偏移 [dx, dy]，y 向下为正
  var SHAPES = [
    { name: '长条', cells: [[0, -2], [0, -1], [0, 0], [0, 1]] },
    { name: '方砖', cells: [[-1, -1], [0, -1], [-1, 0], [0, 0]] },
    { name: '菱晶', cells: [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]] },
    { name: '折角L', cells: [[0, -1], [0, 0], [0, 1], [1, 1]] },
    { name: '折角J', cells: [[0, -1], [0, 0], [0, 1], [-1, 1]] },
    { name: '丁字', cells: [[-1, 0], [0, 0], [1, 0], [0, 1]] },
    { name: '曲S', cells: [[-1, 0], [0, 0], [0, 1], [1, 1]] },
    { name: '曲Z', cells: [[1, 0], [0, 0], [0, 1], [-1, 1]] },
    { name: '巨岩', cells: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] }
  ];

  export const CFG = {
    COLS: 52,            // 网格列数（沙粒粒度）
    ROWS: 84,            // 网格行数
    CELL: 8,             // 每颗沙粒渲染尺寸（逻辑像素）
    PAD: 18,             // 画布内边距（留给光晕与飞溅粒子）
    COLORS: COLORS,
    SHAPES: SHAPES,

    GRAVITY_START_MS: 130,   // 初始下落节奏（每行毫秒）
    GRAVITY_MIN_MS: 48,      // 最快下落节奏
    GRAVITY_STEP_MS: 10,     // 每升一级加快的毫秒数
    CLEARS_PER_LEVEL: 4,     // 每级需要的消除次数

    SOFT_DROP_MS: 26,        // 按住加速下坠的节奏
    DANGER_ROWS: 6,          // 顶端警戒区行数
    COMBO_WINDOW_MS: 6000,   // 连锁判定窗口
    SCORE_PER_GRAIN: 12,     // 每颗沙粒基础分
    CLEAR_FLASH_MS: 340,     // 消除闪光时长
    SPAWN_WAIT_MS: 800,      // 出生点被闪光颗粒暂时堵住时的宽限

    /* ---- 第 2 轮：横贯判定（修正「触底即消」） ----
     * 参考 Sandtrix / Setris 正统规则：同色沙粒连成一条从左墙到右墙的
     * 通路才消除；不是「碰到底部发光线就消」。 */
    CLEAR_MIN_GRAINS: 8,     // 横贯带最小颗粒数（防擦边 2~3 粒误判）
    CLEAR_DIAGONAL: true,    // 是否允许斜角相邻（Sandtrix 中文维基口径）
    CLEAR_CHECK_MS: 120,     // 判定节流间隔
    CLEAR_STABLE_FRAMES: 3,  // 沙堆连续静止帧数，避免流动中误判
    COMBO_EXTEND_MS: 900,    // 每次连消额外延长的窗口（原版「每次加连都延长时限」）
    SHOW_GHOST: true,        // 落点阴影

    /* ---- 第 3 轮：体验增强（不触碰横贯判定） ---- */
    USE_7BAG: true,          // 7-bag 形状袋，避免长时间不出某形状（可切回纯随机）
    KEY_DAS_MS: 150,         // 按住左右键后，开始连发的延迟（Delayed Auto Shift）
    KEY_ARR_MS: 45,          // 连发间隔（Auto Repeat Rate）
    HOLD_ENABLED: true,      // 暂存一块（C / Shift）
    NEAR_SPAN_COLS: 6,       // 距横贯还剩几列时进入「临界」脉冲提示
    MILESTONE_FIRST_SPAN: true,   // 里程碑 toast 总开关
    REDUCED_MOTION: false,   // 强制减弱动效（也可跟随系统 prefers-reduced-motion）

    /* ---- 第 4 轮：流沙物理（平滑斜状沙堆 / 45° 休止角） ----
     * 规则来源（无现成源码，算法本仓自写）：
     *  · Sandtrix 中文维基：「流沙稳定时的最大坡度为 45°」
     *  · Sandtrix 灰机维基：「方块锁定后，悬空部分垂直落下，着地部分流沙下散；
     *    下散部分存在峭差时，沙粒会从理论最低点向上逆流」
     *  · 休止角（angle of repose）：坡度过临界即崩塌，直到下滑力与摩擦平衡；
     *    在方格网格里 45° 等价于「相邻列高差 ≤ 1」。
     *  · 沙堆模型（BTW）：局部高度差超阈值就向更低邻格迁移，自组织到临界坡。 */
    SAND_MODE: 'repose',     // 'repose' 新物理 | 'classic' 旧随机三方向（A/B 对照）
    SAND_REPOSE: 1,          // 相邻列允许最大高差（1 = 离散网格 45° 休止角）
    SAND_SUBSTEPS: 2,        // 每帧松弛子步数（沙更快停稳）
    SAND_SLIDE_MAX: 4,       // 单子步沿斜面最多连续滑落格数
    SAND_DEPTH_MAX: 12,      // 斜下低洼探测深度上限
    SAND_BACKFILL: true,     // 峭差回填：高列顶粒削向低列谷（理论最低点向上逆流）
    SAND_SHOW_PROFILE: true  // 侧栏剖面图 / HUD 坡度诊断
  };
