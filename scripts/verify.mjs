/**
 * SandTrix Vite 项目自检 · 零依赖（第 1 轮）
 *   node scripts/verify.mjs
 * 覆盖：ESM 引擎闭合 / drop-in 零改动 / legacy 留档 / 无 window.* 残留 / 无模板残留。
 * 失败退出码 1。
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const facts = {};
const ok = (c, msg) => { if (!c) errors.push(msg); };
const rel = (p) => relative(ROOT, p).split('\\').join('/');

function walk(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.isFile()) acc.push(p);
  }
  return acc;
}

// ① ESM 引擎 7 文件齐备且各有 export
const ENGINES = ['config.js', 'audio.js', 'particles.js', 'grid.js', 'piece.js', 'renderer.js', 'game.js'];
const EXPORT_OF = {
  'config.js': 'CFG', 'audio.js': 'AudioFX', 'particles.js': 'FX', 'grid.js': 'Grid',
  'piece.js': 'Piece', 'renderer.js': 'Renderer', 'game.js': 'Game',
};
for (const f of ENGINES) {
  const p = join(ROOT, 'src/game', f);
  ok(existsSync(p), '缺引擎 ' + f);
  if (!existsSync(p)) continue;
  const s = readFileSync(p, 'utf8');
  ok(s.includes(`export const ${EXPORT_OF[f]}`), `${f} 缺 export const ${EXPORT_OF[f]}`);
  ok(!/\bwindow\./.test(s), `${f} 残留 window.* 全局引用`);
  ok(s.includes("'./config.js'") || f === 'config.js' || f === 'audio.js' || f === 'particles.js',
     `${f} 未 import 依赖`);
}
facts.engines = ENGINES.length;

// ② 引擎相对 import 闭合
let importCount = 0;
for (const f of ENGINES) {
  const p = join(ROOT, 'src/game', f);
  if (!existsSync(p)) continue;
  const s = readFileSync(p, 'utf8');
  for (const m of s.matchAll(/from\s*['"](\.[^'"]+)['"]/g)) {
    importCount++;
    const target = resolve(dirname(p), m[1]);
    ok(existsSync(target) && statSync(target).isFile(), `${f} 悬空 import → ${m[1]}`);
  }
}
facts.engineImports = importCount;

// ③ drop-in 44 文件（md3e-try 第 42 轮终态）
//    第 11 轮 / 实验田第 43 轮：两仓同步拓展 10 变体，包内文件数仍为 44
const DI = join(ROOT, 'src/drop-in');
const diFiles = existsSync(DI) ? walk(DI) : [];
facts.dropInFiles = diFiles.length;
ok(diFiles.length === 44, `drop-in 应为 44 文件，实为 ${diFiles.length}`);
for (const f of ['index.ts', 'README.md', 'verify.mjs', 'example.tsx',
                 'aosp/dynamicColor.ts', 'aosp/RippleEngine.ts', 'aosp/spring.ts',
                 'components/AospRippleSurface.tsx', 'components/AospExpressiveSlider.tsx',
                 'components/AospExpressiveSwitch.tsx', 'components/M3LoadingIndicator.tsx',
                 'lib/publicPath.ts', 'icons/index.tsx']) {
  ok(existsSync(join(DI, f)), 'drop-in 缺 ' + f);
}
const pp = readFileSync(join(DI, 'lib/publicPath.ts'), 'utf8');
ok(!/import\.meta\.env/.test(pp.replace(/\/\*[\s\S]*?\*\//g, '')),
   'publicPath.ts 仍裸访问 import.meta.env（宿主无关性回潮）');

// ④ legacy 原版 11 文件逐字节保留
const LEG = join(ROOT, 'legacy/sandtrix');
const legFiles = existsSync(LEG) ? walk(LEG) : [];
facts.legacyFiles = legFiles.length;
ok(legFiles.length === 11, `legacy 应为 11 文件，实为 ${legFiles.length}`);

// ⑤ 零模板残留 / 零外链资源
const all = walk(ROOT).filter(p => !p.includes('/node_modules/') && !p.includes('/dist/'));
const banned = ['.env.example', 'metadata.json', 'bun.lock', 'DISABLE_HMR', 'react-example'];
const textFiles = all.filter(p =>
  !/\.(zip|png|jpe?g|webp|ico|woff2?)$/i.test(p) && !p.endsWith('scripts/verify.mjs'));
for (const b of banned) {
  const hit = textFiles.filter(p => p.endsWith(b) ||
    (b.startsWith('DISABLE') && readFileSync(p, 'utf8').includes(b)));
  ok(hit.length === 0, `模板残留 ${b}: ${hit.map(rel).join(', ')}`);
}
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
ok(!/https?:\/\//.test(html.replace(/<!--[\s\S]*?-->/g, '')), 'index.html 含外链资源');
facts.totalFiles = all.length;

// ⑥ 第 2 轮玩法修正：横贯判定取代触底即消
const gridSrc = readFileSync(join(ROOT, 'src/game/grid.js'), 'utf8');
const cfgSrc = readFileSync(join(ROOT, 'src/game/config.js'), 'utf8');
const gameSrc = readFileSync(join(ROOT, 'src/game/game.js'), 'utf8');
ok(/export const Grid[\s\S]*analyze: analyze/.test(gridSrc), 'grid.js 未导出 analyze 横贯分析');
ok(!/function findBottomClusters\s*\(/.test(gridSrc), 'grid.js 仍存在触底即消实现');
ok(/CLEAR_MIN_GRAINS/.test(cfgSrc) && /CLEAR_DIAGONAL/.test(cfgSrc) && /CLEAR_STABLE_FRAMES/.test(cfgSrc),
   'config.js 缺第 2 轮判定参数');
ok(/Grid\.analyze\(/.test(gameSrc) && /stableFrames/.test(gameSrc),
   'game.js 未走稳定帧 + 横贯判定');
ok(!/checkClears\(G\);/.test(gameSrc), 'game.js 仍在落地瞬间直接判定消除');

// ⑥ 第 3 轮体验增强：文件级闸门（不触碰 R2 判定）
const cfg3 = readFileSync(join(ROOT, 'src/game/config.js'), 'utf8');
const game3 = readFileSync(join(ROOT, 'src/game/game.js'), 'utf8');
const audio3 = readFileSync(join(ROOT, 'src/game/audio.js'), 'utf8');
const rend3 = readFileSync(join(ROOT, 'src/game/renderer.js'), 'utf8');
for (const k of ['USE_7BAG','KEY_DAS_MS','KEY_ARR_MS','HOLD_ENABLED','NEAR_SPAN_COLS','REDUCED_MOTION']) {
  ok(cfg3.includes(k), 'config.js 缺 R3 参数 ' + k);
}
for (const k of ['nextShapeFrom','function hold','loadLifetime','function unlock','onMilestone','onNearSpan']) {
  ok(game3.includes(k), 'game.js 缺 R3 能力 ' + k);
}
for (const k of ['start:','hold:','swipe:','nearSpan:','milestone:','danger:']) {
  ok(audio3.includes(k), 'audio.js 缺 R3 音效 ' + k);
}
ok(rend3.includes('nearSpan') && rend3.includes('dangerRatio'), 'renderer.js 缺临界/警戒增强');
ok(/export const Grid[\s\S]*analyze: analyze/.test(gridSrc), 'R3 回潮：grid.js 横贯分析丢失');

// ⑥ 第 4 轮流沙物理：文件级闸门（判定层必须零改动）
const grid4 = readFileSync(join(ROOT, 'src/game/grid.js'), 'utf8');
const cfg4 = readFileSync(join(ROOT, 'src/game/config.js'), 'utf8');
for (const k of ['SAND_MODE','SAND_REPOSE','SAND_SUBSTEPS','SAND_SLIDE_MAX','SAND_DEPTH_MAX','SAND_BACKFILL','SAND_SHOW_PROFILE']) {
  ok(cfg4.includes(k), 'config.js 缺 R4 参数 ' + k);
}
for (const k of ['function fallDepth','function sideDepth','function reposePass','function profile','function columnTop']) {
  ok(grid4.includes(k), 'grid.js 缺 R4 物理函数 ' + k);
}
ok(!/Math\.random\(\)\s*<\s*0\.5\s*\?\s*-1\s*:\s*1;\s*\/\/\s*每帧随机优先方向/.test(grid4),
   'grid.js 仍把随机方向当作默认物理');
ok(/SAND_MODE === 'classic'/.test(grid4), 'grid.js 缺 classic A/B 对照分支');
ok(/export const Grid[\s\S]*profile: profile/.test(grid4), 'grid.js 未导出 profile');
// 判定层零改动：analyze 仍从左墙起搜、仍按 maxC 判横贯
ok(/var start = r \* COLS;/.test(grid4) && /cl\.maxC >= COLS - 1/.test(grid4),
   'R4 回潮：横贯判定被改动');
const app4 = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
for (const k of ['drawProfile','sand-profile','Grid.profile','applyRepose','applySubsteps','经典随机沙']) {
  ok(app4.includes(k), 'App.tsx 缺 R4 能力 ' + k);
}

// ⑥ 第 5 轮：同主题创新点移植闸门
const cfg5 = readFileSync(join(ROOT, 'src/game/config.js'), 'utf8');
const game5 = readFileSync(join(ROOT, 'src/game/game.js'), 'utf8');
const grid5 = readFileSync(join(ROOT, 'src/game/grid.js'), 'utf8');
const audio5 = readFileSync(join(ROOT, 'src/game/audio.js'), 'utf8');
const app5 = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
for (const k of ['MODE','MODE_TIME_LIMIT_MS','MODE_CLEAR_TARGET','NEXT_PREVIEW_COUNT','AUTOPLAY',
                 'AUTO_RESTART','DUP_CHANCE','PALETTE','SAND_ROW_SHUFFLE','SAND_NO_TUNNEL',
                 'ROTATE_COOLDOWN_MS','CLEAR_ANIM_WHITE_MS','SHARE_CODE_VERSION','PALETTES']) {
  ok(cfg5.includes(k), 'config.js 缺 R5 参数 ' + k);
}
for (const k of ['function nextBlockFrom','function fillQueue','function consumeNext','function botStep',
                 'function evalPlacement','function zenRelief','onModeDone','onZenRelief','refillQueue: fillQueue']) {
  ok(game5.includes(k), 'game.js 缺 R5 能力 ' + k);
}
for (const k of ['function sideFree','function makeOrders','SAND_ROW_SHUFFLE','total: flashMs']) {
  ok(grid5.includes(k), 'grid.js 缺 R5 物理细节 ' + k);
}
ok(audio5.includes('combo1~combo4') || audio5.includes('var seqs'), 'audio.js 缺分级连消音');
for (const k of ['MODES','PALETTE_NAMES','makeShareCode','topScores','drawNextQueue',
                 'applyMode','applyPaletteD','applyAutoplay','stx-ov-share','对局模式']) {
  ok(app5.includes(k), 'App.tsx 缺 R5 能力 ' + k);
}
// 判定层不回潮
ok(/var start = r \* COLS;/.test(grid5) && /cl\.maxC >= COLS - 1/.test(grid5),
   'R5 回潮：横贯判定被改动');

// ⑥ 第 6 轮：安卓式布局重排（不采用应用图标 + 大标签开场头）
const app6 = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
const css6 = readFileSync(join(ROOT, 'src/index.css'), 'utf8');
ok(!app6.includes('stx-brand-mark') && !app6.includes('stx-subtitle') && !/<h1/.test(app6),
   'R6 回潮：仍把应用图标/大标签名堆在内容最上侧');
ok(!app6.includes('M3LoadingIndicator'), 'R6 回潮：top bar 仍有品牌图形');
ok(!app6.includes('<aside className="stx-side">'), 'R6 回潮：右侧管理长列仍在');
for (const k of ['stx-appbar', 'stx-appbar-label', '打开设置', 'stx-navbar', '导航 设置',
                 'SHEET_TABS', 'stx-sheet-backdrop', 'stx-sheet-tabs', 'stx-sheet-page',
                 'stx-support', '关闭设置', 'openSheet', 'setSheetOpen(false)']) {
  ok(app6.includes(k), 'App.tsx 缺 R6 布局能力 ' + k);
}
for (const k of ['.stx-appbar {', '.stx-navbar {', '.stx-sheet {', '.stx-support {', '@keyframes stx-sheet-in']) {
  ok(css6.includes(k), 'index.css 缺 R6 布局样式 ' + k);
}
ok(/max-height: min\(78vh/.test(css6), 'R6 设置底页未限高内滚');
// 引擎与判定层零改动
const grid6 = readFileSync(join(ROOT, 'src/game/grid.js'), 'utf8');
ok(/var start = r \* COLS;/.test(grid6) && /cl\.maxC >= COLS - 1/.test(grid6),
   'R6 回潮：横贯判定被改动');

// ⑥ 第 7 轮：主题色插件 / APK 混合壳 / 返回键穿透 / 图片取色
const root7 = join(ROOT);
const read7 = (p) => readFileSync(join(root7, p), 'utf8');
const has7 = (p) => existsSync(join(root7, p));
const my = 'mobile/local_modules/capacitor-material-you/';
const bp = 'mobile/local_modules/capacitor-back-passthrough/';
ok(has7(my + 'android/src/main/java/com/materialyou/capacitor/MaterialYouPlugin.java') &&
   has7(my + 'src/definitions.ts') && has7(my + 'src/web.ts') && has7(my + 'README.md'),
   'R7 缺主题色插件（名下仓库已应用的那个）');
ok(/DynamicColors\.wrapContextIfAvailable|DynamicColors\.isDynamicColorAvailable/.test(read7(my + 'android/src/main/java/com/materialyou/capacitor/MaterialYouPlugin.java')) &&
   /WallpaperColors/.test(read7(my + 'android/src/main/java/com/materialyou/capacitor/MaterialYouPlugin.java')),
   'R7 主题色插件未走 Monet + 壁纸种子降级');
for (const k of ['android/src/main/java/com/getcapacitor/passthrough/BackPassthroughPlugin.java', 'src/definitions.ts', 'src/web.ts', 'README.md', 'android/build.gradle']) {
  ok(has7(bp + k), 'R7 缺返回键穿透插件 ' + k);
}
const bpJava = read7(bp + 'android/src/main/java/com/getcapacitor/passthrough/BackPassthroughPlugin.java');
ok(/notifyListeners\("backPressed"/.test(bpJava) && /consumeBack/.test(bpJava), 'R7 插件缺 backPressed 事件/回报通道');
const act = read7('mobile/patches/MainActivity.java');
for (const k of ['passthroughBack', '__STX_BACK__', 'evaluateJavascript', 'goBack()', 'finish()']) {
  ok(act.includes(k), 'R7 返回键穿透宿主缺 ' + k);
}
const fg = read7('mobile/patches/res/ic_launcher_foreground.xml');
const ad = read7('mobile/patches/res/ic_launcher.xml');
ok(fg.includes('<vector') && fg.includes('pathData') && !fg.includes('gradient'), 'R7 图标不是简洁矢量');
ok(ad.includes('adaptive-icon') && ad.includes('monochrome'), 'R7 图标缺 adaptive/monochrome');
const wf = read7('.github/workflows/build-apk.yml');
for (const k of ['npx cap add android', 'setup-android.mjs', 'assembleDebug', 'upload-artifact']) {
  ok(wf.includes(k), 'R7 APK 构建链缺 ' + k);
}
const setup = read7('mobile/scripts/setup-android.mjs');
for (const k of ['capacitor.plugins.json', 'settings.gradle', 'assets/public', 'MainActivity.java', 'mipmap-anydpi-v26']) {
  ok(setup.includes(k), 'R7 装配脚本缺 ' + k);
}
const app7 = read7('src/App.tsx');
for (const k of ["'color',   name: '取色'", '上传图片识别主题色', '配置色彩方案', '读取系统动态色',
                 'openSheet(\'color\')', 'analyzeImage', 'probeSystemColors', 'installBackPassthrough',
                 'SCHEME_VARIANTS', 'rolesToCssVars', '色彩方案 ']) {
  ok(app7.includes(k), 'App.tsx 缺 R7 能力 ' + k);
}
for (const [f, keys] of [
  ['src/theme/imagePalette.ts', ['analyzeImage', 'deriveScheme', 'SCHEME_VARIANTS', 'SCHEME_ROLES', 'createImageBitmap']],
  ['src/theme/materialYou.ts', ['probeSystemColors', 'rolesToCssVars', 'Plugins', 'isNativePlatform']],
  ['src/theme/backPassthrough.ts', ['__STX_BACK__', 'popstate', 'installBackPassthrough']],
]) {
  const t = read7(f);
  for (const k of keys) ok(t.includes(k), f + ' 缺 ' + k);
}
ok(has7('public/icon.svg') && has7('public/manifest.webmanifest'), 'R7 缺线上站矢量图标/清单');
const grid7 = read7('src/game/grid.js');
ok(/var start = r \* COLS;/.test(grid7) && /cl\.maxC >= COLS - 1/.test(grid7), 'R7 回潮：横贯判定被改动');
ok(/max-height: min\(78vh/.test(read7('src/index.css')), 'R7 回潮：设置底页限高丢失');

// ⑥ 第 8 轮：增强物理质感的交互动画
const pm = 'src/fx/physicsMotion.ts';
ok(has7(pm), 'R8 缺物理动效层 physicsMotion.ts');
if (has7(pm)) {
  const t = read7(pm);
  for (const k of ['createPhysicsMotion', 'stepSpring', 'M3_SPRING_EXPRESSIVE_FAST',
                   'observe', 'nudge', 'draw', 'setReduced', 'diffFlow', 'onLand',
                   'pushRing', 'pushSparks', 'MAX_SPARKS', '460 * dt', 'stats']) {
    ok(t.includes(k), 'physicsMotion.ts 缺 ' + k);
  }
  ok(/import \{ stepSpring/.test(t) && !/grid\.color\s*=/.test(t),
    'R8 动效层不得写入判定层状态');
}
const app8 = read7('src/App.tsx');
for (const k of ['createPhysicsMotion', 'motion.observe(G, dt, R)', 'motion.draw(R.ctx, R)',
                 'motion.setReduced(v)', "nudge('left')", "nudge('right')",
                 "nudge('rotate')", "nudge('slam')", "nudge('hold')",
                 'motionStats', "scoreRef.current.animate("]) {
  ok(app8.includes(k), 'App.tsx 缺 R8 接入 ' + k);
}
const css8 = read7('src/index.css');
for (const k of ['--stx-spring', 'stx-sheet-spring-in', ':active', 'data-reduced="true"',
                 'cubic-bezier(.22, 1.32, .36, 1)', 'prefers-reduced-motion']) {
  ok(css8.includes(k), 'index.css 缺 R8 反馈 ' + k);
}
/* R8 不改判定层、渲染器、粒子系统与 drop-in */
const grid8 = read7('src/game/grid.js');
ok(/var start = r \* COLS;/.test(grid8) && /cl\.maxC >= COLS - 1/.test(grid8), 'R8 回潮：横贯判定被改动');
ok(/max-height: min\(78vh/.test(css8), 'R8 回潮：设置底页限高丢失');

// ⑦ 第 9 轮：开源采样渲染的无缝循环 BGM
for (const f of ['public/audio/sandtrix-bgm.ogg', 'public/audio/sandtrix-bgm.mp3']) {
  ok(existsSync(join(ROOT, f)), 'R9 缺音频 ' + f);
  if (existsSync(join(ROOT, f))) {
    const n = statSync(join(ROOT, f)).size;
    ok(n > 200000 && n < 1500000, 'R9 音频体积异常 ' + f + ' ' + n);
  }
}
const app9 = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
for (const k of ['bgm: boolean', 'bgm: true', 'bgmRef', 'syncBgm', 'withBasePath',
                 'data-bgm', '背景音乐开关', 'a.volume = 0.36',
                 'audio/sandtrix-bgm.ogg', 'audio/sandtrix-bgm.mp3', 'get bgm()']) {
  ok(app9.includes(k), 'App.tsx 缺 R9 接入 ' + k);
}
ok(!/https?:\/\/[^'"]*\.(mp3|ogg|wav)/.test(app9), 'R9 出现外链音频');
ok(readFileSync(join(ROOT, 'src/game/grid.js'), 'utf8').includes('cl\.maxC >= COLS - 1'),
   'R9 回潮：横贯判定被改动');

// ⑧ 第 11 轮（实验田第 43 轮）：配色方案由 4 拓展为 10（MCU 全量变体）
const dyc = readFileSync(join(DI, 'aosp/dynamicColor.ts'), 'utf8');
const msp = readFileSync(join(DI, 'aosp/monetStyleSpec.ts'), 'utf8');
const ipa = readFileSync(join(ROOT, 'src/theme/imagePalette.ts'), 'utf8');
const V10 = ['tonal_spot', 'spritz', 'vibrant', 'expressive',
             'monochromatic', 'rainbow', 'fidelity', 'content', 'fruit_salad', 'cmf'];
for (const v of V10) {
  ok(dyc.includes(`'${v}'`), 'dynamicColor.ts 缺 ThemeVariant ' + v);
  ok(msp.includes(v + ':'), 'monetStyleSpec.ts 缺 THEME_STYLE_SPECS ' + v);
  ok(ipa.includes(`id: '${v}'`), 'imagePalette.ts 缺 SCHEME_VARIANTS ' + v);
}
for (const k of ['McuTemperatureCache', 'McuDislikeAnalyzer', 'mcuTertiaryPaletteSource',
                 'ColorSpec2021.java', 'SchemeCmf.java', 'SPEC_2026', 'halfOrMinus32',
                 '第 11 轮（sandtrix-vite）']) {
  ok(dyc.includes(k) || msp.includes(k), '真源锚点缺失 ' + k);
}
ok(readFileSync(join(ROOT, 'src/index.css'), 'utf8').includes('.stx-scheme-row { display: flex; flex-wrap: wrap;'),
   'R11 方案行未支持换行（10 项会溢出）');
ok(readFileSync(join(ROOT, 'src/App.tsx'), 'utf8').includes('10 种 HCT 变体'),
   'R11 App.tsx 未标注 10 变体');
ok(dyc.includes('VIBRANT_CHROMA_MAX_OUT = 130.0'), 'R11 回潮：A13 四风格基线被改动');
// 若实验田检出在盘上（本会话的持久盘），校验两份真源逐位同源
const EXP = '/data/user_persistent_data/md3e-try-work/drop-in/aosp';
if (existsSync(EXP)) {
  const sha = (f) => createHash('sha256').update(readFileSync(f, 'utf8')).digest('hex');
  for (const f of ['dynamicColor.ts', 'monetStyleSpec.ts']) {
    ok(sha(join(DI, 'aosp', f)) === sha(join(EXP, f)), 'R11 两仓真源漂移 ' + f);
  }
}

// ⑥ App.tsx 确实消费了 drop-in 组件
const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
for (const k of ['AospRippleSurface', 'AospExpressiveSlider', 'AospExpressiveSwitch',
                 'buildM3Theme', './drop-in/icons']) {
  ok(app.includes(k), 'App.tsx 未使用 ' + k);
}
for (const k of ['drawHold','DIFFICULTIES','onMilestone','onNearSpan','visibilitychange',
                 'pointermove','aria-live','savePrefs','startRepeat','TIPS']) {
  ok(app.includes(k), 'App.tsx 缺 R3 能力 ' + k);
}

// ⑦ 第 12 轮 · B1 纯色底板 + B 候选 1/3 紧凑首屏（默认关，不回潮 R6）
{
  const css12 = readFileSync(join(ROOT, 'src/index.css'), 'utf8');
  const app12 = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
  ok(/\.stx-hud \.stx-chip:nth-child\(2\)[\s\S]{0,260}background: var\(--m3-surface-container\)/.test(css12),
     'R12 B1：次指标小字未落到纯色底板');
  ok(!/background: transparent; \}/.test(css12.split('.stx-hud .stx-chip:nth-child(2)')[1]?.slice(0, 400) || ''),
     'R12 B1：次指标 chip 仍为透明底');
  ok(css12.includes('.stx-root[data-compact="true"] .stx-tipbar'),
     'R12 候选 1：紧凑首屏未收引导提示条');
  ok(/@media \(max-width: 960px\)[\s\S]{0,200}\.stx-root\[data-compact="true"\] \.stx-touch \{ display: none/.test(css12),
     'R12 候选 3：窄屏未做触屏行 / 支持面板二选一');
  ok(!/gradient\(/.test(css12), 'R12 回潮：出现 CSS 渐变');
  for (const k of ['data-compact={', 'compact', '紧凑首屏', '紧凑首屏开关',
                   'data-stx-solid-base="true"']) {
    ok(app12.includes(k), 'R12 App.tsx 缺 ' + k);
  }
  ok(existsSync(join(ROOT, 'docs/R12-COMPACT-FIRST-SCREEN.md')), 'R12 缺落地文档');
  ok(readFileSync(join(ROOT, 'README.md'), 'utf8').includes('第 12 轮'),
     'R12 README 未登记');
  // 回潮：R6 布局与横贯判定原样
  ok(css12.includes('.stx-appbar {') && css12.includes('.stx-navbar {') &&
     /max-height: min\(78vh/.test(css12), 'R12 回潮：R6 布局样式丢失');
  ok(readFileSync(join(ROOT, 'src/game/grid.js'), 'utf8').includes('cl\.maxC >= COLS - 1'),
     'R12 回潮：横贯判定被改动');
}

if (errors.length) {
  console.error(`  ❌ SandTrix 自检失败 ${errors.length} 项`);
  errors.forEach(e => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ SandTrix 自检 · 引擎 ${facts.engines} · import ${facts.engineImports} · ` +
            `drop-in ${facts.dropInFiles} · legacy ${facts.legacyFiles} · 总文件 ${facts.totalFiles} · 0 残留`);
