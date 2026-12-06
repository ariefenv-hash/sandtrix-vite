import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/* 经典引擎已 ESM 化，逻辑零改动；类型由运行时保证 */
import { CFG } from './game/config.js';
import { Game } from './game/game.js';
import { Renderer } from './game/renderer.js';
import { Grid } from './game/grid.js';
import { FX } from './game/particles.js';
import { AudioFX } from './game/audio.js';

/* M3 Expressive / AOSP17 drop-in（md3e-try 第 42 轮终态，44 文件原样复制） */
import { buildM3Theme, hexToRgb01, type M3ThemeTokens } from './drop-in/aosp/dynamicColor';
import { AospRippleSurface } from './drop-in/components/AospRippleSurface';
import { AospExpressiveSlider } from './drop-in/components/AospExpressiveSlider';
import { AospExpressiveSwitch } from './drop-in/components/AospExpressiveSwitch';
import { M3LoadingIndicator } from './drop-in/components/M3LoadingIndicator';
import {
  Play, Pause, RefreshCw, Volume2, Sliders, Sun, Moon, Palette,
  RotateCcw, Keyboard, ChevronLeft, ChevronRight, Bolt, Star, X, Check,
} from './drop-in/icons';

type OverlayKind = 'start' | 'paused' | 'over' | null;
type Engine = { R: any; G: any };

const SEEDS = [
  { name: '琥珀', hex: '#ffb254' },
  { name: '青碧', hex: '#54d6c7' },
  { name: '绯粉', hex: '#ff70a2' },
  { name: '紫晶', hex: '#ac90fc' },
];

/* 涟漪公共配置：取 drop-in 默认值，仅颜色随动态取色主题派生（非自创参数） */

/** 下一块预览：逻辑与 legacy/sandtrix/js/main.js 的 updateNextPreview 逐行一致 */
function drawNext(canvas: HTMLCanvasElement, G: any) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cells = CFG.SHAPES[G.nextShape].cells;
  const rgb = CFG.COLORS[G.nextColor].rgb;
  let minDx = 0, maxDx = 0, minDy = 0, maxDy = 0;
  for (const [dx, dy] of cells) {
    minDx = Math.min(minDx, dx); maxDx = Math.max(maxDx, dx);
    minDy = Math.min(minDy, dy); maxDy = Math.max(maxDy, dy);
  }
  const s = 13;
  const ox = (canvas.width - (maxDx - minDx + 1) * s) / 2 - minDx * s;
  const oy = (canvas.height - (maxDy - minDy + 1) * s) / 2 - minDy * s;
  for (let j = 0; j < cells.length; j++) {
    const shade = 0.7 + (j * 53 % 255) / 255 * 0.45;
    ctx.fillStyle = `rgb(${rgb[0] * shade | 0},${rgb[1] * shade | 0},${rgb[2] * shade | 0})`;
    ctx.fillRect(ox + cells[j][0] * s, oy + cells[j][1] * s, s - 1, s - 1);
  }
}

