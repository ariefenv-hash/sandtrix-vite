/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/grid.js */
import { CFG } from './config.js';
/* ============================================================
 * 沙粒网格 - 元胞自动机式流沙模拟
 * 第 4 轮重写物理：悬空垂直落 / 着地朝低谷下散 / 沿 45° 斜面连续滚落 /
 * 峭差回填，确定性 + 多子步，稳定后形成平滑斜状沙堆（相邻列高差 ≤ 休止角）。
 * 第 5 轮叠加：斜滑防穿墙、可选随机行序、消除两阶段动画计时。
 * 消除检测（第 2 轮，零改动）：同色沙粒横贯左右墙才整簇消散，不再触底即消。
 * ============================================================ */

  var COLS = CFG.COLS;
  var ROWS = CFG.ROWS;

  function create() {
    return {
      color: new Uint8Array(COLS * ROWS),     // 0 = 空，1..N = 颜色编号
      shade: new Uint8Array(COLS * ROWS),     // 明度扰动，制造颗粒质感
      clearing: new Uint8Array(COLS * ROWS),  // 正在闪光消除，冻结不动
      clearTimers: [],                        // [{cells:[idx], t}]
      scanFlip: false                         // 逐帧翻转扫描方向，消除左右漂移偏好
    };
  }

  function randomShade() { return (Math.random() * 255) | 0; }

  function moveGrain(g, from, to) {
    g.color[to] = g.color[from];
    g.shade[to] = g.shade[from];
    g.color[from] = 0;
    g.shade[from] = 0;
  }

  /* ============================================================
   * 第 4 轮：流沙物理重写（平滑斜状沙堆 / 45° 休止角）
   *
   * 旧实现（仍保留为 classic 模式做 A/B 对照）：每粒每帧随机选左右斜下，
   * 只要斜下为空就滑一格。问题：
   *   ① Math.random() 每帧每粒抖动 → 左右不对称、坡面毛糙、结果不可复现；
   *   ② 只判「斜下那一格」，没有「朝更低的谷」概念，收敛极慢；
   *   ③ 斜下被占就完全静止，峭壁 / 凹陷会卡住，没有「峭差逆流」；
   *   ④ 单帧单步，沙很久才停稳，横贯判定要一直等 stableFrames。
   *
   * 规则来源（联网检索，无现成源码，算法本仓自写）：
   *   · Sandtrix 中文维基：「流沙稳定时的最大坡度为 45°」
   *     → 方格网格里 45° 等价于「相邻列高差 ≤ 1」。
   *   · Sandtrix 灰机维基：「方块锁定后，悬空部分垂直落下，着地部分流沙下散；
   *     下散部分存在峭差时，沙粒会从理论最低点向上逆流」。
   *   · 休止角 / angle of repose：坡度过临界即崩塌，直到下滑力与摩擦平衡；
   *     干沙约 30~35°，离散网格取 45° 一格一列的自然上限。
   *   · BTW 沙堆模型：局部高度差超阈值就向更低邻格迁移，自组织到临界坡。
   *
   * 新实现四段：
   *   1) 悬空部分垂直落下（正下方为空优先，不斜滑）；
   *   2) 着地部分朝「更低的谷」下散：比较左右斜下可落深度，确定性选深侧，
   *      等深时用逐子步翻转的 scanFlip 打破对称 → 堆形平滑且可复现；
   *   3) 沿 45° 斜面连续滚落（单子步最多 SAND_SLIDE_MAX 格），快速摊平；
   *   4) 峭差回填 pass：相邻列高差 > SAND_REPOSE 时，把高列顶粒削向低列谷，
   *      即「从理论最低点向上逆流」的离散实现，兜底削平残余峭壁。
   * 每帧跑 SAND_SUBSTEPS 个子步；relax 仍返回本帧移动步数供稳定帧判定。
   *
   * 注意：本段只动物理；下方第 2 轮的 analyze() 横贯判定零改动。
   * ============================================================ */

  // 从 rFrom 行起，沿某列向下连续空格数（探测低洼深度，上限 SAND_DEPTH_MAX）
  function fallDepth(g, c, rFrom, max) {
    var d = 0, r = rFrom;
    while (r < ROWS && d < max) {
      if (g.color[r * COLS + c] !== 0) break;
      d++; r++;
    }
    return d;
  }

  // 某侧「斜下格 + 其下方」共能落多深；0 表示该侧斜下被占、不可滑
  function sideDepth(g, c, r, dir) {
    var nc = c + dir;
    if (nc < 0 || nc >= COLS) return 0;
    if (!sideFree(g, c, r, dir)) return 0;
    var rr = r + 1;
    if (g.color[rr * COLS + nc] !== 0 || g.clearing[rr * COLS + nc]) return 0;
    return 1 + fallDepth(g, nc, rr + 1, CFG.SAND_DEPTH_MAX - 1);
  }

  /* 第 5 轮：斜滑前要求「同行侧格」也为空，防止沙粒穿过竖直沙壁。
     来源：ask-tao/sand-tetris-h5 的 src/core/Board.ts（canGoRight 额外检查 getCell(x+1,y)===""） */
  function sideFree(g, c, r, dir) {
    var nc = c + dir;
    if (nc < 0 || nc >= COLS) return false;
    return !CFG.SAND_NO_TUNNEL || g.color[r * COLS + nc] === 0;
  }

  function recomputeColumn(g, top, heights, c) {
    top[c] = ROWS;
    for (var r = 0; r < ROWS; r++) {
      if (g.color[r * COLS + c] !== 0) { top[c] = r; break; }
    }
    heights[c] = ROWS - top[c];
  }

  function columnTop(g, top, heights) {
    for (var c = 0; c < COLS; c++) recomputeColumn(g, top, heights, c);
  }

  /**
   * 峭差回填：相邻列高度差超过休止角时，把较高列顶的一粒沙搬到较低列顶上。
   * 每子步限量搬运，避免整堆瞬移；scanFlip 交替扫描顺序保证左右公平。
   */
  function reposePass(g) {
    var top = new Int16Array(COLS), heights = new Int16Array(COLS);
    columnTop(g, top, heights);
    var moves = 0;
    var limit = 3;
    var start = g.scanFlip ? 0 : COLS - 1;
    var step = g.scanFlip ? 1 : -1;
    var dirFirst = g.scanFlip ? -1 : 1;
    for (var n = 0, c = start; n < COLS && moves < limit; n++, c += step) {
      for (var k = 0; k < 2; k++) {
        var dir = k === 0 ? dirFirst : -dirFirst;
        var nb = c + dir;
        if (nb < 0 || nb >= COLS) continue;
        if (heights[c] - heights[nb] <= CFG.SAND_REPOSE) continue;
        if (top[c] >= ROWS) continue;
        var from = top[c] * COLS + c;
        if (g.clearing[from]) continue;
        var toRow = top[nb] - 1;
        if (toRow < 0) continue;
        var to = toRow * COLS + nb;
        if (g.color[to] !== 0 || g.clearing[to]) continue;
        moveGrain(g, from, to);
        recomputeColumn(g, top, heights, c);
        recomputeColumn(g, top, heights, nb);
        moves++;
        break;
      }
    }
    return moves;
  }

  // 单颗沙粒的一步尝试（返回本粒移动步数，0 = 静止）
  function tryGrain(g, c, r) {
    var i = r * COLS + c;
    if (g.color[i] === 0 || g.clearing[i]) return 0;
    if (r >= ROWS - 1) return 0;                // 底行静置
    var below = i + COLS;

    // 1) 悬空部分：垂直落下，优先于任何斜滑
    if (g.color[below] === 0) { moveGrain(g, i, below); return 1; }

    // classic 模式：完整保留第 1~3 轮的旧随机三方向规则，供 A/B 对照
    if (CFG.SAND_MODE === 'classic') {
      var rnd = Math.random() < 0.5 ? -1 : 1;
      var d1 = below + rnd, d2 = below - rnd;
      if (c + rnd >= 0 && c + rnd < COLS && g.color[d1] === 0 && sideFree(g, c, r, rnd)) { moveGrain(g, i, d1); return 1; }
      if (c - rnd >= 0 && c - rnd < COLS && g.color[d2] === 0 && sideFree(g, c, r, -rnd)) { moveGrain(g, i, d2); return 1; }
      return 0;
    }

    // 2) 着地部分：比较左右斜下可落深度，朝更低的谷下散
    var dl = sideDepth(g, c, r, -1);
    var dr = sideDepth(g, c, r, 1);
    if (dl === 0 && dr === 0) return 0;          // 两侧都被占 → 局部稳定
    var dir;
    if (dl > dr) dir = -1;
    else if (dr > dl) dir = 1;
    else dir = g.scanFlip ? -1 : 1;              // 等深时逐子步交替，左右对称

    // 3) 沿 45° 斜面连续滚落，单子步最多 SAND_SLIDE_MAX 格
    var cc = c, rr = r, steps = 0;
    var slideMax = Math.max(1, CFG.SAND_SLIDE_MAX | 0);
    while (steps < slideMax) {
      var nc = cc + dir;
      if (nc < 0 || nc >= COLS) break;
      if (!sideFree(g, cc, rr, dir)) break;      // 第 5 轮：防穿墙
      var to = (rr + 1) * COLS + nc;
      if (g.color[to] !== 0 || g.clearing[to]) break;
      moveGrain(g, rr * COLS + cc, to);
      cc = nc; rr += 1; steps++;
    }
    return steps;
  }

  /* 第 5 轮：每行随机列扫描顺序（sandtris.org「grains in each row are handled in a
     shuffled order every frame」、kkjusdoit/SandBlastCopy2026 的「每行随机列顺序」）。
     预生成 8 组洗牌序按行轮换，避免每行都洗一次的高开销；默认关闭以保持 R4 确定性。 */
  function makeOrders() {
    var orders = [];
    for (var q = 0; q < 8; q++) {
      var a = new Int16Array(COLS), i, j, k, t;
      for (i = 0; i < COLS; i++) a[i] = i;
      for (j = COLS - 1; j > 0; j--) { k = (Math.random() * (j + 1)) | 0; t = a[j]; a[j] = a[k]; a[k] = t; }
      orders.push(a);
    }
    return orders;
  }

  // 每帧执行：全场松弛（多子步 + 可选峭差回填 + 可选随机行序）
  function relax(g) {
    var moved = 0;
    var sub = CFG.SAND_MODE === 'classic' ? 1 : Math.max(1, CFG.SAND_SUBSTEPS | 0);
    for (var s = 0; s < sub; s++) {
      g.scanFlip = !g.scanFlip;
      var orders = CFG.SAND_ROW_SHUFFLE ? makeOrders() : null;
      var r, c, n;
      for (r = ROWS - 1; r >= 0; r--) {
        if (orders) {
          var ord = orders[(r + s) % 8];
          for (n = 0; n < COLS; n++) moved += tryGrain(g, ord[n], r);
        } else if (g.scanFlip) {
          for (c = 0; c < COLS; c++) moved += tryGrain(g, c, r);
        } else {
          for (c = COLS - 1; c >= 0; c--) moved += tryGrain(g, c, r);
        }
      }
      if (CFG.SAND_MODE === 'repose' && CFG.SAND_BACKFILL) moved += reposePass(g);
    }
    return moved;
  }

  /**
   * 第 4 轮新增：沙堆剖面诊断。供 HUD / 侧栏剖面图 / 浏览器实证使用。
   * heights[c] = 该列沙堆高度；maxStep = 相邻列最大高差（≤ repose 即 45° 平滑）；
   * holes = 被沙覆盖的空洞；floating = 悬空沙粒；stable = 坡面达标且无洞无悬空。
   */
  function profile(g) {
    var top = new Int16Array(COLS), heights = new Int16Array(COLS);
    columnTop(g, top, heights);
    var maxStep = 0, sumStep = 0, span = 0, total = 0, holes = 0, floating = 0;
    for (var c = 0; c < COLS; c++) {
      if (heights[c] > 0) span++;
      if (c < COLS - 1) {
        var d = Math.abs(heights[c] - heights[c + 1]);
        if (d > maxStep) maxStep = d;
        sumStep += d;
      }
      for (var r = 0; r < ROWS; r++) {
        var i = r * COLS + c;
        if (g.color[i] !== 0) {
          total++;
          if (r < ROWS - 1 && g.color[i + COLS] === 0 && !g.clearing[i]) floating++;
        } else if (r > top[c] && r < ROWS) {
          holes++;
        }
      }
    }
    return {
      heights: Array.prototype.slice.call(heights),
      topRow: Array.prototype.slice.call(top),
      maxStep: maxStep,
      avgStep: +(sumStep / (COLS - 1)).toFixed(2),
      span: span,
      total: total,
      holes: holes,
      floating: floating,
      repose: CFG.SAND_REPOSE,
      stable: maxStep <= CFG.SAND_REPOSE && floating === 0 && holes === 0
    };
  }

  /* ============================================================
   * 第 2 轮：横贯判定
   * 旧实现 findBottomClusters() 从底行出发、触底即整簇消除——在流沙场里
   * 每块落地都会铺到底行并触底，等价于「落地即消」，玩法崩坏。
   * 正统 Sandtrix / Setris 规则：同色沙粒形成一条从左墙连到右墙的通路
   * （可斜角相邻、可起伏）才消除；整簇消散，上方沙粒随后倾泻。
   * ============================================================ */

  var NEIGHBORS_4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var NEIGHBORS_8 = [[-1, 0], [1, 0], [0, -1], [0, 1],
                     [-1, -1], [1, -1], [-1, 1], [1, 1]];

  function scanCluster(g, start, col, seen, diagonal) {
    var nb = diagonal ? NEIGHBORS_8 : NEIGHBORS_4;
    var stack = [start];
    var cells = [];
    var minC = COLS, maxC = -1, minR = ROWS, maxR = -1;
    seen[start] = 1;
    while (stack.length) {
      var i = stack.pop();
      cells.push(i);
      var r = (i / COLS) | 0;
      var c = i - r * COLS;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      for (var k = 0; k < nb.length; k++) {
        var nc = c + nb[k][0], nr = r + nb[k][1];
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        var ni = nr * COLS + nc;
        if (seen[ni] || g.color[ni] !== col || g.clearing[ni]) continue;
        seen[ni] = 1;
        stack.push(ni);
      }
    }
    return { cells: cells, minC: minC, maxC: maxC, minR: minR, maxR: maxR, colorIdx: col };
  }

  /**
   * 一次扫描同时给出：达标簇 + 最接近横贯的进度（供 HUD / 光带可视化）。
   * 只从左墙（c=0）起搜：横贯带必然接触左墙，这既省算力也符合规则语义。
   */
  function analyze(g, opts) {
    opts = opts || {};
    var minSize = opts.minSize == null ? 8 : opts.minSize;
    var diagonal = opts.diagonal !== false;
    var seen = new Uint8Array(COLS * ROWS);
    var clusters = [];
    var best = null;
    for (var r = 0; r < ROWS; r++) {
      var start = r * COLS;
      var col = g.color[start];
      if (col === 0 || seen[start] || g.clearing[start]) continue;
      var cl = scanCluster(g, start, col, seen, diagonal);
      var pct = (cl.maxC + 1) / COLS;
      if (!best || pct > best.pct || (pct === best.pct && cl.cells.length > best.size)) {
        best = { pct: pct, size: cl.cells.length, colorIdx: col, maxC: cl.maxC, minSize: minSize };
      }
      if (cl.maxC >= COLS - 1 && cl.cells.length >= minSize) clusters.push(cl);
    }
    return {
      clusters: clusters,
      progress: best || { pct: 0, size: 0, colorIdx: 0, maxC: -1, minSize: minSize }
    };
  }

  // 开始消除：颗粒进入闪光冻结态，计时结束后真正清空
  function startClear(g, cells, flashMs) {
    for (var k = 0; k < cells.length; k++) g.clearing[cells[k]] = 1;
    // 第 5 轮：total 供 renderer 区分「白闪 → 淡出」两阶段（ask-tao Config.ts）
    g.clearTimers.push({ cells: cells, t: flashMs, total: flashMs });
  }

  function updateClears(g, dtMs) {
    for (var k = g.clearTimers.length - 1; k >= 0; k--) {
      var t = g.clearTimers[k];
      t.t -= dtMs;
      if (t.t <= 0) {
        for (var j = 0; j < t.cells.length; j++) {
          var i = t.cells[j];
          g.color[i] = 0;
          g.shade[i] = 0;
          g.clearing[i] = 0;
        }
        g.clearTimers.splice(k, 1);
      }
    }
  }

  export const Grid = {
    create: create,
    relax: relax,
    profile: profile,
    analyze: analyze,
    startClear: startClear,
    updateClears: updateClears,
    randomShade: randomShade,
    COLS: COLS,
    ROWS: ROWS
  };
