/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/grid.js */
import { CFG } from './config.js';
/* ============================================================
 * 沙粒网格 - 元胞自动机式流沙模拟
 * 一帧一次松驰：自底向上扫描，每颗沙粒至多移动一格（垂直下落 /
 * 随机方向对角滑落），天然形成约 45° 沙堆安息角。
 * 消除检测：从底行出发对同色沙粒做四连通搜索，触底即整簇消散。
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
    if (g.color[i] === 0 || g.clearing[i]) return;
    if (r >= ROWS - 1) return;                 // 底行静置
    var below = i + COLS;
    if (g.color[below] === 0) { moveGrain(g, i, below); return; }
    var dir = Math.random() < 0.5 ? -1 : 1;    // 每帧随机优先方向
    var d1 = below + dir;
    var d2 = below - dir;
    if (c + dir >= 0 && c + dir < COLS && g.color[d1] === 0) { moveGrain(g, i, d1); return; }
    if (c - dir >= 0 && c - dir < COLS && g.color[d2] === 0) { moveGrain(g, i, d2); }
  }

  // 每帧执行：全场松驰
  function relax(g) {
    g.scanFlip = !g.scanFlip;
    var r, c;
    for (r = ROWS - 1; r >= 0; r--) {
      if (g.scanFlip) {
        for (c = 0; c < COLS; c++) tryGrain(g, c, r);
      } else {
        for (c = COLS - 1; c >= 0; c--) tryGrain(g, c, r);
      }
    }
  }

  function pushNeighbor(g, seen, stack, i, col) {
    if (!seen[i] && g.color[i] === col && !g.clearing[i]) {
      seen[i] = 1;
      stack.push(i);
    }
  }

  // 只从底行出发搜索：返回所有「触底的同色连通簇」
  function findBottomClusters(g) {
    var seen = new Uint8Array(COLS * ROWS);
    var clusters = [];
    var stack = [];
    for (var c = 0; c < COLS; c++) {
      var start = (ROWS - 1) * COLS + c;
      var col = g.color[start];
      if (col === 0 || seen[start] || g.clearing[start]) continue;
      stack.length = 0;
      stack.push(start);
      seen[start] = 1;
      var cells = [];
      while (stack.length) {
        var i = stack.pop();
        cells.push(i);
        var r = (i / COLS) | 0;
        var cc = i - r * COLS;
        if (cc > 0) pushNeighbor(g, seen, stack, i - 1, col);
        if (cc < COLS - 1) pushNeighbor(g, seen, stack, i + 1, col);
        if (r > 0) pushNeighbor(g, seen, stack, i - COLS, col);
        if (r < ROWS - 1) pushNeighbor(g, seen, stack, i + COLS, col);
      }
      if (cells.length) clusters.push(cells);
    }
    return clusters;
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
    findBottomClusters: findBottomClusters,
    startClear: startClear,
    updateClears: updateClears,
    randomShade: randomShade,
    COLS: COLS,
    ROWS: ROWS
  };
