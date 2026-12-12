/* 第 7 轮 · 上传图片 → 识别分析主题色 → 配置色彩方案
 * ------------------------------------------------------------
 * 纯前端、零依赖：canvas 降采样 + HSV 感知的量化直方图 + 打分排序，
 * 得到候选种子色；再交给 drop-in 的 HCT / buildM3Theme 派生整套 MD3 方案。
 * 不上传任何图片到服务器，图片只在本地 canvas 上读一次。
 */
import { buildM3Theme, hexFromArgb, argbFromRgb, argbFromHex,
         type M3ThemeTokens, type ThemeVariant } from '../drop-in/aosp/dynamicColor';

export type SeedHit = { hex: string; score: number; population: number; chroma: number; tone: number };
export type ImageAnalysis = {
  seeds: SeedHit[]; dominant: string; width: number; height: number;
  sampled: number; palette: string[];
};

/* 第 11 轮：由 A17 ThemePicker styleList 四选项，拓展为 MCU 全量 10 变体。
 * 前 4 项 = A13 ColorScheme.kt CoreSpec 基线（原值未动）；
 * 后 6 项 = material-color-utilities @ e7dd2e6 ColorSpec2021.java / SchemeCmf.java
 * 逐值移植，见 drop-in/aosp/dynamicColor.ts「MCU Scheme* 变体色板」段。
 * Web 端无 Android overlay 权限门禁，10 种都是纯计算，可自由切换。 */
export const SCHEME_VARIANTS: { id: ThemeVariant; name: string; hint: string }[] = [
  { id: 'tonal_spot',    name: '柔和', hint: '系统默认 · 低彩度中性面' },
  { id: 'vibrant',       name: '鲜活', hint: '主色高彩度 · 高频强调' },
  { id: 'expressive',    name: '表现', hint: '色相旋转 · 大胆撞色' },
  { id: 'spritz',        name: '清冽', hint: '低彩度 · 冷静灰调' },
  { id: 'monochromatic', name: '单色', hint: 'MCU 全量 · 零彩度灰阶' },
  { id: 'rainbow',       name: '彩虹', hint: 'MCU 全量 · 高彩度主色' },
  { id: 'fidelity',      name: '保真', hint: 'MCU 全量 · 补色第三色' },
  { id: 'content',       name: '内容', hint: 'MCU 全量 · 邻色第三色' },
  { id: 'fruit_salad',   name: '果盘', hint: 'MCU 全量 · 色相 -50°' },
  { id: 'cmf',           name: 'CMF',  hint: 'MCU 2026 · 单源比例色板' },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d + 6) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, mx === 0 ? 0 : d / mx, mx / 255];
}

/** 把一张图片文件降采样成 72×72 的像素桶，再做感知量化打分 */
export async function analyzeImage(file: File | Blob, limit = 5): Promise<ImageAnalysis> {
  const bmp = await createImageBitmap(file);
  try {
    const side = 72;
    const cv = document.createElement('canvas');
    cv.width = side; cv.height = side;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, side, side);
    const d = ctx.getImageData(0, 0, side, side).data;
    /* 每通道量化到 5 bit（32 级），桶内累加 RGB 求均值，避免抖动色散 */
    const bins = new Map<number, { n: number; r: number; g: number; b: number;
                                   h: number; s: number; v: number }>();
    let sampled = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 160) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const [h, s, v] = rgbToHsv(r, g, b);
      if (v < .10 || v > .97) continue;           // 排除近黑/纯白背景
      sampled++;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const e = bins.get(key) || { n: 0, r: 0, g: 0, b: 0, h: 0, s: 0, v: 0 };
      e.n++; e.r += r; e.g += g; e.b += b; e.h += h; e.s += s; e.v += v;
      bins.set(key, e);
    }
    let hits: SeedHit[] = [...bins.values()].map(e => {
      const r = e.r / e.n, g = e.g / e.n, b = e.b / e.n;
      const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      const tone = e.v / e.n;
      /* 打分：人口（对数抑制大背景）+ 彩度 + 中等明度偏好 */
      const score = Math.sqrt(e.n) * (0.45 + 1.9 * chroma) * (0.55 + 0.9 * (1 - Math.abs(tone - .58)));
      return {
        hex: hexFromArgb(argbFromRgb(Math.round(r), Math.round(g), Math.round(b))),
        score, population: e.n, chroma, tone,
      };
    }).sort((a, b) => b.score - a.score);
    /* 相近色合并，保证候选之间可区分 */
    const picked: SeedHit[] = [];
    for (const hit of hits) {
      if (picked.length >= limit) break;
      const c = hit.hex.toLowerCase();
      const near = picked.some(p => colorDistance(p.hex.toLowerCase(), c) < 34);
      if (!near) picked.push(hit);
    }
    if (!picked.length) {
      picked.push({ hex: '#00838f', score: 0, population: 0, chroma: 0, tone: .5 });
    }
    return {
      seeds: picked, dominant: picked[0].hex,
      width: bmp.width, height: bmp.height, sampled,
      palette: picked.map(p => p.hex),
    };
  } finally { bmp.close(); }
}

function colorDistance(a: string, b: string): number {
  const x = argbFromHex(a), y = argbFromHex(b);
  const dr = ((x >> 16) & 255) - ((y >> 16) & 255);
  const dg = ((x >> 8) & 255) - ((y >> 8) & 255);
  const db = (x & 255) - (y & 255);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** 用种子色 + 方案变体派生整套 MD3 角色（复用 drop-in 的 HCT 真源） */
export function deriveScheme(seedHex: string, variant: ThemeVariant, dark: boolean): M3ThemeTokens {
  return buildM3Theme(seedHex, variant, dark);
}

/** 供 UI 展示的精简角色表 */
export const SCHEME_ROLES: { key: keyof M3ThemeTokens; label: string }[] = [
  { key: 'primary', label: '主色' },
  { key: 'onPrimary', label: '主色上' },
  { key: 'primaryContainer', label: '主色容器' },
  { key: 'secondaryContainer', label: '次色容器' },
  { key: 'tertiary', label: '第三色' },
  { key: 'surface', label: '表面' },
  { key: 'surfaceContainerHigh', label: '高容器' },
  { key: 'onSurface', label: '表面上' },
  { key: 'outline', label: '描边' },
];
