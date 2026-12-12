/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/renderer.js */
import { CFG } from './config.js';
import { Piece } from './piece.js';
/* ============================================================
 * 渲染器 - 离屏 1:1 像素画布 + 放大绘制，保证沙粒锐利且性能极佳
 * 每帧将整个网格写入 ImageData（含明度扰动、消除闪光、落点阴影），
 * 沙块颗粒也直接写入同一 ImageData，视觉与真实沙粒完全一致。
 * ============================================================ */
  var COLS = CFG.COLS;
  var ROWS = CFG.ROWS;
  var CELL = CFG.CELL;
  var PAD = CFG.PAD;
  var W = COLS * CELL + PAD * 2;
  var H = ROWS * CELL + PAD * 2;

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function create(canvas) {
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var off = document.createElement('canvas');
    off.width = COLS;
    off.height = ROWS;
    var octx = off.getContext('2d');
    var img = octx.createImageData(COLS, ROWS);
    return { canvas: canvas, ctx: ctx, off: off, octx: octx, img: img, W: W, H: H, PAD: PAD, COLS: COLS, ROWS: ROWS, CELL: CELL };
  }

  function render(R, grid, piece, extras) {
    var d = R.img.data;
    var colors = CFG.COLORS;
    var n = R.COLS * R.ROWS;
    var k, p;
    /* 第 5 轮：消除动画两阶段（白闪 100ms → 淡出 200ms）
       来源 ask-tao/sand-tetris-h5 的 CLEAR_ANIMATION_WHITE_DURATION / FADE_DURATION */
    var ct = grid.clearTimers.length ? grid.clearTimers[grid.clearTimers.length - 1] : null;
    var cElapsed = ct ? ct.total - ct.t : 0;
    var clearPhase = cElapsed >= CFG.CLEAR_ANIM_WHITE_MS ? 1 : 0;
    var fadeT = ct ? Math.min(1, Math.max(0, (cElapsed - CFG.CLEAR_ANIM_WHITE_MS) /
      Math.max(1, ct.total - CFG.CLEAR_ANIM_WHITE_MS))) : 0;

    // 1) 网格像素
    for (k = 0; k < n; k++) {
      p = k * 4;
      var ci = grid.color[k];
      if (ci === 0) { d[p + 3] = 0; continue; }
      var base = colors[ci - 1].rgb;
      var rC, gC, bC;
      var alpha = 255;
      if (grid.clearing[k]) {
        if (clearPhase === 0) {
          var fl = 0.86 + 0.14 * Math.sin(extras.time * 0.05);
          rC = base[0] + (255 - base[0]) * fl;
          gC = base[1] + (255 - base[1]) * fl;
          bC = base[2] + (255 - base[2]) * fl;
        } else {
          var lumF = 0.66 + (grid.shade[k] / 255) * 0.52;
          rC = 255 + (base[0] * lumF - 255) * fadeT;
          gC = 255 + (base[1] * lumF - 255) * fadeT;
          bC = 255 + (base[2] * lumF - 255) * fadeT;
          alpha = Math.round(255 - 175 * fadeT);
        }
      } else {
        var lum = 0.66 + (grid.shade[k] / 255) * 0.52;
        rC = base[0] * lum;
        gC = base[1] * lum;
        bC = base[2] * lum;
      }
      d[p] = rC; d[p + 1] = gC; d[p + 2] = bC; d[p + 3] = alpha;
    }

    // 2a) 落点阴影：把当前沙块能落到的最终位置以半透明同色画出来
    //     （参考 Sandtris 的 aiming shade，方便把同色沙带对齐到左右墙）
    if (piece && extras.showGhost !== false) {
      var ghostRow = piece.row;
      while (Piece.canPlace(grid, piece.cells, piece.col, ghostRow + 1)) ghostRow++;
      if (ghostRow !== piece.row) {
        var gbase = colors[piece.colorIdx].rgb;
        for (var q = 0; q < piece.cells.length; q++) {
          var gc = piece.col + piece.cells[q][0];
          var gr = ghostRow + piece.cells[q][1];
          if (gc < 0 || gc >= R.COLS || gr < 0 || gr >= R.ROWS) continue;
          var gi = (gr * R.COLS + gc) * 4;
          d[gi] = gbase[0] * 0.55;
          d[gi + 1] = gbase[1] * 0.55;
          d[gi + 2] = gbase[2] * 0.55;
          d[gi + 3] = 92;
        }
      }
    }

    // 2b) 下落中的沙块直接写入像素（带同样的颗粒质感）
    if (piece) {
      var pbase = colors[piece.colorIdx].rgb;
      for (var j = 0; j < piece.cells.length; j++) {
        var c = piece.col + piece.cells[j][0];
        var r = piece.row + piece.cells[j][1];
        if (c < 0 || c >= R.COLS || r < 0 || r >= R.ROWS) continue;
        var lum2 = 0.66 + (piece.shade[j] / 255) * 0.52;
        var pi = (r * R.COLS + c) * 4;
        d[pi] = pbase[0] * lum2;
        d[pi + 1] = pbase[1] * lum2;
        d[pi + 2] = pbase[2] * lum2;
        d[pi + 3] = 255;
      }
    }

    R.octx.putImageData(R.img, 0, 0);

    // 3) 主画布
    var ctx = R.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, R.W, R.H);
    if (extras.shake > 0.3) {
      ctx.translate((Math.random() * 2 - 1) * extras.shake, (Math.random() * 2 - 1) * extras.shake);
    }

    // 板面底板 + 光晕描边
    var bx = R.PAD - 6, by = R.PAD - 6;
    var bw = R.COLS * R.CELL + 12, bh = R.ROWS * R.CELL + 12;
    ctx.save();
    ctx.shadowColor = 'rgba(86, 148, 255, 0.35)';
    ctx.shadowBlur = 22;
    roundRectPath(ctx, bx, by, bw, bh, 14);
    ctx.fillStyle = 'rgba(12, 17, 32, 0.96)';
    ctx.fill();
    ctx.restore();
    roundRectPath(ctx, bx, by, bw, bh, 14);
    ctx.strokeStyle = 'rgba(120, 165, 255, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 沙粒
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(R.off, R.PAD, R.PAD, R.COLS * R.CELL, R.ROWS * R.CELL);

    // 底部「横贯进度」光带：暗槽 + 最宽同色左墙簇的跨度填充
    // 旧版这里是「触底发光线」，配合错误判定等于落地即消；第 2 轮改为进度提示。
    var prog = extras.progress || { pct: 0, colorIdx: 0, size: 0, minSize: 8 };
    var gy = R.PAD + R.ROWS * R.CELL;
    var bw = R.COLS * R.CELL;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fillRect(R.PAD, gy - 8, bw, 8);
    if (prog.pct > 0) {
      var pIdx = (prog.colorIdx || 1) - 1;
      var pc = colors[pIdx] ? colors[pIdx].rgb : [120, 165, 255];
      var near = !!extras.nearSpan && !extras.reducedMotion;
      var pulse = near ? 0.72 + 0.28 * Math.sin(extras.time * 0.018) : 1;
      var pGrad = ctx.createLinearGradient(R.PAD, 0, R.PAD + bw, 0);
      pGrad.addColorStop(0, 'rgba(' + pc[0] + ',' + pc[1] + ',' + pc[2] + ',' + (0.95 * pulse).toFixed(3) + ')');
      pGrad.addColorStop(1, 'rgba(' + pc[0] + ',' + pc[1] + ',' + pc[2] + ',' + (0.42 * pulse).toFixed(3) + ')');
      ctx.fillStyle = pGrad;
      ctx.fillRect(R.PAD, gy - 8, bw * Math.min(1, prog.pct), 8);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * pulse).toFixed(3) + ')';
      ctx.fillRect(Math.max(R.PAD, R.PAD + bw * Math.min(1, prog.pct) - 2), gy - 10, 2, 12);
      if (near) {                       // 差几列就横贯时，末端光柱加粗提示
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 * pulse).toFixed(3) + ')';
        ctx.fillRect(R.PAD + bw * Math.min(1, prog.pct), gy - 9, 3, 10);
      }
    }

    // 左右墙标记：横贯带必须接通的两端；达标 / 临界时高亮
    var nearWall = !!extras.nearSpan && !extras.reducedMotion;
    var wallPulse = nearWall ? 0.55 + 0.45 * Math.abs(Math.sin(extras.time * 0.012)) : 0.38;
    var wallAlpha = prog.pct >= 1 ? 'rgba(255,255,255,0.95)'
      : 'rgba(120,165,255,' + wallPulse.toFixed(3) + ')';
    ctx.fillStyle = wallAlpha;
    ctx.fillRect(R.PAD - 6, R.PAD, 3, R.ROWS * R.CELL);
    ctx.fillRect(R.PAD + bw + 3, R.PAD, 3, R.ROWS * R.CELL);

    // 顶部警戒线
    var dy = R.PAD + CFG.DANGER_ROWS * R.CELL;
    var dAlpha = 0.18 + Math.min(0.65, extras.dangerRatio) * (0.62 + 0.25 * Math.sin(extras.time * 0.008));
    ctx.strokeStyle = 'rgba(255, 92, 110, ' + dAlpha.toFixed(3) + ')';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(R.PAD, dy);
    ctx.lineTo(R.PAD + R.COLS * R.CELL, dy);
    ctx.stroke();
    ctx.setLineDash([]);

    // 第 3 轮：沙堆逼近警戒区时，顶部叠一层红色晕影（减弱动效时只留静态淡光）
    var dr = extras.dangerRatio || 0;
    if (dr > 0.55) {
      var intensity = Math.min(1, (dr - 0.55) / 0.45);
      var breathe = extras.reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(extras.time * 0.006);
      var vg = ctx.createLinearGradient(0, R.PAD, 0, R.PAD + R.ROWS * R.CELL * 0.34);
      vg.addColorStop(0, 'rgba(255,92,110,' + (0.2 * intensity * breathe).toFixed(3) + ')');
      vg.addColorStop(1, 'rgba(255,92,110,0)');
      ctx.fillStyle = vg;
      ctx.fillRect(R.PAD, R.PAD, R.COLS * R.CELL, R.ROWS * R.CELL * 0.34);
    }
  }

  export const Renderer = { create: create, render: render };
