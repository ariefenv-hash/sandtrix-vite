import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/* 经典引擎已 ESM 化，逻辑零改动；类型由运行时保证 */
import { CFG, PALETTES } from './game/config.js';
import { Game } from './game/game.js';
import { Renderer } from './game/renderer.js';
import { Grid } from './game/grid.js';
import { FX } from './game/particles.js';
import { AudioFX } from './game/audio.js';

/* M3 Expressive / AOSP17 drop-in（md3e-try 第 42 轮终态 44 文件 · 第 11 轮与实验田同步拓展 10 变体） */
import { buildM3Theme, hexToRgb01, type M3ThemeTokens, type ThemeVariant } from './drop-in/aosp/dynamicColor';
import { probeSystemColors, rolesToCssVars, type SystemColors } from './theme/materialYou';
import { analyzeImage, deriveScheme, SCHEME_VARIANTS, SCHEME_ROLES, type ImageAnalysis } from './theme/imagePalette';
import { installBackPassthrough } from './theme/backPassthrough';
import { createPhysicsMotion, type PhysicsMotion, type NudgeKind } from './fx/physicsMotion';
import { withBasePath } from './drop-in/lib/publicPath';
import { AospRippleSurface } from './drop-in/components/AospRippleSurface';
import { AospExpressiveSlider } from './drop-in/components/AospExpressiveSlider';
import { AospExpressiveSwitch } from './drop-in/components/AospExpressiveSwitch';
import { Menu,
  Play, Pause, RefreshCw, Volume2, Sliders, Sun, Moon, Palette,
  RotateCcw, Keyboard, ChevronLeft, ChevronRight, Bolt, Star, X, Check,
  Archive, Hand, Shield, Heart, Clock, SkipForward, Shuffle, Copy, Share2, FileText,
  ImageIcon, ImagePlus, Camera, Download,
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

type Prefs = {
  dark: boolean; seed: string; difficulty: string;
  useBag: boolean; reducedMotion: boolean; showTouch: boolean;
  mode: string; palette: string; previewCount: number; variant: string; bgm: boolean;
  /* R12：紧凑首屏（B 候选 1/3 的应用层开关，默认关，不改 R6 布局） */
  compact: boolean;
};

const DIFFICULTIES = [
  { id: 'casual',   name: '休闲', gravity: 170, step: 6,  combo: 9,   icon: Heart },
  { id: 'standard', name: '标准', gravity: 130, step: 10, combo: 6,   icon: Shield },
  { id: 'turbo',    name: '极速', gravity: 95,  step: 14, combo: 4.5, icon: Bolt },
];

const TIPS = [
  '← → 移动 · ↑ 旋转 · 空格 直落 · C 暂存',
  '目标：让同色沙带从左墙一路连到右墙',
  '只碰到底部不会消除；底部光带显示横贯进度',
  '沙会自己滑塌，先把同色堆得又低又宽',
];

type ScoreEntry = {
  score: number; mode: string; difficulty: string; ms: number;
  clears: number; maxCombo: number; date: string;
};
type ModeDef = { id: string; name: string; hint: string; icon: any };

const MODES: ModeDef[] = [
  { id: 'endless',  name: '无尽',   hint: '堆到顶为止',   icon: Heart },
  { id: 'timed',    name: '限时',   hint: '180 秒冲分',   icon: Clock },
  { id: 'clear40',  name: '40 横贯', hint: '比达标用时',  icon: Star },
  { id: 'zen',      name: '禅',     hint: '恒速不判负',   icon: Shield },
];
/* 第 6 轮：设置底页分组，避免右侧管理块无限变长；第 7 轮加「取色」分组 */
const SHEET_TABS = [
  { id: 'play',    name: '玩法', icon: Play },
  { id: 'physics', name: '物理', icon: Sliders },
  { id: 'look',    name: '外观', icon: Palette },
  { id: 'color',   name: '取色', icon: ImageIcon },
];

const PALETTE_NAMES = [
  { id: 'normal', name: '普通' },
  { id: 'high-contrast', name: '高对比' },
  { id: 'colorblind', name: '色盲友好' },
];

function fmtTime(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}

/* 第 5 轮：按模式分开的本地榜 + 成绩分享码
   来源 Setrixtui src/highscores.rs（endless/timed/clear 三行分别存）、
   PascalCorpsman/sandtris uHighscoreEngine.pas、sandtris.com 本地历史分数、
   lishuceo/sand-tetris 的 date→seed 思路 */
function loadScores(): ScoreEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem('sandtrix.scores') || '[]');
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}
function checksum(str: string) {
  let h = 7;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 1296;
  return h.toString(36).padStart(2, '0');
}
function makeShareCode(e: ScoreEntry) {
  const body = [CFG.SHARE_CODE_VERSION, e.mode, e.difficulty, e.score, Math.floor(e.ms / 1000), e.clears].join('-');
  return ('SX' + CFG.SHARE_CODE_VERSION + '-' + body + '-' + checksum(body)).toUpperCase();
}
function saveScore(e: ScoreEntry) {
  const all = loadScores();
  all.unshift(e);
  try { localStorage.setItem('sandtrix.scores', JSON.stringify(all.slice(0, 40))); } catch (err) {}
  return all.slice(0, 40);
}
function topScores(mode: string, n = 5) {
  return loadScores().filter(x => x.mode === mode).sort((a, b) => b.score - a.score).slice(0, n);
}
function appPalette(id: string) {
  CFG.PALETTE = id;
  const arr = PALETTES[id as keyof typeof PALETTES] || PALETTES.normal;
  for (let i = 0; i < CFG.COLORS.length; i++) CFG.COLORS[i].rgb = arr[i] || PALETTES.normal[i];
}

const DEFAULT_PREFS: Prefs = {
  dark: true, seed: SEEDS[0].hex, difficulty: 'standard',
  useBag: true, reducedMotion: false, showTouch: false,
  mode: 'endless', palette: 'normal', previewCount: 1, variant: 'tonal_spot', bgm: true,
  compact: false,
};

function loadPrefs(): Prefs {
  try {
    const v = JSON.parse(localStorage.getItem('sandtrix.prefs') || 'null');
    if (!v || typeof v !== 'object') return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...v };
  } catch (e) { return { ...DEFAULT_PREFS }; }
}
function savePrefs(p: Prefs) {
  try { localStorage.setItem('sandtrix.prefs', JSON.stringify(p)); } catch (e) {}
}
function applyPrefsToCFG(p: Prefs) {
  CFG.USE_7BAG = p.useBag;
  CFG.REDUCED_MOTION = p.reducedMotion;
  CFG.MODE = p.mode;
  CFG.NEXT_PREVIEW_COUNT = p.previewCount;
  appPalette(p.palette);
  const d = DIFFICULTIES.find(x => x.id === p.difficulty) || DIFFICULTIES[1];
  CFG.GRAVITY_START_MS = d.gravity;
  CFG.GRAVITY_STEP_MS = d.step;
  CFG.COMBO_WINDOW_MS = Math.round(d.combo * 1000);
}

/* 模块级只读一次：保证 state 初值与 CFG 一致；判定类参数不持久化，每局从默认开始 */
const INITIAL_PREFS = loadPrefs();
applyPrefsToCFG(INITIAL_PREFS);

function drawNextAt(canvas: HTMLCanvasElement | null, shapeIdx: number, colorIdx: number) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cells = CFG.SHAPES[shapeIdx].cells;
  const rgb = CFG.COLORS[colorIdx].rgb;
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

