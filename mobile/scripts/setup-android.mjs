/**
 * 第 7 轮 · 把本地 Capacitor 插件 / 返回键穿透宿主 / 简洁矢量图标
 * 装配到 `npx cap add android` 生成的 Android 工程里。
 *
 *   node mobile/scripts/setup-android.mjs
 *
 * 前置：mobile 目录已 npm install 且已 `npx cap add android`，根目录已 `npm run build`。
 * 只做确定性文件写入与字符串补丁，可重复执行。
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const MOBILE = join(ROOT, 'mobile');
const ANDROID = join(MOBILE, 'android');
const APP = join(ANDROID, 'app', 'src', 'main');
const log = [];
const ok = (m) => { log.push('  ✅ ' + m); console.log('  ✅ ' + m); };
const die = (m) => { console.error('  ❌ ' + m); process.exit(1); };

if (!existsSync(join(ANDROID, 'settings.gradle'))) die('缺少 android/settings.gradle，先执行 npx cap add android');
const cfg = JSON.parse(readFileSync(join(MOBILE, 'capacitor.config.json'), 'utf8'));
const pkgDir = cfg.appId.split('.').join('/');

/* ---------- 1. 本地插件 module ---------- */
const modules = [
  { name: 'capacitor-material-you', dir: 'capacitor-material-you',
    cls: 'com.materialyou.capacitor.MaterialYouPlugin' },
  { name: 'capacitor-back-passthrough', dir: 'capacitor-back-passthrough',
    cls: 'com.getcapacitor.passthrough.BackPassthroughPlugin' },
];
for (const m of modules) {
  const src = join(MOBILE, 'local_modules', m.dir, 'android');
  const dst = join(ANDROID, m.dir);
  if (!existsSync(src)) die('插件 android 目录缺失: ' + src);
  cpSync(src, dst, { recursive: true, force: true });
  ok('插件 module 复制 ' + m.name);
}

/* ---------- 2. settings.gradle ---------- */
{
  const f = join(ANDROID, 'settings.gradle');
  let s = readFileSync(f, 'utf8');
  for (const m of modules) {
    const line = `include ':${m.name}'\nproject(':${m.name}').projectDir = new File('./${m.dir}')`;
    if (!s.includes(`include ':${m.name}'`)) s += '\n' + line + '\n';
  }
  writeFileSync(f, s);
  ok('settings.gradle 注册 2 个本地插件 module');
}

/* ---------- 3. app/build.gradle 依赖 ---------- */
{
  const f = join(ANDROID, 'app', 'build.gradle');
  let s = readFileSync(f, 'utf8');
  const add = modules.filter(m => !s.includes(`project(':${m.name}')`))
    .map(m => `    implementation project(':${m.name}')`).join('\n');
  if (add) {
    s = s.replace('dependencies {', 'dependencies {\n' + add);
    writeFileSync(f, s);
  }
  ok('app/build.gradle 引入本地插件');
}

/* ---------- 4. capacitor.plugins.json（Capacitor 原生反射注册表） ---------- */
{
  const f = join(APP, 'assets', 'capacitor.plugins.json');
  mkdirSync(join(APP, 'assets'), { recursive: true });
  let list = [];
  try { list = JSON.parse(readFileSync(f, 'utf8')); } catch {}
  for (const m of modules) if (!list.some(x => x.classpath === m.cls)) list.push({ pkg: m.name, classpath: m.cls });
  writeFileSync(f, JSON.stringify(list, null, 2) + '\n');
  ok('插件注册表 ' + list.length + ' 项');
}

/* ---------- 5. Web 资源（内嵌最新 dist，保证 APK 与线上站同源） ---------- */
{
  const dist = join(ROOT, 'dist');
  if (!existsSync(join(dist, 'index.html'))) die('缺少 dist/index.html，先执行 npm run build');
  const pub = join(APP, 'assets', 'public');
  cpSync(dist, pub, { recursive: true, force: true });
  /* Capacitor 桥接脚本由原生注入，assets/public 内不应有外链资源 */
  ok('assets/public 同步 dist（' + readdirSync(pub).length + ' 项）');
}