export default function App() {
  const boardRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const overlayRef = useRef<OverlayKind>('start');

  const scoreRef = useRef<HTMLSpanElement>(null);
  const bestRef = useRef<HTMLSpanElement>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const comboRef = useRef<HTMLSpanElement>(null);
  const comboChipRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const clearsRef = useRef<HTMLSpanElement>(null);

  const [overlay, setOverlayState] = useState<OverlayKind>('start');
  const [gameState, setGameState] = useState('menu');
  const [finalScore, setFinalScore] = useState(0);
  const [finalStats, setFinalStats] = useState<{ total: number; largest: number; maxCombo: number; grains: number } | null>(null);
  const [muted, setMuted] = useState<boolean>(() => AudioFX.isMuted());
  const [dark, setDark] = useState(true);
  const [seed, setSeed] = useState(SEEDS[0].hex);
  const [about, setAbout] = useState(false);
  const [showTouch, setShowTouch] = useState(false);
  const [gravityStart, setGravityStart] = useState<number>(CFG.GRAVITY_START_MS);
  const [gravityStep, setGravityStep] = useState<number>(CFG.GRAVITY_STEP_MS);
  const [comboWindow, setComboWindow] = useState<number>(CFG.COMBO_WINDOW_MS / 1000);
  const [minGrains, setMinGrains] = useState<number>(CFG.CLEAR_MIN_GRAINS);
  const [diagonal, setDiagonal] = useState<boolean>(CFG.CLEAR_DIAGONAL);

  const setOverlay = useCallback((k: OverlayKind) => {
    overlayRef.current = k;
    setOverlayState(k);
  }, []);

  const theme: M3ThemeTokens = useMemo(
    () => buildM3Theme(seed, 'tonal_spot', dark), [seed, dark]
  );

  const ripple = useMemo(() => {
    const [r, g, b] = hexToRgb01(theme.primary);
    const c = { r, g, b, a: 0.24 };
    return {
      mode: 'framework' as const,
      color: c, waveColor: c,
      sparkleColor: { r: 1, g: 1, b: 1, a: 0x8d / 255 },
      sparkleStrength: 0.3,
      distortionStrength: 1.0,
      systemUiShape: 'circle' as const,
      speedMultiplier: 1.0,
      densityScale: 2.1,
    };
  }, [theme.primary]);

  const themeStyle = {
    '--m3-primary': theme.primary,
    '--m3-on-primary': theme.onPrimary,
    '--m3-primary-container': theme.primaryContainer,
    '--m3-on-primary-container': theme.onPrimaryContainer,
    '--m3-secondary': theme.secondary,
    '--m3-secondary-container': theme.secondaryContainer,
    '--m3-on-secondary-container': theme.onSecondaryContainer,
    '--m3-tertiary-container': theme.tertiaryContainer,
    '--m3-tertiary': theme.tertiary,
    '--m3-surface': theme.surface,
    '--m3-surface-low': theme.surfaceContainerLow,
    '--m3-surface-container': theme.surfaceContainer,
    '--m3-surface-high': theme.surfaceContainerHigh,
    '--m3-on-surface': theme.onSurface,
    '--m3-on-surface-variant': theme.onSurfaceVariant,
    '--m3-outline': theme.outline,
    '--m3-outline-variant': theme.outlineVariant,
  } as React.CSSProperties;

  /* ---------------- 引擎与主循环（只挂载一次） ---------------- */
  useEffect(() => {
    const board = boardRef.current!;
    const next = nextRef.current!;
    const R = Renderer.create(board);
    const G = Game.create({
      onSpawn: () => drawNext(next, G),
      onOver: (g: any) => {
        setFinalScore(g.score);
        setFinalStats({ ...g.stats });
        setOverlay('over');
      },
    });
    engineRef.current = { R, G };
    /* 只读调试句柄：供浏览器实证构造场景，不参与 UI 逻辑 */
    (window as any).__SANDTRIX__ = { get G() { return G; }, CFG, Grid, Game, Renderer, FX };
    drawNext(next, G);

    let last = performance.now();
    let raf = 0;
    let lastState = '';
    const cache = { score: -1, best: -1, level: -1, combo: -1, prog: -1, clears: -1 };

    const frame = (ts: number) => {
      const dt = Math.min(50, ts - last);
      last = ts;
      Game.update(G, dt);
      Renderer.render(R, G.grid, G.piece, {
        time: G.time, shake: G.shake, dangerRatio: G.dangerRatio,
        progress: G.progress, showGhost: CFG.SHOW_GHOST,
      });
      FX.update(dt / 1000);
      R.ctx.save();
      R.ctx.translate(R.PAD, R.PAD);
      FX.draw(R.ctx);
      R.ctx.restore();

      /* HUD 直接写 DOM，避免 60fps React 重渲染（与原版 hudCache 同思路） */
      if (cache.score !== G.score) {
        cache.score = G.score;
        if (scoreRef.current) scoreRef.current.textContent = String(G.score);
      }
      const bestShow = Math.max(G.best, G.score);
      if (cache.best !== bestShow) {
        cache.best = bestShow;
        if (bestRef.current) bestRef.current.textContent = String(bestShow);
      }
      if (cache.level !== G.level) {
        cache.level = G.level;
        if (levelRef.current) levelRef.current.textContent = 'Lv.' + G.level;
      }
      const comboShow = G.combo >= 2 ? G.combo : 0;
      if (cache.combo !== comboShow) {
        cache.combo = comboShow;
        if (comboRef.current) comboRef.current.textContent = comboShow >= 2 ? 'x' + comboShow : '—';
        comboChipRef.current?.classList.toggle('active', comboShow >= 2);
      }
      const progCols = Math.round(G.progress.pct * CFG.COLS);
      if (cache.prog !== progCols) {
        cache.prog = progCols;
        if (progressRef.current) progressRef.current.textContent = progCols + '/' + CFG.COLS + ' 列';
      }
      if (cache.clears !== G.stats.total) {
        cache.clears = G.stats.total;
        if (clearsRef.current) clearsRef.current.textContent = String(G.stats.total);
      }
      if (lastState !== G.state) {
        lastState = G.state;
        setGameState(G.state);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [setOverlay]);

  /* ---------------- 动作 ---------------- */
  const startGame = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    AudioFX.unlock();
    Game.start(e.G);
    drawNext(nextRef.current!, e.G);
    setOverlay(null);
  }, [setOverlay]);

  const togglePause = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    if (e.G.state === 'playing') {
      Game.pause(e.G);
      setOverlay('paused');
    } else if (e.G.state === 'paused') {
      Game.resume(e.G);
      setOverlay(null);
    }
  }, [setOverlay]);

  const toggleMute = useCallback(() => {
    setMuted(AudioFX.toggle());
  }, []);

  const restart = useCallback(() => startGame(), [startGame]);

  /* ---------------- 键盘 ---------------- */
  useEffect(() => {
    const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '];
    const onDown = (ev: KeyboardEvent) => {
      const e = engineRef.current;
      if (!e) return;
      const G = e.G;
      const key = ev.key;
      if (G.state === 'playing' && MOVE_KEYS.indexOf(key) !== -1) ev.preventDefault();
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') Game.move(G, -1);
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') Game.move(G, 1);
      else if (key === 'ArrowUp' || key === 'w' || key === 'W' || key === 'x' || key === 'X') {
        if (!ev.repeat) Game.rotate(G);
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') G.softDrop = true;
      else if (key === ' ') { if (!ev.repeat) Game.hardDrop(G); }
      else if (key === 'p' || key === 'P') togglePause();
      else if (key === 'm' || key === 'M') toggleMute();
      else if (key === 'r' || key === 'R') restart();
      else if (key === 'Enter') {
        if (G.state === 'menu' || G.state === 'over') restart();
        else if (G.state === 'paused') togglePause();
      } else if (key === 'Escape') setAbout(false);
    };
    const onUp = (ev: KeyboardEvent) => {
      const e = engineRef.current;
      if (!e) return;
      if (['ArrowDown', 's', 'S'].indexOf(ev.key) !== -1) e.G.softDrop = false;
    };
    document.addEventListener('keydown', onDown);
    document.addEventListener('keyup', onUp);
    return () => {
      document.removeEventListener('keydown', onDown);
      document.removeEventListener('keyup', onUp);
    };
  }, [togglePause, toggleMute, restart]);

  /* ---------------- 调参（写入 CFG 单一真源，当前局即时生效） ---------------- */
  const applyGravity = useCallback((v: number) => {
    CFG.GRAVITY_START_MS = v;
    setGravityStart(v);
    const e = engineRef.current;
    if (e) e.G.gravMs = Math.max(CFG.GRAVITY_MIN_MS, v - (e.G.level - 1) * CFG.GRAVITY_STEP_MS);
  }, []);
  const applyStep = useCallback((v: number) => {
    CFG.GRAVITY_STEP_MS = v;
    setGravityStep(v);
    const e = engineRef.current;
    if (e) e.G.gravMs = Math.max(CFG.GRAVITY_MIN_MS, CFG.GRAVITY_START_MS - (e.G.level - 1) * v);
  }, []);
  const applyCombo = useCallback((v: number) => {
    CFG.COMBO_WINDOW_MS = Math.round(v * 1000);
    setComboWindow(v);
  }, []);
  const applyMinGrains = useCallback((v: number) => {
    CFG.CLEAR_MIN_GRAINS = v;
    setMinGrains(v);
  }, []);
  const applyDiagonal = useCallback((v: boolean) => {
    CFG.CLEAR_DIAGONAL = v;
    setDiagonal(v);
  }, []);

  /* ---------------- 触屏按住重复 ---------------- */
  const bindHold = (fn: () => void, repeatMs?: number, onRelease?: () => void) => ({
    onPointerDown: (ev: React.PointerEvent) => {
      ev.preventDefault();
      AudioFX.unlock();
      fn();
      if (repeatMs) {
        const el = ev.currentTarget as HTMLElement;
        const id = window.setInterval(fn, repeatMs);
        el.dataset.hold = String(id);
      }
    },
    onPointerUp: (ev: React.PointerEvent) => {
      const el = ev.currentTarget as HTMLElement;
      if (el.dataset.hold) { clearInterval(Number(el.dataset.hold)); delete el.dataset.hold; }
      onRelease?.();
    },
    onPointerCancel: (ev: React.PointerEvent) => {
      const el = ev.currentTarget as HTMLElement;
      if (el.dataset.hold) { clearInterval(Number(el.dataset.hold)); delete el.dataset.hold; }
      onRelease?.();
    },
    onPointerLeave: (ev: React.PointerEvent) => {
      const el = ev.currentTarget as HTMLElement;
      if (el.dataset.hold) { clearInterval(Number(el.dataset.hold)); delete el.dataset.hold; }
      onRelease?.();
    },
  });

  const engine = engineRef;
  const touchActions = {
    left: bindHold(() => engine.current && Game.move(engine.current.G, -1), 70),
    right: bindHold(() => engine.current && Game.move(engine.current.G, 1), 70),
    rot: bindHold(() => engine.current && Game.rotate(engine.current.G)),
    down: bindHold(() => { if (engine.current) engine.current.G.softDrop = true; }, 0,
      () => { if (engine.current) engine.current.G.softDrop = false; }),
    drop: bindHold(() => engine.current && Game.hardDrop(engine.current.G)),
  };

  return (
    <div className="stx-root" style={themeStyle} data-theme={dark ? 'dark' : 'light'}>
      <div className="stx-shell">

        {/* ---------- 标题栏 ---------- */}
        <header className="stx-header">
          <div className="stx-brand">
            <div className="stx-brand-mark"><M3LoadingIndicator theme={theme} indicatorSize={26} containerSize={38} indicatorColors={[theme.primary, theme.tertiary]} /></div>
            <div>
              <h1 className="stx-title">流沙方块</h1>
              <p className="stx-subtitle">SAND·TRIX — 会流动坍塌的俄罗斯方块</p>
            </div>
          </div>
          <div className="stx-header-actions">
            <AospRippleSurface className="stx-icon-btn" role="button" tabIndex={0}
              ariaLabel={dark ? '切换浅色主题' : '切换深色主题'}
              onClick={() => setDark(d => !d)} {...ripple}>
              {dark ? <Sun size={20} /> : <Moon size={20} />}
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn" role="button" tabIndex={0}
              ariaLabel="关于与迁移说明" onClick={() => setAbout(true)} {...ripple}>
              <Sliders size={20} />
            </AospRippleSurface>
          </div>
        </header>

        {/* ---------- HUD ---------- */}
        <section className="stx-hud" aria-label="计分板">
          <div className="stx-chip">
            <span className="stx-chip-label">得分</span>
            <span className="stx-chip-value stx-score" ref={scoreRef}>0</span>
          </div>
          <div className="stx-chip">
            <span className="stx-chip-label">最佳</span>
            <span className="stx-chip-value" ref={bestRef}>0</span>
          </div>
          <div className="stx-chip">
            <span className="stx-chip-label">速度</span>
            <span className="stx-chip-value" ref={levelRef}>Lv.1</span>
          </div>
          <div className="stx-chip stx-combo" ref={comboChipRef}>
            <span className="stx-chip-label">连锁</span>
            <span className="stx-chip-value" ref={comboRef}>—</span>
          </div>
          <div className="stx-chip stx-progress-chip">
            <span className="stx-chip-label">横贯进度</span>
            <span className="stx-chip-value stx-progress" ref={progressRef}>0/{CFG.COLS} 列</span>
          </div>
          <div className="stx-chip">
            <span className="stx-chip-label">消除</span>
            <span className="stx-chip-value" ref={clearsRef}>0</span>
          </div>
          <div className="stx-chip stx-state-chip">
            <span className="stx-chip-label">航况</span>
            <span className="stx-chip-value stx-state">
              {gameState === 'playing' ? '航行中' : gameState === 'paused' ? '已暂停' : gameState === 'over' ? '流沙停息' : '待启航'}
            </span>
          </div>
        </section>

        {/* ---------- 舞台 ---------- */}
        <section className="stx-stage">
          <div className="stx-board-card">
            <canvas ref={boardRef} id="board" className="stx-board" />
            {overlay && (
              <div className="stx-overlay" role="dialog" aria-modal="true">
                <div className="stx-ov-card">
                  {overlay === 'start' && (
                    <>
                      <div className="stx-ov-icon"><Star size={26} /></div>
                      <h2 className="stx-ov-title">流沙方块</h2>
                      <p className="stx-ov-tag">俄罗斯方块 × 会流动坍塌的沙</p>
                      <ul className="stx-ov-rules">
                        <li><Check size={14} /> 同色沙粒<b>从左墙连到右墙</b>，整带消散</li>
                        <li><Check size={14} /> 可斜角相连、可起伏；<b>只碰底部不算</b></li>
                        <li><Check size={14} /> 底部光带显示最宽同色带进度，连续横贯触发<b>连锁</b></li>
                        <li><Check size={14} /> 沙堆漫过顶端<b>红色警戒线</b>即告失败</li>
                      </ul>
                      <AospRippleSurface className="stx-primary-btn" role="button" tabIndex={0}
                        ariaLabel="开始游戏" onClick={startGame} {...ripple}>
                        <Play size={18} /> 开始游戏
                      </AospRippleSurface>
                      <p className="stx-ov-hint">回车键也可以开始</p>
                    </>
                  )}
                  {overlay === 'paused' && (
                    <>
                      <div className="stx-ov-icon"><Pause size={26} /></div>
                      <h2 className="stx-ov-title">暂停中</h2>
                      <p className="stx-ov-tag">沙粒也停下来喘口气</p>
                      <AospRippleSurface className="stx-primary-btn" role="button" tabIndex={0}
                        ariaLabel="继续游戏" onClick={togglePause} {...ripple}>
                        <Play size={18} /> 继续 (P)
                      </AospRippleSurface>
                    </>
                  )}
                  {overlay === 'over' && (
                    <>
                      <div className="stx-ov-icon"><Bolt size={26} /></div>
                      <h2 className="stx-ov-title">流沙停息</h2>
                      <p className="stx-ov-score">本局得分 <b>{finalScore}</b></p>
                      <p className="stx-ov-tag">{finalScore > 0 ? '这一路的沙，都记得' : '再试一次，让沙流起来'}</p>
                      {finalStats && (
                        <p className="stx-ov-stats">横贯 {finalStats.total} 次 · 最大 {finalStats.largest} 粒 · 最高连锁 x{finalStats.maxCombo}</p>
                      )}
                      <AospRippleSurface className="stx-primary-btn" role="button" tabIndex={0}
                        ariaLabel="再来一局" onClick={restart} {...ripple}>
                        <RefreshCw size={18} /> 再来一局
                      </AospRippleSurface>
                      <p className="stx-ov-hint">回车键立刻重开</p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ---------- 侧栏 ---------- */}
          <aside className="stx-side">
            <div className="stx-card stx-next-card">
              <div className="stx-card-head"><h3>下一块</h3><span className="stx-card-badge">NEXT</span></div>
              <canvas ref={nextRef} id="next-canvas" width="96" height="72" className="stx-next" />
            </div>

            <div className="stx-card">
              <div className="stx-card-head"><h3>操控台</h3><Keyboard size={16} /></div>
              <div className="stx-action-row">
                <AospRippleSurface className="stx-action-btn" role="button" tabIndex={0}
                  ariaLabel={gameState === 'paused' ? '继续' : '暂停'} onClick={togglePause} {...ripple}>
                  {gameState === 'paused' ? <Play size={16} /> : <Pause size={16} />}
                  {gameState === 'paused' ? '继续' : '暂停'}
                </AospRippleSurface>
                <AospRippleSurface className="stx-action-btn" role="button" tabIndex={0}
                  ariaLabel="重新开始" onClick={restart} {...ripple}>
                  <RotateCcw size={16} /> 重开
                </AospRippleSurface>
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Volume2 size={15} /> 音效</span>
                <AospExpressiveSwitch
                  checked={!muted} onChange={(c: boolean) => { if (c === muted) toggleMute(); }}
                  ariaLabel="音效开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Bolt size={15} /> 触屏按钮</span>
                <AospExpressiveSwitch
                  checked={showTouch} onChange={setShowTouch}
                  ariaLabel="触屏按钮开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Palette size={15} /> 斜角连通</span>
                <AospExpressiveSwitch
                  checked={diagonal} onChange={applyDiagonal}
                  ariaLabel="斜角连通开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
            </div>

            <div className="stx-card">
              <div className="stx-card-head"><h3>航律调参</h3><Sliders size={16} /></div>
              <AospExpressiveSlider label="起始下落节奏" value={gravityStart} min={80} max={200} step={5}
                unit="ms" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyGravity} />
              <AospExpressiveSlider label="连锁窗口" value={comboWindow} min={3} max={10} step={0.5}
                unit="s" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyCombo} />
              <AospExpressiveSlider label="每级提速" value={gravityStep} min={5} max={20} step={1}
                unit="ms" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyStep} />
              <AospExpressiveSlider label="横贯最小沙粒" value={minGrains} min={6} max={40} step={2}
                unit="粒" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyMinGrains} />
              <p className="stx-card-note stx-card-note-tight">沙堆静止 3 帧后才判定；落点阴影与底部光带辅助对齐左右墙。</p>
            </div>

            <div className="stx-card stx-theme-card">
              <div className="stx-card-head"><h3>动态取色</h3><Palette size={16} /></div>
              <p className="stx-card-note">HCT · tonal_spot · 由种子色实时派生整套 tonal palette</p>
              <div className="stx-seeds">
                {SEEDS.map(s => (
                  <AospRippleSurface key={s.hex} className={'stx-seed' + (seed === s.hex ? ' active' : '')}
                    role="button" tabIndex={0} ariaLabel={'主题种子 ' + s.name}
                    onClick={() => setSeed(s.hex)} {...ripple}
                    style={{ background: s.hex }}>
                    {seed === s.hex && <Check size={16} />}
                  </AospRippleSurface>
                ))}
              </div>
            </div>
          </aside>
        </section>

        {/* ---------- 触屏控制 ---------- */}
        <section className={'stx-touch' + (showTouch ? ' forced' : '')} aria-label="触屏控制">
          <div className="stx-t-wrap" {...touchActions.left}>
            <AospRippleSurface className="stx-t-btn" role="button" ariaLabel="左移" {...ripple}><ChevronLeft size={22} /></AospRippleSurface>
          </div>
          <div className="stx-t-wrap" {...touchActions.rot}>
            <AospRippleSurface className="stx-t-btn" role="button" ariaLabel="旋转" {...ripple}><RotateCcw size={20} /></AospRippleSurface>
          </div>
          <div className="stx-t-wrap" {...touchActions.right}>
            <AospRippleSurface className="stx-t-btn" role="button" ariaLabel="右移" {...ripple}><ChevronRight size={22} /></AospRippleSurface>
          </div>
          <div className="stx-t-wrap" {...touchActions.down}>
            <AospRippleSurface className="stx-t-btn" role="button" ariaLabel="加速下坠" {...ripple}><ChevronDownIcon /></AospRippleSurface>
          </div>
          <div className="stx-t-wrap" {...touchActions.drop}>
            <AospRippleSurface className="stx-t-btn" role="button" ariaLabel="直落" {...ripple}><Bolt size={20} /></AospRippleSurface>
          </div>
        </section>

        <footer className="stx-foot">
          <p>同色沙粒横贯左右墙才整带消散 · 只碰底部不会消除 · 连锁有倍率 · 沙粒会真实流动坍塌</p>
          <p className="stx-foot-meta">Vite + React · M3 Expressive / AOSP17 drop-in（44 文件原样复制，未改动源仓） ·
            <a href="sandtrix-source.zip" download>源码包</a></p>
        </footer>
      </div>

      {/* ---------- 关于弹窗 ---------- */}
      {about && (
        <div className="stx-about-backdrop" onClick={() => setAbout(false)}>
          <div className="stx-about" onClick={ev => ev.stopPropagation()}>
            <div className="stx-card-head">
              <h3>关于这次迁移</h3>
              <AospRippleSurface className="stx-icon-btn" role="button" ariaLabel="关闭"
                onClick={() => setAbout(false)} {...ripple}><X size={18} /></AospRippleSurface>
            </div>
            <ul className="stx-about-list">
              <li><b>来源</b>：流沙方块 SandTrix（纯原生 HTML/CSS/JS，零依赖）去多余 .txt 后解压。</li>
              <li><b>构建</b>：迁移到 Vite 8 + React 19 + TS，7 个经典脚本引擎转 ESM，<b>游戏逻辑与全部取值零改动</b>；原版 11 文件留档 <code>legacy/</code>。</li>
              <li><b>组件</b>：整目录复制 <code>md3e-try/drop-in</code> 第 42 轮终态 44 文件（含零依赖自检），<b>未改动 md3e 仓</b>。</li>
              <li><b>UI 重制</b>：HUD / 弹层 / 控制台 / 触屏全部 React 化；涟漪、滑块、开关、加载指示器、动态取色、图标均来自 drop-in。</li>
              <li><b>玩法修正（第 2 轮）</b>：原版「触底同色簇即消」在流沙场里等价于落地即消；
                现改为 Sandtrix / Setris 正统规则——同色沙粒<b>从左墙连到右墙</b>（可斜角、可起伏）才整带消散。
                附落点阴影、横贯进度光带、稳定帧判定、最小沙粒门槛与连消窗口延长。</li>
              <li><b>调参</b>：右侧滑块与开关写入 <code>CFG</code> 单一真源，当前局即时生效。</li>
              <li><b>操作</b>：← → 移动 · ↑ 旋转 · ↓ 加速 · 空格 直落 · P 暂停 · M 静音 · R 重开 · 回车 开始。</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

/* 下箭头：drop-in 图标集用 ChevronDown，此处做语义化封装 */
function ChevronDownIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>;
}