/** 第 3 轮：暂存槽预览（形状 + 颜色），空槽画占位 */
function drawHold(canvas: HTMLCanvasElement, G: any) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (G.holdShape === null || G.holdShape === undefined) {
    ctx.fillStyle = 'rgba(139,147,173,0.45)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('C 暂存', canvas.width / 2, canvas.height / 2 + 4);
    return;
  }
  const cells = CFG.SHAPES[G.holdShape].cells;
  const rgb = CFG.COLORS[G.holdColor].rgb;
  let minDx = 0, maxDx = 0, minDy = 0, maxDy = 0;
  for (const [dx, dy] of cells) {
    minDx = Math.min(minDx, dx); maxDx = Math.max(maxDx, dx);
    minDy = Math.min(minDy, dy); maxDy = Math.max(maxDy, dy);
  }
  const sc = 13;
  const ox = (canvas.width - (maxDx - minDx + 1) * sc) / 2 - minDx * sc;
  const oy = (canvas.height - (maxDy - minDy + 1) * sc) / 2 - minDy * sc;
  for (let j = 0; j < cells.length; j++) {
    const shade = 0.7 + (j * 53 % 255) / 255 * 0.45;
    ctx.fillStyle = `rgb(${rgb[0] * shade | 0},${rgb[1] * shade | 0},${rgb[2] * shade | 0})`;
    ctx.fillRect(ox + cells[j][0] * sc, oy + cells[j][1] * sc, sc - 1, sc - 1);
  }
}

