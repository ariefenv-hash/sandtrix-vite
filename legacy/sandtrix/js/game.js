/* ============================================================
 * 游戏核心 - 状态机 / 重力节奏 / 触底消除 / 连锁计分 / 升速
 * 状态: menu(沙漏演示) -> playing -> paused / over
 * ============================================================ */
(function () {
  'use strict';

  var CFG = window.CFG;
  var COLS = CFG.COLS;
  var ROWS = CFG.ROWS;

  function randShape() { return (Math.random() * CFG.SHAPES.length) | 0; }
  function randColor() { return (Math.random() * CFG.COLORS.length) | 0; }

  function loadBest() {
    try { return parseInt(window.localStorage.getItem('sandtrix.best') || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function saveBest(v) {
    try { window.localStorage.setItem('sandtrix.best', String(v)); } catch (e) { /* 忽略 */ }
  }

  function create(hooks) {
    return {
      state: 'menu',
      grid: window.Grid.create(),
      piece: null,
      nextShape: randShape(),
      nextColor: randColor(),
      score: 0,
      best: loadBest(),
      level: 1,
      clears: 0,
      combo: 0,
      comboT: 0,
      gravAcc: 0,
      gravMs: CFG.GRAVITY_START_MS,
      clearAcc: 0,
      spawnWait: 0,
      shake: 0,
      time: 0,
      softDrop: false,
      dangerRatio: 0,
      hooks: hooks || {}
    };
  }

  function gravityFor(level) {
    return Math.max(CFG.GRAVITY_MIN_MS, CFG.GRAVITY_START_MS - (level - 1) * CFG.GRAVITY_STEP_MS);
  }

  function addShake(G, amount) {
    G.shake = Math.min(16, G.shake + amount);
  }

  function start(G) {
    G.grid = window.Grid.create();
    G.piece = null;
    G.score = 0;
    G.level = 1;
    G.clears = 0;
    G.combo = 0;
    G.comboT = 0;
    G.gravAcc = 0;
    G.gravMs = gravityFor(1);
    G.clearAcc = 0;
    G.spawnWait = 0;
    G.shake = 0;
    G.softDrop = false;
    G.nextShape = randShape();
    G.nextColor = randColor();
    window.FX.clearAll();
    spawnPiece(G);
    G.state = 'playing';
  }

  function spawnPiece(G) {
    var p = window.Piece.spawn(G.grid, G.nextColor, G.nextShape);
    if (!p) { G.piece = null; return false; }   // 出生点被闪光颗粒暂时堵住
    G.piece = p;
    G.gravAcc = 0;
    G.spawnWait = 0;
    G.nextShape = randShape();
    G.nextColor = randColor();
    if (G.hooks.onSpawn) G.hooks.onSpawn(G);
    return true;
  }

  function move(G, dx) {
    if (G.state !== 'playing' || !G.piece) return false;
    var p = G.piece;
    if (window.Piece.canPlace(G.grid, p.cells, p.col + dx, p.row)) {
      p.col += dx;
      window.AudioFX.move();
      return true;
    }
    return false;
  }

  function rotate(G) {
    if (G.state !== 'playing' || !G.piece) return false;
    if (window.Piece.tryRotate(G.grid, G.piece)) {
      window.AudioFX.rotate();
      return true;
    }
    return false;
  }

  function hardDrop(G) {
    if (G.state !== 'playing' || !G.piece) return;
    var p = G.piece;
    while (window.Piece.canPlace(G.grid, p.cells, p.col, p.row + 1)) p.row++;
    window.AudioFX.drop();
    addShake(G, 4);
    lockPiece(G);
  }

  // 沙块落地：融化为沙粒，随后交给流沙模拟
  function lockPiece(G) {
    var p = G.piece;
    var cells = window.Piece.cellsOf(p);
    var over = false;
    for (var k = 0; k < cells.length; k++) {
      var c = cells[k].c;
      var r = cells[k].r;
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
      var i = r * COLS + c;
      G.grid.color[i] = p.colorIdx + 1;
      G.grid.shade[i] = p.shade[k] || window.Grid.randomShade();
      if (r < CFG.DANGER_ROWS) over = true;   // 沙粒融入警戒区
    }
    G.piece = null;
    window.AudioFX.land();
    addShake(G, 2.5);
    checkClears(G);
    if (over) { gameOver(G); return; }
    if (!spawnPiece(G)) G.spawnWait = 0.0001;   // 进入出生宽限，update 中重试
  }

  function checkClears(G) {
    var clusters = window.Grid.findBottomClusters(G.grid);
    if (!clusters.length) return;
    var totalGain = 0;
    var CELL = CFG.CELL;

    for (var k = 0; k < clusters.length; k++) {
      var cells = clusters[k];
      G.combo += 1;
      if (G.combo > 12) G.combo = 12;
      var mult = 1 + (G.combo - 1) * 0.5;
      var gain = Math.round(cells.length * CFG.SCORE_PER_GRAIN * mult);
      totalGain += gain;
      G.comboT = CFG.COMBO_WINDOW_MS;

      var rgb = CFG.COLORS[G.grid.color[cells[0]] - 1].rgb;
      var sumX = 0, sumY = 0;
      var burstEvery = Math.max(1, Math.floor(cells.length / 140));
      var r, c, i;
      for (var j = 0; j < cells.length; j++) {
        i = cells[j];
        r = (i / COLS) | 0;
        c = i - r * COLS;
        sumX += c;
        sumY += r;
        if (j % burstEvery === 0) {
          window.FX.burstGrains((c + 0.5) * CELL, (r + 0.5) * CELL, rgb, 2, 1 + Math.min(1.4, G.combo * 0.12));
        }
      }
      window.Grid.startClear(G.grid, cells, CFG.CLEAR_FLASH_MS);

      var cx = (sumX / cells.length + 0.5) * CELL;
      var cy = (sumY / cells.length + 0.5) * CELL;
      window.FX.addText(cx, cy, '+' + gain, [255, 240, 200], 15);
      if (G.combo >= 2) {
        window.FX.addText(cx, cy - 18, '连锁 x' + G.combo, [120, 230, 255], 14);
      }
      addShake(G, Math.min(6 + cells.length * 0.05, 13));
    }

    G.score += totalGain;
    if (G.score > G.best) G.best = G.score;
    window.AudioFX.clear(G.combo);
    if (G.hooks.onCombo) G.hooks.onCombo(G.combo);

    G.clears += clusters.length;
    while (G.clears >= CFG.CLEARS_PER_LEVEL) {
      G.clears -= CFG.CLEARS_PER_LEVEL;
      G.level += 1;
      G.gravMs = gravityFor(G.level);
      window.AudioFX.levelup();
      window.FX.addText(COLS * CELL / 2, ROWS * CELL * 0.4, '提速! Lv.' + G.level, [255, 200, 120], 18);
      if (G.hooks.onLevel) G.hooks.onLevel(G);
    }
  }

  function gameOver(G) {
    G.state = 'over';
    saveBest(G.best);
    window.AudioFX.over();
    addShake(G, 9);
    if (G.hooks.onOver) G.hooks.onOver(G);
  }

  function pause(G) {
    if (G.state === 'playing') G.state = 'paused';
  }
  function resume(G) {
    if (G.state === 'paused') G.state = 'playing';
  }

  // 菜单页的「沙漏演示」：顶部撒沙、底部抽沙，循环流动
  function menuAmbience(G) {
    window.Grid.relax(G.grid);
    for (var k = 0; k < 3; k++) {
      var c = (Math.random() * COLS) | 0;
      if (G.grid.color[c] === 0) {
        G.grid.color[c] = 1 + ((Math.random() * CFG.COLORS.length) | 0);
        G.grid.shade[c] = window.Grid.randomShade();
      }
    }
    var bottom = (ROWS - 1) * COLS;
    for (var j = 0; j < 3; j++) {
      var c2 = (Math.random() * COLS) | 0;
      G.grid.color[bottom + c2] = 0;
      G.grid.shade[bottom + c2] = 0;
    }
  }

  // 每帧更新：dtMs 为毫秒
  function update(G, dtMs) {
    G.time += dtMs;
    if (G.state === 'menu') { menuAmbience(G); updateDanger(G); return; }
    if (G.state === 'over') {
      window.Grid.relax(G.grid);
      window.Grid.updateClears(G.grid, dtMs);
      updateDanger(G);
      G.shake = Math.max(0, G.shake - dtMs * 0.02);
      return;
    }
    if (G.state !== 'playing') return;

    // 连锁窗口倒计时
    if (G.combo > 0) {
      G.comboT -= dtMs;
      if (G.comboT <= 0) {
        G.combo = 0;
        if (G.hooks.onCombo) G.hooks.onCombo(0);
      }
    }

    // 沙粒物理 + 消除动画
    window.Grid.relax(G.grid);
    window.Grid.updateClears(G.grid, dtMs);

    // 消除检测节流
    G.clearAcc += dtMs;
    if (G.clearAcc >= 120) {
      G.clearAcc = 0;
      checkClears(G);
    }

    // 出生宽限重试（消除闪光堵住出生点时等待）
    if (!G.piece && G.spawnWait > 0) {
      G.spawnWait += dtMs;
      if (spawnPiece(G)) {
        // 成功恢复
      } else if (G.spawnWait > CFG.SPAWN_WAIT_MS) {
        gameOver(G);
        return;
      }
    }

    // 重力下落（软降加速 + 小额加分）
    if (G.piece) {
      G.gravAcc += dtMs;
      var interval = G.softDrop ? CFG.SOFT_DROP_MS : G.gravMs;
      while (G.gravAcc >= interval) {
        G.gravAcc -= interval;
        var p = G.piece;
        if (window.Piece.canPlace(G.grid, p.cells, p.col, p.row + 1)) {
          p.row++;
          if (G.softDrop) G.score += 1;
        } else {
          lockPiece(G);
          break;
        }
      }
    }

    G.shake = Math.max(0, G.shake - dtMs * 0.02);
    updateDanger(G);
  }

  // 估算沙堆高度占比，驱动警戒线亮度
  function updateDanger(G) {
    var grid = G.grid;
    var topRow = ROWS;
    outer:
    for (var r = 0; r < ROWS; r++) {
      var base = r * COLS;
      for (var c = 0; c < COLS; c++) {
        if (grid.color[base + c] !== 0) { topRow = r; break outer; }
      }
    }
    G.dangerRatio = topRow >= ROWS ? 0 : Math.max(0, 1 - topRow / (ROWS * 0.5));
  }

  window.Game = {
    create: create,
    start: start,
    update: update,
    move: move,
    rotate: rotate,
    hardDrop: hardDrop,
    pause: pause,
    resume: resume
  };
})();
