/* ============================================================
 * 入口 - UI 绑定 / 输入（键盘 + 触屏）/ 主循环 / HUD / 弹层
 * ============================================================ */
(function () {
  'use strict';

  var CFG = window.CFG;

  // ---------- DOM ----------
  var canvas = document.getElementById('board');
  var nextCanvas = document.getElementById('next-canvas');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var levelEl = document.getElementById('level');
  var comboEl = document.getElementById('combo');
  var comboChip = document.getElementById('combo-chip');
  var overlay = document.getElementById('overlay');
  var overlayContent = document.getElementById('overlay-content');
  var btnPause = document.getElementById('btn-pause');
  var btnSound = document.getElementById('btn-sound');
  var btnRestart = document.getElementById('btn-restart');

  // ---------- 渲染器与游戏实例 ----------
  var R = window.Renderer.create(canvas);
  var G = window.Game.create({
    onSpawn: function () { updateNextPreview(); },
    onOver: function () { showGameOver(); },
    onLevel: function () { /* HUD 每帧自行同步 */ },
    onCombo: function () { /* HUD 每帧自行同步 */ }
  });

  // ---------- 下一块预览 ----------
  function updateNextPreview() {
    var ctx = nextCanvas.getContext('2d');
    ctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    var cells = CFG.SHAPES[G.nextShape].cells;
    var rgb = CFG.COLORS[G.nextColor].rgb;
    var minDx = 0, maxDx = 0, minDy = 0, maxDy = 0;
    for (var k = 0; k < cells.length; k++) {
      minDx = Math.min(minDx, cells[k][0]);
      maxDx = Math.max(maxDx, cells[k][0]);
      minDy = Math.min(minDy, cells[k][1]);
      maxDy = Math.max(maxDy, cells[k][1]);
    }
    var s = 13;
    var ox = (nextCanvas.width - (maxDx - minDx + 1) * s) / 2 - minDx * s;
    var oy = (nextCanvas.height - (maxDy - minDy + 1) * s) / 2 - minDy * s;
    for (var j = 0; j < cells.length; j++) {
      var shade = 0.7 + (j * 53 % 255) / 255 * 0.45;
      ctx.fillStyle = 'rgb(' + (rgb[0] * shade | 0) + ',' + (rgb[1] * shade | 0) + ',' + (rgb[2] * shade | 0) + ')';
      ctx.fillRect(ox + cells[j][0] * s, oy + cells[j][1] * s, s - 1, s - 1);
    }
  }

  // ---------- 弹层 ----------
  function showOverlay(html) {
    overlayContent.innerHTML = html;
    overlay.classList.remove('hidden');
  }
  function hideOverlay() {
    overlay.classList.add('hidden');
  }

  function showStart() {
    showOverlay(
      '<div class="ov-card">' +
      '<h2 class="ov-title">流沙方块</h2>' +
      '<p class="ov-tag">俄罗斯方块 × 会流动坍塌的沙</p>' +
      '<ul class="ov-rules">' +
      '<li>同色沙粒<b>连到底部发光线</b>，整簇瞬间消散</li>' +
      '<li>连续消除触发<b>连锁倍率</b>，分数越滚越大</li>' +
      '<li>沙堆漫过顶端<b>红色警戒线</b>即告失败</li>' +
      '</ul>' +
      '<button id="btn-start" class="btn btn-primary">开 始 游 戏</button>' +
      '<p class="ov-hint">回车键也可以开始</p>' +
      '</div>'
    );
  }

  function showPause() {
    showOverlay(
      '<div class="ov-card">' +
      '<h2 class="ov-title">暂停中</h2>' +
      '<p class="ov-tag">沙粒也停下来喘口气</p>' +
      '<button id="btn-resume" class="btn btn-primary">继 续 (P)</button>' +
      '</div>'
    );
  }

  function showGameOver() {
    var isNew = G.score >= G.best && G.score > 0;
    showOverlay(
      '<div class="ov-card">' +
      '<h2 class="ov-title">流沙停息</h2>' +
      '<p class="ov-score">本局得分 <b>' + G.score + '</b></p>' +
      '<p class="ov-tag">' + (isNew ? '新纪录诞生！' : '最佳纪录 ' + G.best) + '</p>' +
      '<button id="btn-again" class="btn btn-primary">再 来 一 局</button>' +
      '<p class="ov-hint">回车键立刻重开</p>' +
      '</div>'
    );
  }

  overlay.addEventListener('click', function (ev) {
    var id = ev.target.id;
    if (id === 'btn-start' || id === 'btn-again') {
      window.AudioFX.unlock();
      window.Game.start(G);
      hideOverlay();
    } else if (id === 'btn-resume') {
      window.Game.resume(G);
      hideOverlay();
    }
  });

  // ---------- 顶栏按钮 ----------
  function togglePause() {
    if (G.state === 'playing') {
      window.Game.pause(G);
      showPause();
    } else if (G.state === 'paused') {
      window.Game.resume(G);
      hideOverlay();
    }
  }
  function toggleSound() {
    var muted = window.AudioFX.toggle();
    btnSound.textContent = muted ? '音效: 关 (M)' : '音效: 开 (M)';
  }
  function restart() {
    window.AudioFX.unlock();
    window.Game.start(G);
    hideOverlay();
  }
  btnPause.addEventListener('click', togglePause);
  btnSound.addEventListener('click', toggleSound);
  btnRestart.addEventListener('click', restart);
  btnSound.textContent = window.AudioFX.isMuted() ? '音效: 关 (M)' : '音效: 开 (M)';

  // ---------- 键盘 ----------
  var MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '];
  document.addEventListener('keydown', function (e) {
    var key = e.key;
    if (G.state === 'playing' && MOVE_KEYS.indexOf(key) !== -1) e.preventDefault();
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      window.Game.move(G, -1);
    } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      window.Game.move(G, 1);
    } else if (key === 'ArrowUp' || key === 'w' || key === 'W' || key === 'x' || key === 'X') {
      if (!e.repeat) window.Game.rotate(G);
    } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
      G.softDrop = true;
    } else if (key === ' ') {
      if (!e.repeat) window.Game.hardDrop(G);
    } else if (key === 'p' || key === 'P') {
      togglePause();
    } else if (key === 'm' || key === 'M') {
      toggleSound();
    } else if (key === 'r' || key === 'R') {
      restart();
    } else if (key === 'Enter') {
      if (G.state === 'menu' || G.state === 'over') restart();
    }
  });
  document.addEventListener('keyup', function (e) {
    var key = e.key;
    if (key === 'ArrowDown' || key === 's' || key === 'S') {
      G.softDrop = false;
    }
  });

  // ---------- 触屏控制 ----------
  function bindHold(el, fn, repeatMs, onRelease) {
    var timer = null;
    function down(ev) {
      ev.preventDefault();
      window.AudioFX.unlock();
      fn();
      if (repeatMs && !timer) timer = setInterval(fn, repeatMs);
    }
    function up(ev) {
      ev.preventDefault();
      if (timer) { clearInterval(timer); timer = null; }
      if (onRelease) onRelease();
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
  bindHold(document.getElementById('t-left'), function () { window.Game.move(G, -1); }, 70);
  bindHold(document.getElementById('t-right'), function () { window.Game.move(G, 1); }, 70);
  bindHold(document.getElementById('t-rot'), function () { window.Game.rotate(G); }, 0);
  bindHold(document.getElementById('t-down'),
    function () { G.softDrop = true; }, 0,
    function () { G.softDrop = false; });
  bindHold(document.getElementById('t-drop'), function () { window.Game.hardDrop(G); }, 0);

  // ---------- HUD 同步 ----------
  var hudCache = { score: -1, best: -1, level: -1, combo: -1 };
  function updateHud() {
    if (hudCache.score !== G.score) {
      hudCache.score = G.score;
      scoreEl.textContent = String(G.score);
    }
    var bestShow = Math.max(G.best, G.score);
    if (hudCache.best !== bestShow) {
      hudCache.best = bestShow;
      bestEl.textContent = String(bestShow);
    }
    if (hudCache.level !== G.level) {
      hudCache.level = G.level;
      levelEl.textContent = 'Lv.' + G.level;
    }
    var comboShow = G.combo >= 2 ? G.combo : 0;
    if (hudCache.combo !== comboShow) {
      hudCache.combo = comboShow;
      comboChip.classList.toggle('active', comboShow >= 2);
      comboEl.textContent = comboShow >= 2 ? 'x' + comboShow : '—';
    }
  }

  // ---------- 主循环 ----------
  var last = performance.now();
  function frame(ts) {
    var dt = Math.min(50, ts - last);
    last = ts;
    window.Game.update(G, dt);
    window.Renderer.render(R, G.grid, G.piece, {
      time: G.time,
      shake: G.shake,
      dangerRatio: G.dangerRatio
    });
    window.FX.update(dt / 1000);
    R.ctx.save();
    R.ctx.translate(R.PAD, R.PAD);
    window.FX.draw(R.ctx);
    R.ctx.restore();
    updateHud();
    requestAnimationFrame(frame);
  }

  // ---------- 启动 ----------
  updateNextPreview();
  showStart();
  requestAnimationFrame(frame);
})();