/** 第 4 轮：沙堆剖面图（列高折线），用于直观看到 45° 平滑斜坡 */
function drawProfile(canvas: HTMLCanvasElement, pr: any) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const cs = getComputedStyle(canvas);
  const primary = (cs.getPropertyValue('--m3-primary') || '#ffb254').trim();
  const cols = pr.heights.length;
  const maxH = Math.max(6, ...pr.heights);
  const sx = w / (cols - 1), sy = (h - 10) / maxH;
  const px = (i: number) => i * sx;
  const py = (v: number) => h - 3 - v * sy;

  // 底部基线
  ctx.globalAlpha = 0.16; ctx.strokeStyle = primary; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, h - 2.5); ctx.lineTo(w, h - 2.5); ctx.stroke();

  // 剖面填充 + 折线
  ctx.beginPath(); ctx.moveTo(0, h - 2);
  for (let i = 0; i < cols; i++) ctx.lineTo(px(i), py(pr.heights[i]));
  ctx.lineTo(w, h - 2); ctx.closePath();
  ctx.globalAlpha = 0.20; ctx.fillStyle = primary; ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < cols; i++) {
    const x = px(i), y = py(pr.heights[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.globalAlpha = 0.92; ctx.lineWidth = 1.6; ctx.strokeStyle = primary; ctx.stroke();

  // 最大高差标注（≤ 休止角即达标）
  ctx.globalAlpha = 0.85; ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'right'; ctx.fillStyle = primary;
  ctx.fillText('Δ' + pr.maxStep + ' / ' + pr.repose, w - 4, 11);
  ctx.globalAlpha = 1;
}

/** 第 5 轮：下 1~3 块预览队列（Setrixtui 按难度给 1~3 块 / lishuceo 3 槽位） */
function drawNextQueue(canvases: (HTMLCanvasElement | null)[], G: any) {
  const cnt = Math.max(1, Math.min(3, CFG.NEXT_PREVIEW_COUNT | 0));
  for (let i = 0; i < canvases.length; i++) {
    const c = canvases[i];
    if (!c) continue;
    const wrap = c.parentElement;
    if (wrap) wrap.style.display = i < cnt ? '' : 'none';
    const q = G.nextQueue && G.nextQueue[i];
    if (i < cnt && q) drawNextAt(c, q.shape, q.color);
    else drawNextAt(c, 0, 0);
  }
}

function modeText(G: any) {
  if (G.mode === 'timed') return '限时 ' + fmtTime(CFG.MODE_TIME_LIMIT_MS - G.modeElapsed);
  if (G.mode === 'clear40') return G.modeDone
    ? `横贯 ${G.stats.total}/${CFG.MODE_CLEAR_TARGET} · 达标 ${fmtTime(G.modeDoneAt)}`
    : `横贯 ${G.stats.total}/${CFG.MODE_CLEAR_TARGET}`;
  if (G.mode === 'zen') return '禅 ' + fmtTime(G.modeElapsed);
  return '无尽 ' + fmtTime(G.modeElapsed);
}

export default function App() {
  const boardRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const next2Ref = useRef<HTMLCanvasElement>(null);
  const next3Ref = useRef<HTMLCanvasElement>(null);
  const getNextCanvases = () => [nextRef.current, next2Ref.current, next3Ref.current];
  const holdRef = useRef<HTMLCanvasElement>(null);
  const profileCanvasRef = useRef<HTMLCanvasElement>(null);
  const sandRef = useRef<HTMLSpanElement>(null);
  const diagRef = useRef<HTMLParagraphElement>(null);
  const modeRef = useRef<HTMLSpanElement>(null);
  const reducedMotionRef = useRef<boolean>(INITIAL_PREFS.reducedMotion);
  const nearHintTimer = useRef<number | null>(null);
  const toastSeq = useRef(0);
  const keyRepeat = useRef<{ dir: number; delay: number | null; timer: number | null }>({ dir: 0, delay: null, timer: null });
  const engineRef = useRef<Engine | null>(null);
  /* 第 8 轮：物理质感动效层（纯附加，只读引擎状态，不参与判定） */
  const motionRef = useRef<PhysicsMotion | null>(null);
  if (!motionRef.current) motionRef.current = createPhysicsMotion();
  const motion = motionRef.current;
  const nudge = useCallback((kind: NudgeKind) => {
    const e = engineRef.current;
    if (e) motion.nudge(kind, e.G, e.R);
  }, [motion]);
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
  const [finalLifetime, setFinalLifetime] = useState<{ games: number; clears: number; grains: number; bestCombo: number; bestScore: number; bestBand: number } | null>(null);
  const [muted, setMuted] = useState<boolean>(() => AudioFX.isMuted());
  /* 第 9 轮：开源采样渲染的循环 BGM（与 SFX 分开关、低音量、随局暂停） */
  const [bgmOn, setBgmOn] = useState<boolean>(INITIAL_PREFS.bgm);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const [dark, setDark] = useState(INITIAL_PREFS.dark);
  const [seed, setSeed] = useState(INITIAL_PREFS.seed);
  const [about, setAbout] = useState(false);
  const [showTouch, setShowTouch] = useState(INITIAL_PREFS.showTouch);
  /* R12：紧凑首屏开关（收掉非局内必要的常驻层） */
  const [compact, setCompact] = useState(INITIAL_PREFS.compact);
  const [difficulty, setDifficulty] = useState(INITIAL_PREFS.difficulty);
  const [useBag, setUseBag] = useState(INITIAL_PREFS.useBag);
  const [reducedMotion, setReducedMotion] = useState(INITIAL_PREFS.reducedMotion);
  const [arr, setArr] = useState<number>(CFG.KEY_ARR_MS);
  const [repose, setRepose] = useState<number>(CFG.SAND_REPOSE);
  const [substeps, setSubsteps] = useState<number>(CFG.SAND_SUBSTEPS);
  const [classicSand, setClassicSand] = useState<boolean>(false);
  const [mode, setMode] = useState<string>(INITIAL_PREFS.mode);
  const [palette, setPalette] = useState<string>(INITIAL_PREFS.palette);
  const [previewCount, setPreviewCount] = useState<number>(INITIAL_PREFS.previewCount);
  const [dupChance, setDupChance] = useState<number>(CFG.DUP_CHANCE);
  const [autoplay, setAutoplay] = useState<boolean>(CFG.AUTOPLAY);
  const [autoRestart, setAutoRestart] = useState<boolean>(CFG.AUTO_RESTART);
  const [rowShuffle, setRowShuffle] = useState<boolean>(CFG.SAND_ROW_SHUFFLE);
  const [noTunnel, setNoTunnel] = useState<boolean>(CFG.SAND_NO_TUNNEL);
  const [scores, setScores] = useState<ScoreEntry[]>([]);
  const [shareCode, setShareCode] = useState<string>('');
  const [finalMs, setFinalMs] = useState<number>(0);
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [sheetTab, setSheetTab] = useState<string>('play');
  const [toasts, setToasts] = useState<{ key: number; title: string; desc: string }[]>([]);
  const [nearHint, setNearHint] = useState('');
  const [liveMsg, setLiveMsg] = useState('');
  const [tipIndex, setTipIndex] = useState(0);
  const [gravityStart, setGravityStart] = useState<number>(CFG.GRAVITY_START_MS);
  const [gravityStep, setGravityStep] = useState<number>(CFG.GRAVITY_STEP_MS);
  const [comboWindow, setComboWindow] = useState<number>(CFG.COMBO_WINDOW_MS / 1000);
  const [minGrains, setMinGrains] = useState<number>(CFG.CLEAR_MIN_GRAINS);
  const [diagonal, setDiagonal] = useState<boolean>(CFG.CLEAR_DIAGONAL);
  /* 第 7 轮：色彩方案 / 系统动态色 / 图片取色 */
  const [variant, setVariant] = useState<ThemeVariant>(
    (INITIAL_PREFS.variant as ThemeVariant) || 'tonal_spot');
  const [monet, setMonet] = useState<SystemColors | null>(null);
  const [useSystemRoles, setUseSystemRoles] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [labSeed, setLabSeed] = useState<string | null>(null);
  const [labBusy, setLabBusy] = useState<boolean>(false);

  const setOverlay = useCallback((k: OverlayKind) => {
    overlayRef.current = k;
    setOverlayState(k);
  }, []);

  const theme: M3ThemeTokens = useMemo(
    () => buildM3Theme(seed, variant, dark), [seed, variant, dark]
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
    /* 第 7 轮：原生 Monet 完整角色优先于 HCT 派生（用户开启时） */
    ...(useSystemRoles && monet && (dark ? monet.dark : monet.light)
      ? rolesToCssVars((dark ? monet.dark : monet.light)!) : {}),
  } as React.CSSProperties;

  /* ---------------- 引擎与主循环（只挂载一次） ---------------- */
  useEffect(() => {
    const board = boardRef.current!;
    const next = nextRef.current!;
    const R = Renderer.create(board);
    const G = Game.create({
      onSpawn: () => {
        drawNextQueue([nextRef.current, next2Ref.current, next3Ref.current], G);
        if (holdRef.current) drawHold(holdRef.current, G);
      },
      onHold: () => { if (holdRef.current) drawHold(holdRef.current, G); },
      onClear: () => setLiveMsg('完成一次横贯消除'),
      onModeDone: (m: { target: number; ms: number }) => {
        const key = ++toastSeq.current;
        setToasts(prev => [...prev.slice(-2),
          { key, title: `${m.target} 横贯达标`, desc: `用时 ${fmtTime(m.ms)}，继续冲分` }]);
        setLiveMsg(`${m.target} 横贯达标，用时 ${fmtTime(m.ms)}`);
        window.setTimeout(() => setToasts(prev => prev.filter(t => t.key !== key)), 3800);
      },
      onZenRelief: () => setLiveMsg('禅模式：顶部削平，沙继续流动'),
      onMilestone: (m: { title: string; desc: string }) => {
        const key = ++toastSeq.current;
        setToasts(prev => [...prev.slice(-2), { key, title: m.title, desc: m.desc }]);
        setLiveMsg(`里程碑：${m.title}。${m.desc}`);
        window.setTimeout(() => setToasts(prev => prev.filter(t => t.key !== key)), 3800);
      },
      onNearSpan: (prog: { pct: number }) => {
        const left = CFG.COLS - Math.round(prog.pct * CFG.COLS);
        setNearHint(`还差 ${left} 列就横贯！`);
        setLiveMsg(`横贯临界，还差 ${left} 列`);
        if (nearHintTimer.current) clearTimeout(nearHintTimer.current);
        nearHintTimer.current = window.setTimeout(() => setNearHint(''), 2400);
      },
      onOver: (g: any) => {
        setFinalScore(g.score);
        setFinalStats({ ...g.stats });
        setFinalLifetime({ ...g.lifetime });
        setFinalMs(g.modeElapsed);
        /* 第 5 轮：按模式记录本地榜 + 生成成绩分享码 */
        const entry: ScoreEntry = {
          score: g.score, mode: g.mode, difficulty: loadPrefs().difficulty,
          ms: g.modeElapsed, clears: g.stats.total, maxCombo: g.stats.maxCombo,
          date: new Date().toISOString().slice(0, 10),
        };
        saveScore(entry);
        setScores(topScores(g.mode));
        setShareCode(makeShareCode(entry));
        setOverlay('over');
        if (CFG.AUTO_RESTART && CFG.AUTOPLAY) {
          window.setTimeout(() => {
            Game.start(G);
            drawNextQueue([nextRef.current, next2Ref.current, next3Ref.current], G);
            setOverlay(null);
          }, 900);
        }
      },
    });
    engineRef.current = { R, G };
    /* 只读调试句柄：供浏览器实证构造场景，不参与 UI 逻辑 */
    motion.setReduced(reducedMotionRef.current);
    motion.reset();
    (window as any).__SANDTRIX__ = { get G() { return G; }, CFG, Grid, Game, Renderer, FX, AudioFX,
      get motion() { return motion; }, get motionStats() { return motion.stats; },
      get bgm() { return bgmRef.current; } };
    drawNextQueue([nextRef.current, next2Ref.current, next3Ref.current], G);
    if (holdRef.current) drawHold(holdRef.current, G);

    let last = performance.now();
    let raf = 0;
    let lastState = '';
    const cache = { score: -1, best: -1, level: -1, combo: -1, prog: -1, clears: -1, sand: '', mode: '' };
    let profAcc = 0;

    const frame = (ts: number) => {
      const dt = Math.min(50, ts - last);
      last = ts;
      Game.update(G, dt);
      motion.observe(G, dt, R);
      const nearPct = (CFG.COLS - CFG.NEAR_SPAN_COLS) / CFG.COLS;
      Renderer.render(R, G.grid, G.piece, {
        time: G.time, shake: G.shake, dangerRatio: G.dangerRatio,
        progress: G.progress, showGhost: CFG.SHOW_GHOST,
        nearSpan: G.progress.pct >= nearPct && G.progress.pct < 1,
        reducedMotion: reducedMotionRef.current,
      });
      motion.draw(R.ctx, R);
      FX.update(dt / 1000);
      R.ctx.save();
      R.ctx.translate(R.PAD, R.PAD);
      FX.draw(R.ctx);
      R.ctx.restore();

      /* HUD 直接写 DOM，避免 60fps React 重渲染（与原版 hudCache 同思路） */
      if (cache.score !== G.score) {
        const grew = G.score > cache.score && cache.score >= 0;
        cache.score = G.score;
        if (scoreRef.current) {
          scoreRef.current.textContent = String(G.score);
          /* R8：数值像被冲击顶起一样弹一下，弹簧曲线回落；减弱动效时跳过 */
          if (grew && !reducedMotionRef.current) {
            try {
              scoreRef.current.animate(
                [{ transform: 'scale(1.16)' }, { transform: 'scale(.975)' }, { transform: 'scale(1)' }],
                { duration: 300, easing: 'cubic-bezier(.22, 1.32, .36, 1)' });
            } catch { /* WAAPI 不可用时静默降级 */ }
          }
        }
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
        if (comboShow > 1 && !reducedMotionRef.current && comboChipRef.current) {
          try {
            comboChipRef.current.animate(
              [{ transform: 'scale(1.1)' }, { transform: 'scale(.98)' }, { transform: 'scale(1.05)' }],
              { duration: 340, easing: 'cubic-bezier(.22, 1.32, .36, 1)' });
          } catch { /* 静默降级 */ }
        }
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
      /* 第 4 轮：沙堆剖面诊断（节流 180ms，避免每帧全盘扫描） */
      profAcc += dt;
      if (profAcc >= 180) {
        profAcc = 0;
        const pr = Grid.profile(G.grid);
        const sandTxt = '坡度 ' + pr.maxStep + ' · ' + (pr.stable ? '稳定' : '流动中');
        if (cache.sand !== sandTxt) {
          cache.sand = sandTxt;
          if (sandRef.current) sandRef.current.textContent = sandTxt;
        }
        if (diagRef.current) {
          diagRef.current.textContent = '悬空 ' + pr.floating + ' · 孔洞 ' + pr.holes +
            ' · 覆盖 ' + pr.span + '/' + CFG.COLS + ' 列 · ' + pr.total + ' 粒';
        }
        if (profileCanvasRef.current) drawProfile(profileCanvasRef.current, pr);
      }
      const mtxt = modeText(G);
      if (cache.mode !== mtxt) {
        cache.mode = mtxt;
        if (modeRef.current) modeRef.current.textContent = mtxt;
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

  /* ---------------- 第 9 轮：BGM 循环播放联动 ----------------
     浏览器自动播放策略：只在「开始游戏」这类用户手势之后才 play()；
     volume 0.36 使 BGM 垫在 SFX（AudioFX 峰值 0.2）之下，长时间听不闹心。 */
  const syncBgm = useCallback(() => {
    const a = bgmRef.current;
    if (!a) return;
    a.volume = 0.36;   // DOM 属性，非 React prop；垫在 SFX 之下
    const e = engineRef.current;
    const shouldPlay = !!bgmOn && !document.hidden && e?.G.state === 'playing';
    if (shouldPlay) {
      if (a.paused) { try { void a.play().catch(() => {}); } catch { /* 静默降级 */ } }
    } else if (!a.paused) {
      a.pause();
    }
  }, [bgmOn]);

  useEffect(() => { syncBgm(); }, [syncBgm, gameState]);
  useEffect(() => {
    const h = () => syncBgm();
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, [syncBgm]);

  /* ---------------- 动作 ---------------- */
  const startGame = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    AudioFX.unlock();
    AudioFX.start();
    Game.start(e.G);
    drawNextQueue(getNextCanvases(), e.G);
    if (holdRef.current) drawHold(holdRef.current, e.G);
    setToasts([]);
    setNearHint('');
    setTipIndex(0);
    setLiveMsg('游戏开始，让同色沙带接通左右墙');
    setOverlay(null);
  }, [setOverlay]);

  const togglePause = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    if (e.G.state === 'playing') {
      Game.pause(e.G);
      setLiveMsg('已暂停');
      setOverlay('paused');
    } else if (e.G.state === 'paused') {
      Game.resume(e.G);
      setLiveMsg('继续游戏');
      setOverlay(null);
    }
  }, [setOverlay]);

  const toggleMute = useCallback(() => {
    setMuted(AudioFX.toggle());
  }, []);

  const restart = useCallback(() => startGame(), [startGame]);

  const doHold = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    if (Game.hold(e.G)) {
      nudge('hold');
      if (holdRef.current) drawHold(holdRef.current, e.G);
      drawNextQueue(getNextCanvases(), e.G);
    }
  }, []);

  /* ---------------- 键盘（第 3 轮：DAS/ARR 连发 + C 暂存） ---------------- */
  useEffect(() => {
    const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '];
    const stopRepeat = () => {
      const kr = keyRepeat.current;
      if (kr.delay) { clearTimeout(kr.delay); kr.delay = null; }
      if (kr.timer) { clearInterval(kr.timer); kr.timer = null; }
      kr.dir = 0;
    };
    const startRepeat = (dir: number) => {
      const kr = keyRepeat.current;
      if (kr.dir === dir && (kr.delay || kr.timer)) return;
      stopRepeat();
      kr.dir = dir;
      kr.delay = window.setTimeout(() => {
        kr.delay = null;
        kr.timer = window.setInterval(() => {
          const e2 = engineRef.current;
          if (e2 && e2.G.state === 'playing') { Game.move(e2.G, dir); nudge(dir < 0 ? 'left' : 'right'); }
        }, CFG.KEY_ARR_MS);
      }, CFG.KEY_DAS_MS);
    };
    const onDown = (ev: KeyboardEvent) => {
      const e = engineRef.current;
      if (!e) return;
      const G = e.G;
      const key = ev.key;
      if (G.state === 'playing' && MOVE_KEYS.indexOf(key) !== -1) ev.preventDefault();
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        if (!ev.repeat) { Game.move(G, -1); nudge('left'); startRepeat(-1); }
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        if (!ev.repeat) { Game.move(G, 1); nudge('right'); startRepeat(1); }
      } else if (key === 'ArrowUp' || key === 'w' || key === 'W' || key === 'x' || key === 'X') {
        if (!ev.repeat) { Game.rotate(G); nudge('rotate'); }
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') G.softDrop = true;
      else if (key === ' ') { if (!ev.repeat) { Game.hardDrop(G); nudge('slam'); } }
      else if (key === 'c' || key === 'C' || key === 'Shift') { if (!ev.repeat) doHold(); }
      else if (key === 'p' || key === 'P') togglePause();
      else if (key === 'm' || key === 'M') toggleMute();
      else if (key === 'r' || key === 'R') restart();
      else if (key === 'Enter') {
        if (G.state === 'menu' || G.state === 'over') restart();
        else if (G.state === 'paused') togglePause();
      } else if (key === 'Escape') { setAbout(false); setSheetOpen(false); stopRepeat(); }
    };
    const onUp = (ev: KeyboardEvent) => {
      const e = engineRef.current;
      if (!e) return;
      if (['ArrowDown', 's', 'S'].indexOf(ev.key) !== -1) e.G.softDrop = false;
      if (['ArrowLeft', 'a', 'A', 'ArrowRight', 'd', 'D'].indexOf(ev.key) !== -1) stopRepeat();
    };
    document.addEventListener('keydown', onDown);
    document.addEventListener('keyup', onUp);
    return () => {
      document.removeEventListener('keydown', onDown);
      document.removeEventListener('keyup', onUp);
      stopRepeat();
    };
  }, [togglePause, toggleMute, restart, doHold, nudge]);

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

  /* ---------------- 第 3 轮：难度 / 形状袋 / 动效 / 连发 ---------------- */
  const applyDifficulty = useCallback((id: string) => {
    const d = DIFFICULTIES.find(x => x.id === id) || DIFFICULTIES[1];
    CFG.GRAVITY_START_MS = d.gravity;
    CFG.GRAVITY_STEP_MS = d.step;
    CFG.COMBO_WINDOW_MS = Math.round(d.combo * 1000);
    setGravityStart(d.gravity); setGravityStep(d.step); setComboWindow(d.combo);
    setDifficulty(id);
    const e = engineRef.current;
    if (e) e.G.gravMs = Math.max(CFG.GRAVITY_MIN_MS, d.gravity - (e.G.level - 1) * d.step);
  }, []);
  const applyBag = useCallback((v: boolean) => {
    CFG.USE_7BAG = v; setUseBag(v);
  }, []);
  const applyReduced = useCallback((v: boolean) => {
    CFG.REDUCED_MOTION = v; reducedMotionRef.current = v; motion.setReduced(v); setReducedMotion(v);
  }, [motion]);
  const applyArr = useCallback((v: number) => {
    CFG.KEY_ARR_MS = v; setArr(v);
  }, []);
  /* 第 4 轮：流沙物理调参 */
  const applyRepose = useCallback((v: number) => {
    CFG.SAND_REPOSE = v; setRepose(v);
  }, []);
  const applySubsteps = useCallback((v: number) => {
    CFG.SAND_SUBSTEPS = v; setSubsteps(v);
  }, []);
  const applyClassicSand = useCallback((v: boolean) => {
    CFG.SAND_MODE = v ? 'classic' : 'repose';
    setClassicSand(v);
  }, []);

  /* ---------------- 第 5 轮：模式 / 调色板 / 预览 / Bot / 物理细节 ---------------- */
  const applyMode = useCallback((id: string) => {
    CFG.MODE = id; setMode(id);
    setLiveMsg('对局模式：' + (MODES.find(m => m.id === id)?.name || id) + '（下一局生效）');
  }, []);
  const applyPaletteD = useCallback((id: string) => {
    appPalette(id); setPalette(id);
  }, []);
  const applyPreviewCount = useCallback((v: number) => {
    CFG.NEXT_PREVIEW_COUNT = v; setPreviewCount(v);
    const e = engineRef.current;
    if (e) { Game.refillQueue(e.G); drawNextQueue(getNextCanvases(), e.G); }
  }, []);
  const applyDup = useCallback((v: number) => { CFG.DUP_CHANCE = v; setDupChance(v); }, []);
  const applyAutoplay = useCallback((v: boolean) => { CFG.AUTOPLAY = v; setAutoplay(v); }, []);
  const applyAutoRestart = useCallback((v: boolean) => { CFG.AUTO_RESTART = v; setAutoRestart(v); }, []);
  const applyRowShuffle = useCallback((v: boolean) => { CFG.SAND_ROW_SHUFFLE = v; setRowShuffle(v); }, []);
  const applyNoTunnel = useCallback((v: boolean) => { CFG.SAND_NO_TUNNEL = v; setNoTunnel(v); }, []);

  /* 第 6 轮：按安卓习惯把管理项收进底部设置页，主区只留对局内容 */
  const openSheet = useCallback((tab: string) => {
    setSheetTab(tab);
    setSheetOpen(true);
    setLiveMsg('设置：' + (SHEET_TABS.find(t => t.id === tab)?.name || tab));
  }, []);

  /* ---------------- 第 7 轮：主题色插件 / 图片取色 / 返回键穿透 ---------------- */
  const readSystemColors = useCallback(async (apply = true) => {
    const r = await probeSystemColors();
    setMonet(r);
    if (apply && r.available) {
      if (r.seedHex) setSeed(r.seedHex);
      if (r.isDark !== undefined) setDark(r.isDark);
      setUseSystemRoles(r.source === 'monet');
    }
    setLiveMsg('系统色：' + r.label);
    return r;
  }, []);

  const onPickImage = useCallback(async (file: File | null) => {
    if (!file) return;
    setLabBusy(true);
    try {
      const a = await analyzeImage(file);
      setAnalysis(a);
      setLabSeed(a.dominant);
      setLiveMsg('已识别 ' + a.seeds.length + ' 个候选主题色，主色 ' + a.dominant);
    } catch {
      setLiveMsg('图片无法解析，换一张试试');
    } finally { setLabBusy(false); }
  }, []);

  const applyLabSeed = useCallback((hex: string) => {
    setLabSeed(hex);
    setSeed(hex);
    setUseSystemRoles(false);
    setLiveMsg('色彩方案已应用：' + hex + ' · ' + (SCHEME_VARIANTS.find(v => v.id === variant)?.name || variant));
  }, [variant]);

  /* 原生桥存在时自动探测系统动态色；浏览器里保持默认种子，不改变既有行为 */
  useEffect(() => {
    if ((window as any).Capacitor?.isNativePlatform) readSystemColors(true);
    else probeSystemColors().then(setMonet);
  }, [readSystemColors]);

  /* 壁纸变化：回前台重新读一次系统色（插件 README 的建议路径） */
  useEffect(() => {
    const h = () => {
      if (!document.hidden && (window as any).Capacitor?.isNativePlatform) readSystemColors(false).then(r => {
        setMonet(r);
        if (useSystemRoles && r.light && r.dark) setLiveMsg('系统色板已刷新');
      });
    };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, [readSystemColors, useSystemRoles]);

  /* 返回键穿透：原生 onBackPressed 先问 Web 层，消费则不再回落原生 */
  useEffect(() => installBackPassthrough((source) => {
    if (sheetOpen) { setSheetOpen(false); return true; }
    if (about) { setAbout(false); return true; }
    if (source !== 'popstate' && window.history.length > 1) { window.history.back(); return true; }
    return false;
  }), [sheetOpen, about]);

  const copyShare = useCallback(() => {
    if (!shareCode) return;
    try { navigator.clipboard?.writeText(shareCode); setLiveMsg('成绩分享码已复制'); }
    catch (e) { setLiveMsg('分享码：' + shareCode); }
  }, [shareCode]);

  /* ---------------- 偏好持久化（不含判定参数，每局从默认开始） ---------------- */
  useEffect(() => {
    savePrefs({ dark, seed, difficulty, useBag, reducedMotion, showTouch,
      mode, palette, previewCount, variant, bgm: bgmOn, compact });
  }, [dark, seed, difficulty, useBag, reducedMotion, showTouch, mode, palette, previewCount, variant, bgmOn, compact]);

  /* ---------------- 切到后台自动暂停 ---------------- */
  useEffect(() => {
    const h = () => {
      if (document.hidden && engineRef.current?.G.state === 'playing') {
        Game.pause(engineRef.current.G);
        setOverlay('paused');
      }
    };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, [setOverlay]);

  /* ---------------- 引导提示轮播 ---------------- */
  useEffect(() => {
    const id = window.setInterval(() => setTipIndex(i => (i + 1) % TIPS.length), 4600);
    return () => clearInterval(id);
  }, []);

  /* ---------------- 棋盘滑动手势 ---------------- */
  useEffect(() => {
    const c = boardRef.current;
    if (!c) return;
    let sx = 0, sy = 0, lastX = 0, horizontal = false, acted = false, active = false;
    const down = (ev: PointerEvent) => {
      sx = ev.clientX; sy = ev.clientY; lastX = ev.clientX;
      horizontal = false; acted = false; active = true;
      AudioFX.unlock();
    };
    const move = (ev: PointerEvent) => {
      /* 只在「按下之后」才响应：否则鼠标悬停经过棋盘就会把沙块推走 */
      if (!active) return;
      const steps = Math.trunc((ev.clientX - lastX) / 26);
      if (steps === 0) return;
      const e = engineRef.current;
      if (!e || e.G.state !== 'playing') return;
      const n = Math.min(6, Math.abs(steps));
      for (let i = 0; i < n; i++) Game.move(e.G, Math.sign(steps));
      nudge(steps < 0 ? 'left' : 'right');
      lastX += steps * 26;
      horizontal = true;
      AudioFX.swipe();
    };
    const up = (ev: PointerEvent) => {
      active = false;
      if (acted) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      const e = engineRef.current;
      if (!e || e.G.state !== 'playing') return;
      if (!horizontal && dy <= -40 && Math.abs(dy) > Math.abs(dx)) {
        Game.rotate(e.G); nudge('rotate'); AudioFX.swipe(); acted = true;
      } else if (!horizontal && dy >= 48 && Math.abs(dy) > Math.abs(dx)) {
        Game.hardDrop(e.G); nudge('slam'); AudioFX.swipe(); acted = true;
      }
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    return () => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
    };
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
    left: bindHold(() => { if (engine.current) { Game.move(engine.current.G, -1); nudge('left'); } }, 70),
    right: bindHold(() => { if (engine.current) { Game.move(engine.current.G, 1); nudge('right'); } }, 70),
    rot: bindHold(() => { if (engine.current) { Game.rotate(engine.current.G); nudge('rotate'); } }),
    down: bindHold(() => { if (engine.current) engine.current.G.softDrop = true; }, 0,
      () => { if (engine.current) engine.current.G.softDrop = false; }),
    drop: bindHold(() => { if (engine.current) { Game.hardDrop(engine.current.G); nudge('slam'); } }),
  };

  return (
    <div className="stx-root" style={themeStyle}
      data-theme={dark ? 'dark' : 'light'}
      data-reduced={reducedMotion ? 'true' : 'false'}
      data-compact={compact ? 'true' : 'false'}>
      {/* 第 9 轮：36.57s 无缝循环 BGM，ogg 主用（vorbis 原生 gapless）/ mp3 回退，
          preload=none 不拖首屏，volume 0.36 垫在 SFX 之下 */}
      <audio ref={bgmRef} loop preload="none"
        aria-hidden="true" data-bgm="sandtrix" data-volume="0.36">
        <source src={withBasePath('audio/sandtrix-bgm.ogg')} type="audio/ogg" />
        <source src={withBasePath('audio/sandtrix-bgm.mp3')} type="audio/mpeg" />
      </audio>
      <div className="stx-shell">

        {/* ---------- 第 6 轮：M3 small top app bar ----------
            刻意不采用「应用图标 + 大标签标题」的开场头：从图标启动后应直接看到内容。
            这里只有一行小标题与必要操作图标，无 launcher icon、无 large/medium 折叠标题。 */}
        <header className="stx-appbar">
          <span className="stx-appbar-label">流沙方块</span>
          <div className="stx-appbar-actions">
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel={gameState === 'paused' ? '继续' : '暂停'} onClick={togglePause} {...ripple}>
              {gameState === 'paused' ? <Play size={18} /> : <Pause size={18} />}
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel="重新开始" onClick={restart} {...ripple}>
              <RotateCcw size={18} />
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel="切换音效" onClick={toggleMute} {...ripple}>
              <Volume2 size={18} />
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel={dark ? '切换浅色主题' : '切换深色主题'}
              onClick={() => setDark(d => !d)} {...ripple}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel="打开取色" onClick={() => openSheet('color')} {...ripple}>
              <ImagePlus size={18} />
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel="打开设置" onClick={() => openSheet('play')} {...ripple}>
              <Sliders size={18} />
            </AospRippleSurface>
            <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
              ariaLabel="关于与迁移说明" onClick={() => setAbout(true)} {...ripple}>
              <FileText size={18} />
            </AospRippleSurface>
          </div>
        </header>

        {/* ---------- HUD ---------- */}
        {/* R12 · B1：次指标小字不再透明底，统一落到 --m3-surface-container 纯色底板，
            与半透明模糊层（.stx-overlay / AmbientBackdrop 同源）解耦，零渐变。 */}
        <section className="stx-hud" aria-label="计分板" data-stx-solid-base="true">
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
          <div className="stx-chip stx-sand-chip">
            <span className="stx-chip-label">沙堆</span>
            <span className="stx-chip-value stx-sand" ref={sandRef}>坡度 0 · 稳定</span>
          </div>
          <div className="stx-chip">
            <span className="stx-chip-label">消除</span>
            <span className="stx-chip-value" ref={clearsRef}>0</span>
          </div>
          <div className="stx-chip stx-mode-chip">
            <span className="stx-chip-label">模式</span>
            <span className="stx-chip-value stx-mode" ref={modeRef}>无尽 00:00</span>
          </div>
          <div className="stx-chip stx-state-chip">
            <span className="stx-chip-label">状态</span>
            <span className="stx-chip-value stx-state">
              {gameState === 'playing' ? (autoplay ? '自动演示' : '航行中') : gameState === 'paused' ? '已暂停' : gameState === 'over' ? '流沙停息' : '待启航'}
            </span>
          </div>
        </section>

        {/* ---------- 第 3 轮：引导提示条 ---------- */}
        {gameState === 'playing' && !overlay && (
          <div className="stx-tipbar" aria-hidden="true">
            <span className="stx-tip-icon"><Hand size={15} /></span>
            <span key={tipIndex} className="stx-tip-text">{TIPS[tipIndex]}</span>
            <span className="stx-tip-dots">
              {TIPS.map((_, i) => <i key={i} className={i === tipIndex ? 'on' : ''} />)}
            </span>
          </div>
        )}
        {nearHint && !overlay && (
          <div className="stx-near-hint" role="status"><Bolt size={15} /> {nearHint}</div>
        )}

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
                        <li><Check size={14} /><span>同色沙粒<b>从左墙连到右墙</b>，整带消散</span></li>
                        <li><Check size={14} /><span>可斜角相连、可起伏；<b>只碰底部不算</b></span></li>
                        <li><Check size={14} /><span>落地后迅速摊成<b>45° 平滑斜状沙堆</b>，峭差自动回填</span></li>
                        <li><Check size={14} /><span>底部光带显示横贯进度，连续横贯触发<b>连锁倍率</b></span></li>
                        <li><Check size={14} /><span>沙堆漫过顶端<b>红色警戒线</b>即告失败</span></li>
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
                      {finalLifetime && (
                        <p className="stx-ov-lifetime">生涯 {finalLifetime.games} 局 · 累计横贯 {finalLifetime.clears} 次 ·
                          历史最大带 {finalLifetime.bestBand} 粒 · 最高连锁 x{finalLifetime.bestCombo}</p>
                      )}
                      <p className="stx-ov-lifetime">本局用时 {fmtTime(finalMs)} · 模式 {MODES.find(m => m.id === mode)?.name}</p>
                      {scores.length > 0 && (
                        <div className="stx-ov-board">
                          <p className="stx-ov-board-title"><Star size={13} /> 本模式前 {scores.length} 局</p>
                          {scores.map((sc, i) => (
                            <p className="stx-ov-board-row" key={i}>#{i + 1} <b>{sc.score}</b> 分 · {fmtTime(sc.ms)} · {sc.clears} 横贯</p>
                          ))}
                        </div>
                      )}
                      {shareCode && (
                        <div className="stx-ov-share">
                          <code>{shareCode}</code>
                          <AospRippleSurface className="stx-icon-btn" role="button" tabIndex={0}
                            ariaLabel="复制分享码" onClick={copyShare} {...ripple}><Copy size={16} /></AospRippleSurface>
                        </div>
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
          {/* ---------- 第 6 轮：常驻支持面板（只放局内信息，不再是管理长列） ---------- */}
          <aside className="stx-support" aria-label="局内信息">
            <div className="stx-card stx-next-card">
              <div className="stx-card-head"><h3>下 {previewCount} 块</h3><span className="stx-card-badge">NEXT</span></div>
              <div className="stx-next-row">
                <div className="stx-next-slot"><canvas ref={nextRef} id="next-canvas" width="96" height="72" className="stx-next" /></div>
                <div className="stx-next-slot"><canvas ref={next2Ref} width="96" height="72" className="stx-next" /></div>
                <div className="stx-next-slot"><canvas ref={next3Ref} width="96" height="72" className="stx-next" /></div>
              </div>
            </div>

            <div className="stx-card stx-hold-card">
              <div className="stx-card-head"><h3>暂存</h3><span className="stx-card-badge">C</span></div>
              <canvas ref={holdRef} id="hold-canvas" width="96" height="72" className="stx-next" />
              <AospRippleSurface className="stx-hold-btn" role="button" tabIndex={0}
                ariaLabel="暂存当前方块" onClick={doHold} {...ripple}>
                <Archive size={15} /> 暂存 / 交换
              </AospRippleSurface>
            </div>

            <div className="stx-card stx-sand-card">
              <div className="stx-card-head"><h3>沙堆剖面</h3><Sliders size={16} /></div>
              <canvas ref={profileCanvasRef} id="sand-profile" width="208" height="64" className="stx-profile" />
              <p className="stx-sand-diag" ref={diagRef}>悬空 0 · 孔洞 0 · 覆盖 0/52 列 · 0 粒</p>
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

        {/* ---------- 第 6 轮：M3 navigation bar（3 个目的地） ---------- */}
        <nav className="stx-navbar" aria-label="主导航">
          <AospRippleSurface className="stx-nav-item active" role="button" tabIndex={0}
            ariaLabel="导航 对局" onClick={() => { setSheetOpen(false); boardRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }} {...ripple}>
            <Play size={20} /> 对局
          </AospRippleSurface>
          <AospRippleSurface className="stx-nav-item" role="button" tabIndex={0}
            ariaLabel="导航 设置" onClick={() => openSheet('play')} {...ripple}>
            <Sliders size={20} /> 设置
          </AospRippleSurface>
          <AospRippleSurface className="stx-nav-item" role="button" tabIndex={0}
            ariaLabel="导航 关于" onClick={() => setAbout(true)} {...ripple}>
            <FileText size={20} /> 关于
          </AospRippleSurface>
        </nav>
      </div>

      {/* ---------- 第 6 轮：M3 modal bottom sheet（设置分组） ----------
          管理项不再堆在右侧长列里：三个 primary tab 分组，底页限高内滚，
          从底部滑入、带 drag handle 与 scrim，Escape / 点击遮罩 / 关闭按钮均可收起。 */}
      <div className={'stx-sheet-backdrop' + (sheetOpen ? ' open' : '')}
        aria-hidden={!sheetOpen} onClick={() => setSheetOpen(false)}>
          <section className="stx-sheet" role="dialog" aria-modal="true" aria-label="设置"
            onClick={ev => ev.stopPropagation()}>
            <div className="stx-sheet-handle" aria-hidden="true" />
            <div className="stx-sheet-head">
              <h2 className="stx-sheet-title">设置</h2>
              <AospRippleSurface className="stx-icon-btn stx-icon-btn-sm" role="button" tabIndex={0}
                ariaLabel="关闭设置" onClick={() => setSheetOpen(false)} {...ripple}><X size={18} /></AospRippleSurface>
            </div>
            <div className="stx-sheet-tabs" role="tablist" aria-label="设置分组">
              {SHEET_TABS.map(t => (
                <AospRippleSurface key={t.id}
                  className={'stx-sheet-tab' + (sheetTab === t.id ? ' active' : '')}
                  role="tab" tabIndex={0} aria-selected={sheetTab === t.id}
                  ariaLabel={'设置分组 ' + t.name} onClick={() => setSheetTab(t.id)} {...ripple}>
                  <t.icon size={16} /> {t.name}
                </AospRippleSurface>
              ))}
            </div>
            <div className="stx-sheet-body">
              <div className="stx-sheet-page" style={{ display: sheetTab === 'play' ? undefined : 'none' }}>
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
                <span className="stx-switch-label"><Menu size={15} /> 紧凑首屏</span>
                <AospExpressiveSwitch
                  checked={compact} onChange={setCompact}
                  ariaLabel="紧凑首屏开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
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
                <span className="stx-switch-label"><Star size={15} /> 背景音乐</span>
                <AospExpressiveSwitch
                  checked={bgmOn} onChange={setBgmOn}
                  ariaLabel="背景音乐开关" showIcons {...ripple}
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
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Shuffle size={15} /> 7-bag 形状袋</span>
                <AospExpressiveSwitch
                  checked={useBag} onChange={applyBag}
                  ariaLabel="7-bag 形状袋开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Clock size={15} /> 减弱动效</span>
                <AospExpressiveSwitch
                  checked={reducedMotion} onChange={applyReduced}
                  ariaLabel="减弱动效开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
            </div>

            <div className="stx-card">
              <div className="stx-card-head"><h3>难度预设</h3><SkipForward size={16} /></div>
              <div className="stx-diff-row">
                {DIFFICULTIES.map(d => (
                  <AospRippleSurface key={d.id}
                    className={'stx-diff-btn' + (difficulty === d.id ? ' active' : '')}
                    role="button" tabIndex={0} ariaLabel={'难度 ' + d.name}
                    onClick={() => applyDifficulty(d.id)} {...ripple}>
                    <d.icon size={15} /> {d.name}
                  </AospRippleSurface>
                ))}
              </div>
              <p className="stx-card-note stx-card-note-tight">一键切换起始节奏、提速步长与连锁窗口；偏好会记住。</p>
            </div>

            <div className="stx-card">
              <div className="stx-card-head"><h3>对局模式</h3><SkipForward size={16} /></div>
              <div className="stx-mode-row">
                {MODES.map(m => (
                  <AospRippleSurface key={m.id}
                    className={'stx-mode-btn' + (mode === m.id ? ' active' : '')}
                    role="button" tabIndex={0} ariaLabel={'对局模式 ' + m.name}
                    onClick={() => applyMode(m.id)} {...ripple}>
                    <m.icon size={15} /> {m.name}
                  </AospRippleSurface>
                ))}
              </div>
              <p className="stx-card-note stx-card-note-tight">
                {MODES.find(m => m.id === mode)?.hint} · 与难度预设正交，下一局生效
                （来源 Setrixtui 的 -m endless / timed / clear40）
              </p>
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
              <AospExpressiveSlider label="按键连发间隔" value={arr} min={20} max={120} step={5}
                unit="ms" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyArr} />
              <p className="stx-card-note stx-card-note-tight">沙堆静止 3 帧后才判定；落点阴影与底部光带辅助对齐左右墙。</p>
            </div>
              </div>
              <div className="stx-sheet-page" style={{ display: sheetTab === 'physics' ? undefined : 'none' }}>
                <p className="stx-sheet-lead">沙粒物理的高级调参；常驻剖面诊断在棋盘右侧。</p>
            <div className="stx-card">
              <div className="stx-card-head"><h3>自动化与实验</h3><Bolt size={16} /></div>
              <AospExpressiveSlider label="休止角档位" value={repose} min={1} max={3} step={1}
                unit="格" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyRepose} />
              <AospExpressiveSlider label="松弛子步" value={substeps} min={1} max={4} step={1}
                unit="步" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applySubsteps} />
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Heart size={15} /> 经典随机沙</span>
                <AospExpressiveSwitch
                  checked={classicSand} onChange={applyClassicSand}
                  ariaLabel="经典随机沙开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
              <p className="stx-card-note stx-card-note-tight">默认确定性下散：朝更低谷滑、沿 45° 连续滚落、峭差回填。打开「经典随机沙」可 A/B 对照旧物理。</p>
              <AospExpressiveSlider label="预览块数" value={previewCount} min={1} max={3} step={1}
                unit="块" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyPreviewCount} />
              <AospExpressiveSlider label="颜色重复偏置" value={dupChance} min={0} max={0.6} step={0.05}
                unit="" size="xs" compact accentHex={theme.primary} theme={theme} onChange={applyDup} />
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Bolt size={15} /> 自动演示 Bot</span>
                <AospExpressiveSwitch checked={autoplay} onChange={applyAutoplay}
                  ariaLabel="自动演示开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline} />
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><RefreshCw size={15} /> 自动重开</span>
                <AospExpressiveSwitch checked={autoRestart} onChange={applyAutoRestart}
                  ariaLabel="自动重开开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline} />
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Shuffle size={15} /> 随机行序</span>
                <AospExpressiveSwitch checked={rowShuffle} onChange={applyRowShuffle}
                  ariaLabel="随机行序开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline} />
              </div>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Shield size={15} /> 防穿墙</span>
                <AospExpressiveSwitch checked={noTunnel} onChange={applyNoTunnel}
                  ariaLabel="防穿墙开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline} />
              </div>
              <p className="stx-card-note stx-card-note-tight">
                Bot 枚举所有旋转×列落点、优先贴同色沙带；随机行序与防穿墙来自同类仓库的物理细节。
              </p>
            </div>
                <p className="stx-sheet-lead">剖面折线常驻在棋盘右侧支持面板；休止角档位、松弛子步与「经典随机沙」A/B 收在本分组。</p>
              </div>
              <div className="stx-sheet-page" style={{ display: sheetTab === 'look' ? undefined : 'none' }}>
            <div className="stx-card stx-theme-card">
              <div className="stx-card-head"><h3>动态取色</h3><Palette size={16} /></div>
              <p className="stx-card-note">HCT · tonal_spot · 由种子色实时派生整套 tonal palette</p>
              <div className="stx-palette-row">
                {PALETTE_NAMES.map(p => (
                  <AospRippleSurface key={p.id}
                    className={'stx-palette-btn' + (palette === p.id ? ' active' : '')}
                    role="button" tabIndex={0} ariaLabel={'沙色调色板 ' + p.name}
                    onClick={() => applyPaletteD(p.id)} {...ripple}>{p.name}</AospRippleSurface>
                ))}
              </div>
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
            <div className="stx-card stx-theme-card stx-monet-card">
              <div className="stx-card-head"><h3>系统动态色插件</h3><Palette size={16} /></div>
              <p className="stx-card-note">capacitor-material-you · Android 12+ Monet 31 角色 / 8.1+ 壁纸种子降级</p>
              <div className="stx-action-row">
                <AospRippleSurface className="stx-action-btn" role="button" tabIndex={0}
                  ariaLabel="读取系统动态色" onClick={() => readSystemColors(true)} {...ripple}>
                  <Palette size={15} /> 读取系统色
                </AospRippleSurface>
                <AospRippleSurface className="stx-action-btn" role="button" tabIndex={0}
                  ariaLabel="打开取色分组" onClick={() => setSheetTab('color')} {...ripple}>
                  <ImageIcon size={15} /> 图片取色
                </AospRippleSurface>
              </div>
              <p className="stx-card-note stx-card-note-tight" aria-label="系统色状态">
                {monet ? monet.label + (monet.sdkInt ? ' · SDK ' + monet.sdkInt : '') : '探测中…'}
              </p>
              <div className="stx-switch-row">
                <span className="stx-switch-label"><Star size={15} /> 系统完整色板</span>
                <AospExpressiveSwitch
                  checked={useSystemRoles && !!monet?.light && !!monet?.dark}
                  onChange={(c: boolean) => setUseSystemRoles(c && !!monet?.light && !!monet?.dark)}
                  ariaLabel="系统完整色板开关" showIcons {...ripple}
                  accentHex={theme.primary} onPrimaryHex={theme.onPrimary}
                  inactiveTrackHex={theme.surfaceContainerHighest} outlineHex={theme.outline}
                />
              </div>
              <p className="stx-card-note stx-card-note-tight">色彩方案（10 种 HCT 变体 · 前 4 项 A17 原生，后 6 项 MCU 全量拓展），切换后整套 tonal palette 实时重算：</p>
              <div className="stx-scheme-row">
                {SCHEME_VARIANTS.map(v => (
                  <AospRippleSurface key={v.id}
                    className={'stx-scheme-btn' + (variant === v.id ? ' active' : '')}
                    role="button" tabIndex={0} ariaLabel={'色彩方案 ' + v.name}
                    onClick={() => { setVariant(v.id); setUseSystemRoles(false); }} {...ripple}>
                    {v.name}
                  </AospRippleSurface>
                ))}
              </div>
            </div>
                <footer className="stx-foot stx-foot-in-sheet">
                  <p>同色沙粒横贯左右墙才整带消散 · 落地摊成 45° 平滑斜堆 · 连锁有倍率</p>
                  <p className="stx-foot-meta">Vite + React · M3 Expressive / AOSP17 drop-in（44 文件自包含 · 第 11 轮拓展 10 变体，与实验田同源） ·
                    模式 / Bot / 三块预览 / 本地榜 / 分享码 / 45° 休止角物理 · <a href="sandtrix-source.zip" download>源码包</a> ·
                    <a href="./downloads/sandtrix-debug.apk" download>Android APK</a></p>
                </footer>
              </div>
              <div className="stx-sheet-page" style={{ display: sheetTab === 'color' ? undefined : 'none' }}>
            <div className="stx-card stx-color-lab-card">
              <div className="stx-card-head"><h3>上传图片 · 识别主题色</h3><ImagePlus size={16} /></div>
              <label className="stx-upload">
                <input type="file" accept="image/*" aria-label="上传图片识别主题色"
                  onChange={(ev) => onPickImage(ev.target.files?.[0] || null)} />
                <span className="stx-upload-icon"><ImageIcon size={22} /></span>
                <span className="stx-upload-text">{labBusy ? '正在分析…' : '选择一张图片，本地识别主色'}</span>
                <span className="stx-upload-sub">canvas 降采样 + 感知量化，图片不会上传</span>
              </label>
              {analysis && (
                <>
                  <p className="stx-card-note stx-card-note-tight" aria-label="图片分析结果">
                    {analysis.width}×{analysis.height} · 有效采样 {analysis.sampled} 像素 · 候选 {analysis.seeds.length} 色
                  </p>
                  <div className="stx-seed-row" aria-label="候选主题色">
                    {analysis.seeds.map((hit, i) => (
                      <AospRippleSurface key={hit.hex + i}
                        className={'stx-lab-seed' + (labSeed === hit.hex ? ' active' : '')}
                        role="button" tabIndex={0}
                        ariaLabel={'候选主题色 ' + (i + 1)}
                        onClick={() => setLabSeed(hit.hex)} {...ripple}
                        style={{ background: hit.hex }}>
                        {labSeed === hit.hex && <Check size={16} />}
                      </AospRippleSurface>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="stx-card stx-color-lab-card stx-scheme-card">
              <div className="stx-card-head"><h3>配置色彩方案</h3><Palette size={16} /></div>
              <p className="stx-card-note">
                种子 {labSeed || seed} · 方案 {SCHEME_VARIANTS.find(v => v.id === variant)?.name} · {dark ? '深色' : '浅色'}
                （方案变体在「外观」分组切换）
              </p>
              <div className="stx-scheme-preview" aria-label="色彩方案预览">
                {SCHEME_ROLES.map(r => {
                  const hex = String(deriveScheme(labSeed || seed, variant, dark)[r.key] ?? '');
                  return (
                    <div className="stx-scheme-swatch" key={r.key}>
                      <i style={{ background: hex }} />
                      <span>{r.label}</span>
                      <code>{hex}</code>
                    </div>
                  );
                })}
              </div>
              <div className="stx-action-row">
                <AospRippleSurface className="stx-action-btn" role="button" tabIndex={0}
                  ariaLabel="应用色彩方案" onClick={() => applyLabSeed(labSeed || seed)} {...ripple}>
                  <Check size={15} /> 应用方案
                </AospRippleSurface>
                <AospRippleSurface className="stx-action-btn" role="button" tabIndex={0}
                  ariaLabel="取色分组读取系统色" onClick={() => readSystemColors(true)} {...ripple}>
                  <Camera size={15} /> 系统取色
                </AospRippleSurface>
              </div>
              <p className="stx-card-note stx-card-note-tight">候选色 → HCT 派生 31 角色 → 注入 --m3-* 与 APK 的系统色同源。</p>
            </div>
              </div>
            </div>
        </section>
      </div>

      {/* ---------- 第 3 轮：里程碑 toast / 无障碍播报 ---------- */}
      <div className="stx-toast-stack" aria-hidden="true">
        {toasts.map(t => (
          <div className="stx-toast" key={t.key}>
            <span className="stx-toast-icon"><Star size={17} /></span>
            <div><b>{t.title}</b><span>{t.desc}</span></div>
          </div>
        ))}
      </div>
      <div className="stx-sr-only" aria-live="polite" aria-atomic="true">{liveMsg}</div>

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
              <li><b>构建</b>：迁移到 Vite 8 + React 19 + TS，7 个经典脚本引擎转 ESM，<b>第 1 轮游戏逻辑零改动</b>（第 2 / 3 轮的改动见下）；原版 11 文件留档 <code>legacy/</code>。</li>
              <li><b>组件</b>：整目录复制 <code>md3e-try/drop-in</code> 第 42 轮终态 44 文件（含零依赖自检）；第 11 轮配色方案拓展在两仓同步落地，包内文件数不变。</li>
              <li><b>UI 重制</b>：HUD / 弹层 / 控制台 / 触屏全部 React 化；涟漪、滑块、开关、加载指示器、动态取色、图标均来自 drop-in。</li>
              <li><b>玩法修正（第 2 轮）</b>：原版「触底同色簇即消」在流沙场里等价于落地即消；
                现改为 Sandtrix / Setris 正统规则——同色沙粒<b>从左墙连到右墙</b>（可斜角、可起伏）才整带消散。
                附落点阴影、横贯进度光带、稳定帧判定、最小沙粒门槛与连消窗口延长。</li>
              <li><b>体验增强（第 3 轮）</b>：7-bag 形状袋、C 暂存、键盘 DAS/ARR 连发、棋盘滑动手势、
                三档难度预设、首次引导提示、里程碑 toast、横贯临界脉冲与警戒晕影、生涯统计、
                偏好记忆、切后台自动暂停、减弱动效与 aria-live 播报。</li>
              <li><b>流沙物理（第 4 轮）</b>：按 Sandtrix 维基「最大坡度 45° / 悬空垂直落、着地下散、峭差逆流」
                重写：确定性朝低谷下散、沿 45° 斜面连续滚落、峭差回填、多子步松弛；附沙堆剖面诊断与
                「经典随机沙」A/B 开关。<b>横贯判定零改动</b>。规则来源与实测见 <code>docs/R4-SAND-PHYSICS.md</code>。</li>
              <li><b>同主题创新移植（第 5 轮）</b>：GitHub 上确有大量同题材仓库；本轮借鉴
                <code>Setrixtui</code>（模式 / Bot / 预览 / 本地榜 / 调色板 / 颜色偏置）、
                <code>ask-tao/sand-tetris-h5</code>（防穿墙 / 旋转冷却 / 消除两阶段）、
                <code>kkjusdoit/SandBlastCopy2026</code>（随机行序）、
                <code>mxple/Sandtris-GBA</code>（分级连消音）等。只取机制设计，不复制代码；
                逐条来源与实测见 <code>docs/R5-GITHUB-INNOVATIONS.md</code>。</li>
              <li><b>调参</b>：右侧滑块与开关写入 <code>CFG</code> 单一真源，当前局即时生效；外观偏好会记忆，判定参数每局从默认开始。</li>
              <li><b>操作</b>：← → 移动 · ↑ 旋转 · ↓ 加速 · 空格 直落 · C 暂存 · P 暂停 · M 静音 · R 重开 · 回车 开始；手机上左右滑移动、上滑旋转、下滑直落。</li>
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
