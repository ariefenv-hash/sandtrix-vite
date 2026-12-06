/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/piece.js */
import { CFG } from './config.js';
import { Grid } from './grid.js';
/* ============================================================
 * 沙块 - 下落中的刚体颗粒组
 * 下落途中保持形状，落地瞬间「融化」为普通沙粒，交给流沙模拟接管。
 * ============================================================ */

  var COLS = CFG.COLS;
  var ROWS = CFG.ROWS;

  // 一组偏移放在 (col, row) 是否合法：不可越界、不可与已有沙粒重叠
  function canPlace(grid, offsets, col, row) {
    for (var k = 0; k < offsets.length; k++) {
      var c = col + offsets[k][0];
      var r = row + offsets[k][1];
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
      if (grid.color[r * COLS + c] !== 0) return false;
    }
    return true;
  }

  function cellsOf(p) {
    var out = [];
    for (var k = 0; k < p.cells.length; k++) {
      out.push({ c: p.col + p.cells[k][0], r: p.row + p.cells[k][1] });
    }
    return out;
  }

  // 生成新沙块：随机颜色 + 随机形状，出生在顶部并保证全部颗粒在网格内
  function spawn(grid, colorIdx, shapeIdx) {
    var shape = CFG.SHAPES[shapeIdx];
    var minDx = 0, maxDx = 0, minDy = 0;
    var k, dx, dy;
    for (k = 0; k < shape.cells.length; k++) {
      dx = shape.cells[k][0];
      dy = shape.cells[k][1];
      if (dx < minDx) minDx = dx;
      if (dx > maxDx) maxDx = dx;
      if (dy < minDy) minDy = dy;
    }
    var span = maxDx - minDx;
    var col = -minDx + Math.floor(Math.random() * Math.max(1, COLS - span));
    var row = 2 - minDy;   // 最高颗粒对齐到第 2 行
    var p = {
      colorIdx: colorIdx,
      cells: shape.cells.map(function (xy) { return [xy[0], xy[1]]; }),
      shade: new Uint8Array(shape.cells.length),
      row: row,
      col: col,
      name: shape.name
    };
    for (k = 0; k < p.shade.length; k++) p.shade[k] = Grid.randomShade();
    if (!canPlace(grid, p.cells, p.col, p.row)) return null;   // 出生点被堵
    return p;
  }

  // 顺时针旋转 90°，带墙壁踢墙（左右最多 2 格）
  function tryRotate(grid, p) {
    var cand = p.cells.map(function (xy) { return [-xy[1], xy[0]]; });
    var shifts = [[0], [-1, 1], [-2, 2]];
    for (var s = 0; s < shifts.length; s++) {
      for (var j = 0; j < shifts[s].length; j++) {
        var nc = p.col + shifts[s][j];
        if (canPlace(grid, cand, nc, p.row)) {
          p.cells = cand;
          p.col = nc;
          return true;
        }
      }
    }
    return false;
  }

  export const Piece = {
    spawn: spawn,
    canPlace: canPlace,
    cellsOf: cellsOf,
    tryRotate: tryRotate
  };
