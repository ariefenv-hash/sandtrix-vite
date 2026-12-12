/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/game.js */
import { CFG } from './config.js';
import { Grid } from './grid.js';
import { Piece } from './piece.js';
import { FX } from './particles.js';
import { AudioFX } from './audio.js';
/* ============================================================
 * 游戏核心 - 状态机 / 重力节奏 / 横贯消除（第 2 轮） / 7-bag·暂存·里程碑（第 3 轮）
 * / 模式·Bot·预览队列·颜色偏置（第 5 轮） / 连锁计分 / 升速
 * 状态: menu(沙漏演示) -> playing -> paused / over
 * ============================================================ */
  var COLS = CFG.COLS;
  var ROWS = CFG.ROWS;

  function randShape() { return (Math.random() * CFG.SHAPES.length) | 0; }
  function randColor() { return (Math.random() * CFG.COLORS.length) | 0; }

  /* 第 3 轮：7-bag 形状袋（可切回纯随机），避免长时间不出某形状 */
  function nextShapeFrom(G) {
    if (!G.useBag) return randShape();
    if (!G.bag.length) {
      var arr = [];
      for (var i = 0; i < CFG.SHAPES.length; i++) arr.push(i);
      for (var j = arr.length - 1; j > 0; j--) {
        var k = (Math.random() * (j + 1)) | 0;
        var t = arr[j]; arr[j] = arr[k]; arr[k] = t;
      }
      G.bag = arr;
    }
    return G.bag.pop();
  }

  var EMPTY_LIFETIME = { games: 0, clears: 0, grains: 0, bestCombo: 0, bestScore: 0, bestBand: 0 };
  function loadLifetime() {
    try {
      var v = JSON.parse(localStorage.getItem('sandtrix.lifetime') || 'null');
      if (!v || typeof v !== 'object') return Object.assign({}, EMPTY_LIFETIME);
      return Object.assign({}, EMPTY_LIFETIME, v);
    } catch (e) { return Object.assign({}, EMPTY_LIFETIME); }
  }
  function saveLifetime(v) {
    try { localStorage.setItem('sandtrix.lifetime', JSON.stringify(v)); } catch (e) {}
  }

  /* ============================================================
   * 第 5 轮：同主题 GitHub 项目创新点移植（只借鉴机制，不复制代码）
   *  · Setrixtui：模式 / autoplay bot / 1~3 块预览 / 颜色重复偏置 / 高分榜
   *  · sandtris.com sketch.js：dupChance
   *  · ask-tao/sand-tetris-h5：旋转冷却
   *  · 方块流沙：禅模式恒速不加速
   * 逐条来源与实测见 docs/R5-GITHUB-INNOVATIONS.md
   * ============================================================ */

  /** 下一个块：形状走 7-bag，颜色按 DUP_CHANCE 有概率沿用上一块颜色 */
  function nextBlockFrom(G) {
    var shape = nextShapeFrom(G);
    var color = (G.lastColor >= 0 && Math.random() < CFG.DUP_CHANCE)
      ? G.lastColor : randColor();
    G.lastColor = color;
    return { shape: shape, color: color };
  }
  function fillQueue(G) {
    G.nextQueue = [];
    var cnt = Math.max(1, Math.min(3, CFG.NEXT_PREVIEW_COUNT | 0));
    for (var i = 0; i < cnt; i++) G.nextQueue.push(nextBlockFrom(G));
    syncNext(G);
  }
  function syncNext(G) {
    if (!G.nextQueue.length) return;
    G.nextShape = G.nextQueue[0].shape;
    G.nextColor = G.nextQueue[0].color;
  }
  function consumeNext(G) {
    var head = G.nextQueue.length ? G.nextQueue.shift()
      : { shape: G.nextShape, color: G.nextColor };
    G.nextQueue.push(nextBlockFrom(G));
    syncNext(G);
    return head;
  }

  function rotateCells(cells, times) {
    var out = cells.map(function (xy) { return [xy[0], xy[1]]; });
    for (var t = 0; t < times; t++) {
      out = out.map(function (xy) { return [-xy[1], xy[0]]; });
    }
    return out;
  }

  /** Bot 落点评分：把同色块放到已有同色沙附近、靠墙、落得低
      策略来源 Setrixtui src/autoplay.rs 的注释「place same-color pieces near
      existing same-color sand to build horizontal color bands」 */
  function evalPlacement(G, cells, col, row, colorId) {
    var score = 0;
    for (var k = 0; k < cells.length; k++) {
      var c = col + cells[k][0], r = row + cells[k][1];
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1e9;
      var around = [[c - 1, r], [c + 1, r], [c, r + 1], [c, r - 1]];
      for (var a = 0; a < around.length; a++) {
        var ac = around[a][0], ar = around[a][1];
        if (ac < 0 || ac >= COLS || ar < 0 || ar >= ROWS) continue;
        if (G.grid.color[ar * COLS + ac] === colorId) score += 3.2;
      }
      if (c === 0 || c === COLS - 1) score += 4;
      else if (c <= 2 || c >= COLS - 3) score += 1.5;
      score += r * 0.08;
    }
    return score;
  }

  /** 枚举 (旋转 × 列) 的所有可达落点，执行评分最高的一个，然后硬降 */
  function botStep(G) {
    if (G.state !== 'playing' || !G.piece || !CFG.AUTOPLAY) return false;
    var p = G.piece, best = null;
    for (var rot = 0; rot < 4; rot++) {
      var cells = rotateCells(p.cells, rot);
      for (var col = -2; col < COLS + 1; col++) {
        var row = p.row;
        if (!Piece.canPlace(G.grid, cells, col, row)) continue;
        while (Piece.canPlace(G.grid, cells, col, row + 1)) row++;
        var sc = evalPlacement(G, cells, col, row, p.colorIdx + 1);
        if (!best || sc > best.score) best = { score: sc, cells: cells, col: col, row: row };
      }
    }
    if (!best) return false;
    p.cells = best.cells; p.col = best.col; p.row = best.row;
    hardDrop(G);
    return true;
  }

  /** 禅模式：沙堆顶到警戒区不清场不判负，只削掉顶部若干行继续流动 */
  function zenRelief(G) {
    var limit = CFG.DANGER_ROWS + 4;
    for (var r = 0; r < limit && r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var i = r * COLS + c;
        if (G.grid.clearing[i]) continue;
        G.grid.color[i] = 0; G.grid.shade[i] = 0;
      }
    }
    G.stableFrames = 0;
    if (G.hooks.onZenRelief) G.hooks.onZenRelief(G);
  }

  function unlock(G, id, title, desc) {
    if (!CFG.MILESTONE_FIRST_SPAN || G.milestones[id]) return;
    G.milestones[id] = 1;
    AudioFX.milestone();
    if (G.hooks.onMilestone) G.hooks.onMilestone({ id: id, title: title, desc: desc });
  }

  function loadBest() {
    try { return parseInt(localStorage.getItem('sandtrix.best') || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem('sandtrix.best', String(v)); } catch (e) { /* 忽略 */ }
  }

  function create(hooks) {
    var G = {
      state: 'menu',
      grid: Grid.create(),
      piece: null,
      nextShape: 0,
      nextColor: 0,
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
      stableFrames: 0,
      progress: { pct: 0, size: 0, colorIdx: 0, maxC: -1, minSize: CFG.CLEAR_MIN_GRAINS },
      stats: { total: 0, largest: 0, maxCombo: 0, grains: 0 },
      useBag: CFG.USE_7BAG,
      bag: [],
      holdShape: null,
      holdColor: 0,
      canHold: true,
      milestones: {},
      nearSpanFired: false,
      lifetime: loadLifetime(),
      mode: CFG.MODE,
      modeElapsed: 0,
      modeDone: false,
      modeDoneAt: 0,
      overReason: '',
      nextQueue: [],
      lastColor: -1,
      botAcc: 0,
      rotCd: 0,
      hooks: hooks || {}
    };
    fillQueue(G);
    return G;
  }

  function gravityFor(level) {
    return Math.max(CFG.GRAVITY_MIN_MS, CFG.GRAVITY_START_MS - (level - 1) * CFG.GRAVITY_STEP_MS);
  }

  function addShake(G, amount) {
    G.shake = Math.min(16, G.shake + amount);
  }

  function start(G) {
    G.grid = Grid.create();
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
    G.stableFrames = 0;
    G.progress = { pct: 0, size: 0, colorIdx: 0, maxC: -1, minSize: CFG.CLEAR_MIN_GRAINS };
    G.stats = { total: 0, largest: 0, maxCombo: 0, grains: 0 };
    G.useBag = CFG.USE_7BAG;
    G.bag = [];
    G.holdShape = null;
    G.holdColor = 0;
    G.canHold = true;
    G.milestones = {};
    G.nearSpanFired = false;
    G.lifetime = loadLifetime();
    G.mode = CFG.MODE;
    G.modeElapsed = 0;
    G.modeDone = false;
    G.modeDoneAt = 0;
    G.overReason = '';
    G.lastColor = -1;
    G.botAcc = 0;
    G.rotCd = 0;
    fillQueue(G);
    FX.clearAll();
    spawnPiece(G);
    G.state = 'playing';
  }

  function spawnPiece(G) {
    var head = consumeNext(G);
    var p = Piece.spawn(G.grid, head.color, head.shape);
    if (!p) {                                    // 出生点被堵：把队头放回去，避免吞块
      G.nextQueue.pop();
      G.nextQueue.unshift(head);
      syncNext(G);
      G.piece = null;
      return false;
    }
    p.shapeIdx = head.shape;                     // 供暂存槽回读形状
    G.piece = p;
    G.canHold = true;
    G.gravAcc = 0;
    G.spawnWait = 0;
    if (G.hooks.onSpawn) G.hooks.onSpawn(G);
    return true;
  }

  /* 第 3 轮：暂存一块（C / Shift），每块落地前只能换一次 */
  function hold(G) {
    if (!CFG.HOLD_ENABLED || G.state !== 'playing' || !G.canHold || !G.piece) return false;
    var cur = G.piece;
    var prevHoldShape = G.holdShape, prevHoldColor = G.holdColor;
    var nextShape, nextColor;
    if (G.holdShape === null) {
      G.holdShape = cur.shapeIdx; G.holdColor = cur.colorIdx;
      nextShape = G.nextShape; nextColor = G.nextColor;
      consumeNext(G);
    } else {
      G.holdShape = cur.shapeIdx; G.holdColor = cur.colorIdx;
      nextShape = prevHoldShape; nextColor = prevHoldColor;
    }
    var np = Piece.spawn(G.grid, nextColor, nextShape);
    if (!np) {                                    // 出生点被堵，完整回滚
      G.holdShape = prevHoldShape; G.holdColor = prevHoldColor;
      if (prevHoldShape === null) {
        G.nextQueue.pop();
        G.nextQueue.unshift({ shape: nextShape, color: nextColor });
        syncNext(G);
      }
      return false;
    }
    np.shapeIdx = nextShape;
    G.piece = np;
    G.canHold = false;
    G.gravAcc = 0;
    G.spawnWait = 0;
    AudioFX.hold();
    if (G.hooks.onHold) G.hooks.onHold(G);
    if (G.hooks.onSpawn) G.hooks.onSpawn(G);
    return true;
  }

  function move(G, dx) {
    if (G.state !== 'playing' || !G.piece) return false;
    var p = G.piece;
    if (Piece.canPlace(G.grid, p.cells, p.col + dx, p.row)) {
      p.col += dx;
      AudioFX.move();
      return true;
    }
    return false;
  }

  function rotate(G) {
    if (G.state !== 'playing' || !G.piece) return false;
    if (G.rotCd > 0) return false;   // 第 5 轮：旋转冷却（ask-tao；Bot 不走 rotate）
    if (Piece.tryRotate(G.grid, G.piece)) {
      G.rotCd = CFG.ROTATE_COOLDOWN_MS;
      AudioFX.rotate();
      return true;
    }
    return false;
  }

  function hardDrop(G) {
    if (G.state !== 'playing' || !G.piece) return;
    var p = G.piece;
    while (Piece.canPlace(G.grid, p.cells, p.col, p.row + 1)) p.row++;
    AudioFX.drop();
    addShake(G, 4);
    lockPiece(G);
  }

  // 沙块落地：融化为沙粒，随后交给流沙模拟
  function lockPiece(G) {
    var p = G.piece;
    var cells = Piece.cellsOf(p);
    var over = false;
    for (var k = 0; k < cells.length; k++) {
      var c = cells[k].c;
      var r = cells[k].r;
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
      var i = r * COLS + c;
      G.grid.color[i] = p.colorIdx + 1;
      G.grid.shade[i] = p.shade[k] || Grid.randomShade();
      if (r < CFG.DANGER_ROWS) over = true;   // 沙粒融入警戒区
    }
    G.piece = null;
    AudioFX.land();
    addShake(G, 2.5);
    G.stableFrames = 0;   // 沙刚落地，等流沙静止再判定横贯
    if (over) {
      if (G.mode === 'zen') zenRelief(G);
      else { gameOver(G, 'stack'); return; }
    }
    if (!spawnPiece(G)) G.spawnWait = 0.0001;   // 进入出生宽限，update 中重试
  }

  /**
   * 第 2 轮：只有「同色横贯左右墙」的簇才消除。
   * res 由 update() 节流扫描得到（analyze），避免重复 BFS。
   */
  function checkClears(G, res) {
    var clusters = res.clusters;
    if (!clusters.length) return;
    var totalGain = 0;
    var CELL = CFG.CELL;

    for (var k = 0; k < clusters.length; k++) {
      var cl = clusters[k];
      var cells = cl.cells;
      G.combo += 1;
      if (G.combo > 12) G.combo = 12;
      var mult = 1 + (G.combo - 1) * 0.5;
      // 计分按横贯带真实面积（薄带分少、厚带分多），不再是「落地即送分」
      var gain = Math.round(cells.length * CFG.SCORE_PER_GRAIN * mult);
      totalGain += gain;
      // 每次连消都延长时限（Sandtrix 中文维基：连消后短时间内又消行，每次加连都延长时限）
      G.comboT = CFG.COMBO_WINDOW_MS + G.combo * CFG.COMBO_EXTEND_MS;

      var rgb = CFG.COLORS[cl.colorIdx - 1].rgb;
      var sumX = 0, sumY = 0;
      var burstEvery = Math.max(1, Math.floor(cells.length / 140));
      for (var j = 0; j < cells.length; j++) {
        var i = cells[j];
        var r = (i / COLS) | 0;
        var c = i - r * COLS;
        sumX += c;
        sumY += r;
        if (j % burstEvery === 0) {
          FX.burstGrains((c + 0.5) * CELL, (r + 0.5) * CELL, rgb, 2,
                         1 + Math.min(1.4, G.combo * 0.12));
        }
      }
      Grid.startClear(G.grid, cells, CFG.CLEAR_FLASH_MS);

      var cx = (sumX / cells.length + 0.5) * CELL;
      var cy = (sumY / cells.length + 0.5) * CELL;
      FX.addText(cx, cy, '+' + gain, [255, 240, 200], 15);
      FX.addText(cx, cy - 18, '横贯 ' + cells.length + ' 粒 · 连锁 x' + G.combo, [120, 230, 255], 14);
      addShake(G, Math.min(6 + cells.length * 0.05, 13));

      G.stats.total += 1;
      G.stats.grains += cells.length;
      if (cells.length > G.stats.largest) G.stats.largest = cells.length;
      if (G.combo > G.stats.maxCombo) G.stats.maxCombo = G.combo;
    }

    G.score += totalGain;
    if (G.score > G.best) G.best = G.score;
    AudioFX.clear(G.combo);
    if (G.hooks.onCombo) G.hooks.onCombo(G.combo);
    if (G.hooks.onClear) G.hooks.onClear(G.stats);

    /* 第 5 轮：Clear40 模式——达到目标横贯数记一次「达标用时」，之后继续玩到堆满
       （Setrixtui README: Once you reach N you keep playing until stack overflow） */
    if (G.mode === 'clear40' && !G.modeDone && G.stats.total >= CFG.MODE_CLEAR_TARGET) {
      G.modeDone = true;
      G.modeDoneAt = G.modeElapsed;
      if (G.hooks.onModeDone) G.hooks.onModeDone({ target: CFG.MODE_CLEAR_TARGET, ms: G.modeDoneAt });
    }

    /* 里程碑：只在本局内播报一次，不写盘、不改分数 */
    if (G.stats.total === 1) unlock(G, 'first_span', '第一道横贯', '同色沙带接通了左右墙');
    if (G.combo >= 3) unlock(G, 'combo3', '连锁 x3', '6 秒内连成三道横贯');
    if (G.stats.largest >= 100) unlock(G, 'band100', '百粒长带', '单带超过 100 粒沙');
    if (G.stats.largest >= 200) unlock(G, 'band200', '沙之山脉', '单带超过 200 粒沙');
    if (G.stats.total >= 10) unlock(G, 'clears10', '十度横贯', '本局已消除 10 次');
    if (G.score >= 5000) unlock(G, 'score5000', '五千分', '单局得分突破 5000');

    G.clears += clusters.length;
    while (G.clears >= CFG.CLEARS_PER_LEVEL) {
      G.clears -= CFG.CLEARS_PER_LEVEL;
      G.level += 1;
      G.gravMs = gravityFor(G.level);
      AudioFX.levelup();
      FX.addText(COLS * CELL / 2, ROWS * CELL * 0.4, '提速! Lv.' + G.level, [255, 200, 120], 18);
      if (G.hooks.onLevel) G.hooks.onLevel(G);
    }
    if (G.level >= 5) unlock(G, 'level5', 'Lv.5', '下落节奏已提速五级');
  }

  function gameOver(G, reason) {
    G.state = 'over';
    G.overReason = reason || 'stack';
    saveBest(G.best);
    var L = G.lifetime;
    L.games += 1;
    L.clears += G.stats.total;
    L.grains += G.stats.grains;
    if (G.stats.maxCombo > L.bestCombo) L.bestCombo = G.stats.maxCombo;
    if (G.score > L.bestScore) L.bestScore = G.score;
    if (G.stats.largest > L.bestBand) L.bestBand = G.stats.largest;
    saveLifetime(L);
    AudioFX.over();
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
    Grid.relax(G.grid);
    for (var k = 0; k < 3; k++) {
      var c = (Math.random() * COLS) | 0;
      if (G.grid.color[c] === 0) {
        G.grid.color[c] = 1 + ((Math.random() * CFG.COLORS.length) | 0);
        G.grid.shade[c] = Grid.randomShade();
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
      Grid.relax(G.grid);
      Grid.updateClears(G.grid, dtMs);
      updateDanger(G);
      G.shake = Math.max(0, G.shake - dtMs * 0.02);
      return;
    }
    if (G.state !== 'playing') return;

    /* 第 5 轮：模式计时 / Bot / 旋转冷却 / 禅模式恒速 */
    G.modeElapsed += dtMs;
    if (G.rotCd > 0) G.rotCd = Math.max(0, G.rotCd - dtMs);
    if (CFG.AUTOPLAY) {
      G.botAcc += dtMs;
      if (G.botAcc >= CFG.BOT_INTERVAL_MS) { G.botAcc = 0; botStep(G); }
      if (G.state !== 'playing') return;
    }
    if (G.mode === 'timed' && G.modeElapsed >= CFG.MODE_TIME_LIMIT_MS) {
      gameOver(G, 'timeup');
      return;
    }
    if (G.mode === 'zen') { G.level = 1; G.gravMs = gravityFor(1); }

    // 连锁窗口倒计时
    if (G.combo > 0) {
      G.comboT -= dtMs;
      if (G.comboT <= 0) {
        G.combo = 0;
        if (G.hooks.onCombo) G.hooks.onCombo(0);
      }
    }

    // 沙粒物理 + 消除动画；relax 返回本帧移动颗粒数，用于「沙静止后才判定」
    var moved = Grid.relax(G.grid);
    Grid.updateClears(G.grid, dtMs);
    G.stableFrames = moved === 0 ? G.stableFrames + 1 : 0;

    // 判定节流：每次分析同时刷新横贯进度（HUD / 光带），
    // 只有沙堆连续静止够帧数才真正消除，避免流动中的擦边误判。
    G.clearAcc += dtMs;
    if (G.clearAcc >= CFG.CLEAR_CHECK_MS) {
      G.clearAcc = 0;
      var res = Grid.analyze(G.grid, {
        minSize: CFG.CLEAR_MIN_GRAINS,
        diagonal: CFG.CLEAR_DIAGONAL
      });
      G.progress = res.progress;
      var nearPct = (COLS - CFG.NEAR_SPAN_COLS) / COLS;
      if (res.progress.pct >= nearPct && res.progress.pct < 1 && !G.nearSpanFired) {
        G.nearSpanFired = true;
        AudioFX.nearSpan();
        if (G.hooks.onNearSpan) G.hooks.onNearSpan(res.progress);
      } else if (res.progress.pct < nearPct || res.progress.pct >= 1) {
        G.nearSpanFired = false;
      }
      if (G.stableFrames >= CFG.CLEAR_STABLE_FRAMES && res.clusters.length) {
        checkClears(G, res);
      }
    }

    // 出生宽限重试（消除闪光堵住出生点时等待）
    if (!G.piece && G.spawnWait > 0) {
      G.spawnWait += dtMs;
      if (spawnPiece(G)) {
        // 成功恢复
      } else if (G.spawnWait > CFG.SPAWN_WAIT_MS) {
        if (G.mode === 'zen') { zenRelief(G); G.spawnWait = 0.0001; }
        else { gameOver(G, 'spawn'); return; }
      }
    }

    // 重力下落（软降加速 + 小额加分）
    if (G.piece) {
      G.gravAcc += dtMs;
      var interval = G.softDrop ? CFG.SOFT_DROP_MS : G.gravMs;
      while (G.gravAcc >= interval) {
        G.gravAcc -= interval;
        var p = G.piece;
        if (Piece.canPlace(G.grid, p.cells, p.col, p.row + 1)) {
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

  export const Game = {
    create: create,
    start: start,
    update: update,
    move: move,
    rotate: rotate,
    hardDrop: hardDrop,
    hold: hold,
    botStep: botStep,
    refillQueue: fillQueue,
    pause: pause,
    resume: resume
  };