/* ---------- 6. 返回键穿透宿主 MainActivity ---------- */
{
  const capSrc = join(MOBILE, 'node_modules', '@capacitor', 'android', 'android',
    'src', 'main', 'java', 'com', 'getcapacitor', 'BridgeActivity.java');
  let activity = readFileSync(join(MOBILE, 'patches', 'MainActivity.java'), 'utf8');
  const base = existsSync(capSrc) ? readFileSync(capSrc, 'utf8') : '';
  /* 自适应 Capacitor 版本：桥接访问器与 back dispatcher 是否可用 */
  if (base && !base.includes('getBridge()')) {
    activity = activity.replace('final Bridge b = getBridge();', 'final Bridge b = this.bridge;');
    ok('MainActivity 自适应：改用 protected bridge 字段');
  }
  if (base && !base.includes('AppCompatActivity')) {
    activity = activity
      .replace('import androidx.activity.OnBackPressedCallback;\n', '')
      .replace(/    @Override\n    public void onCreate\(Bundle savedInstanceState\) \{[\s\S]*?\n    \}\n\n/, '');
    ok('MainActivity 自适应：移除 dispatcher 分支');
  }
  const f = join(APP, 'java', pkgDir, 'MainActivity.java');
  mkdirSync(join(APP, 'java', pkgDir), { recursive: true });
  writeFileSync(f, activity);
  ok('MainActivity 写入 ' + cfg.appId);
}

/* ---------- 7. 简洁矢量图标 ---------- */
{
  const res = join(APP, 'res');
  const drawable = join(res, 'drawable');
  const mipmap = join(res, 'mipmap-anydpi-v26');
  const values = join(res, 'values');
  for (const d of [drawable, mipmap, values]) mkdirSync(d, { recursive: true });
  const P = join(MOBILE, 'patches', 'res');
  cpSync(join(P, 'ic_launcher_foreground.xml'), join(drawable, 'ic_launcher_foreground.xml'));
  cpSync(join(P, 'ic_launcher.xml'), join(mipmap, 'ic_launcher.xml'));
  cpSync(join(P, 'ic_launcher_round.xml'), join(mipmap, 'ic_launcher_round.xml'));
  /* Capacitor 模板自带 values/ic_launcher_background.xml，同名 color 不能重复定义：
     模板存在时改写其颜色值，不存在时才新建，避免 mergeDebugResources Duplicate resources。 */
  const bg = join(values, 'ic_launcher_background.xml');
  if (existsSync(bg)) {
    let t = readFileSync(bg, 'utf8');
    if (t.includes('name="ic_launcher_background"')) {
      t = t.replace(/(<color name="ic_launcher_background">)[^<]*(<\/color>)/, '$1#F9BA72$2');
    } else {
      t = t.replace('</resources>', '  <color name="ic_launcher_background">#F9BA72</color>\n</resources>');
    }
    writeFileSync(bg, t);
  } else {
    cpSync(join(P, 'colors.xml'), bg);
  }
  ok('adaptive icon：单色 vector + monochrome + 背景色（无重复资源）');
}

/* ---------- 8. 应用名 ---------- */
{
  const f = join(APP, 'res', 'values', 'strings.xml');
  if (existsSync(f)) {
    let s = readFileSync(f, 'utf8');
    s = s.replace(/<string name="app_name">[^<]*<\/string>/,
      `<string name="app_name">${cfg.appName}</string>`);
    writeFileSync(f, s);
    ok('strings.xml app_name = ' + cfg.appName);
  }
}

const info = {
  appId: cfg.appId, appName: cfg.appName,
  modules: modules.map(m => m.name),
  plugins: JSON.parse(readFileSync(join(APP, 'assets', 'capacitor.plugins.json'), 'utf8')),
  backPassthrough: '__STX_BACK__',
  vectorIcon: 'adaptive-icon + vector drawable (monochrome)',
  steps: log.length,
};
writeFileSync(join(ANDROID, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
console.log('\n  📱 ' + cfg.appName + ' · ' + cfg.appId + ' · ' + log.length + ' 步装配完成');
