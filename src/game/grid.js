/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/grid.js */
import { CFG } from './config.js';
/* ============================================================
 * 沙粒网格 - 元胞自动机式流沙模拟
 * 一帧一次松驰：自底向上扫描，每颗沙粒至多移动一格（垂直下落 /
 * 随机方向对角滑落），天然形成约 45° 沙堆安息角。
 * 消除检测（第 2 轮）：同色沙粒横贯左右墙才整簇消散，不再触底即消。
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

  // 单颗沙粒的一步尝试
  function tryGrain(g, c, r) {
    var i = r * COLS + c;
    if (g.color[i] === 0 || g.clearing[i]) return 0;
    if (r >= ROWS - 1) return 0;                // 底行静置
    var below = i + COLS;
    if (g.color[below] === 0) { moveGrain(g, i, below); return 1; }
    var dir = Math.random() < 0.5 ? -1 : 1;    // 每帧随机优先方向
    var d1 = below + dir;
    var d2 = below - dir;
    if (c + dir >= 0 && c + dir < COLS && g.color[d1] === 0) { moveGrain(g, i, d1); return 1; }
    if (c - dir >= 0 && c - dir < COLS && g.color[d2] === 0) { moveGrain(g, i, d2); return 1; }
    return 0;
  }

  // 每帧执行：全场松驰
  function relax(g) {
    g.scanFlip = !g.scanFlip;
    var r, c, moved = 0;
    for (r = ROWS - 1; r >= 0; r--) {
      if (g.scanFlip) {
        for (c = 0; c < COLS; c++) moved += tryGrain(g, c, r);
      } else {
        for (c = COLS - 1; c >= 0; c--) moved += tryGrain(g, c, r);
      }
    }
    return moved;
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
    g.clearTimers.push({ cells: cells, t: flashMs });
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
    analyze: analyze,
    startClear: startClear,
    updateClears: updateClears,
    randomShade: randomShade,
    COLS: COLS,
    ROWS: ROWS
  };
