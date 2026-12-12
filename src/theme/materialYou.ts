/* 第 7 轮 · 主题色插件（capacitor-material-you）Web 侧桥
 * ------------------------------------------------------------
 * 插件来源：用户名下仓库 frostwaste-md3e-aosp17/local_modules/capacitor-material-you，
 * 按原码复制到本仓 mobile/local_modules/ 下，再由 Capacitor 工程装配。
 * 这里不 import @capacitor/core：只取原生桥上已注册的 window.Capacitor.Plugins.MaterialYou，
 * 与名下仓库 monet-bridge.js 的降级纪律一致（Proxy 不外泄、永不 reject）。
 * 四级降级：Monet 完整角色 → 壁纸种子 → 浏览器 → 内置种子。
 */
export type SystemColors = {
  available: boolean; monetAvailable: boolean;
  source: 'monet' | 'wallpaper' | 'browser' | 'none';
  isDark: boolean; sdkInt: number;
  light: Record<string, string> | null;
  dark: Record<string, string> | null;
  seedHex: string | null;
  label: string;
};

const LABEL: Record<SystemColors['source'], string> = {
  monet: 'Android 12+ · 系统完整动态色板',
  wallpaper: 'Android 8.1–11 · 壁纸种子派生',
  browser: '浏览器 · 插件不可用',
  none: '无可用系统色',
};

type Bridge = {
  Plugins?: Record<string, { getSystemColors?: () => Promise<any>; [k: string]: any }>;
  isNativePlatform?: boolean;
};

function bridge(): Bridge | null {
  try { return (window as any).Capacitor || null; } catch { return null; }
}
function safeHex(v: unknown): string | null {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : null;
}
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise(resolve => {
    let done = false;
    const finish = (v: T | null) => { if (!done) { done = true; resolve(v); } };
    setTimeout(() => finish(null), ms);
    Promise.resolve(p).then(finish, () => finish(null));
  });
}

/** 永不 reject；返回纯数据对象，不返回任何原生 Proxy */
export async function probeSystemColors(): Promise<SystemColors> {
  const out: SystemColors = {
    available: false, monetAvailable: false, source: 'none', isDark: false,
    sdkInt: 0, light: null, dark: null, seedHex: null, label: LABEL.none,
  };
  const B = bridge();
  if (!B || !B.isNativePlatform) {
    out.source = 'browser'; out.label = LABEL.browser;
    out.isDark = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches : false;
    return out;
  }
  try {
    const plugin = B.Plugins?.MaterialYou;
    if (!plugin || typeof plugin.getSystemColors !== 'function') {
      out.source = 'browser'; out.label = LABEL.browser; return out;
    }
    const info: any = await withTimeout(plugin.getSystemColors(), 2500);
    if (!info) { out.source = 'browser'; out.label = LABEL.browser; return out; }
    out.sdkInt = Number(info.sdkInt) || 0;
    out.isDark = Boolean(info.isDark);
    out.monetAvailable = Boolean(info.monetAvailable);
    out.seedHex = safeHex(info.seedHex);
    if (info.light && info.dark && typeof info.light === 'object') {
      out.light = info.light; out.dark = info.dark;
    }
    if (info.source === 'monet' && out.light && out.dark) {
      out.source = 'monet'; out.available = true;
      const p = safeHex(out.light.primary);
      out.seedHex = p || out.seedHex;
    } else if (out.seedHex) {
      out.source = 'wallpaper'; out.available = true;
    }
    out.label = LABEL[out.source];
  } catch { out.source = 'browser'; out.label = LABEL.browser; }
  return out;
}

/** 原生 31 角色（camelCase）→ 本仓 CSS 变量命名（--m3-* kebab） */
export function rolesToCssVars(roles: Record<string, string>): Record<string, string> {
  const kebab = (s: string) => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(roles)) {
    const hex = safeHex(v);
    if (hex) vars['--m3-' + kebab(k)] = hex;
  }
  return vars;
}
