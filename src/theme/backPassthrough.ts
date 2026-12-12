/* 第 7 轮 · 混合开发插件的「返回键穿透」Web 侧
 * ------------------------------------------------------------
 * 原生 MainActivity 覆写 onBackPressed → 先 evaluateJavascript 调
 * window.__STX_BACK__()，把返回键穿透到 Web 层；Web 层返回 true 表示已消费
 * （关闭底页/弹窗、回退 history），false 才回落到 WebView.goBack() / finish()。
 * 插件同时通过 notifyListeners('backPressed') 广播，便于其它混合页面订阅；
 * 普通浏览器里降级为 popstate / Escape 兼容路径，不改变原有行为。
 */
export type BackHandler = (source?: 'native' | 'popstate') => boolean;

let handler: BackHandler = () => false;

export function installBackPassthrough(fn: BackHandler): () => void {
  handler = fn;
  const w = window as any;
  w.__STX_BACK__ = () => { try { return !!handler(); } catch { return false; } };
  /* 插件事件通道（仅原生桥存在时注册，不 import @capacitor/core） */
  let remove: (() => void) | null = null;
  try {
    const p = w.Capacitor?.Plugins?.BackPassthrough;
    if (p && typeof p.addListener === 'function') {
      const h = p.addListener('backPressed', () => { try { handler(); } catch {} });
      remove = typeof h?.remove === 'function' ? () => h.remove() : null;
    }
  } catch {}
  /* popstate 不能再触发 history.back()，否则自激循环；只做 UI 收起 */
  const onPop = () => { try { handler('popstate'); } catch {} };
  window.addEventListener('popstate', onPop);
  return () => {
    window.removeEventListener('popstate', onPop);
    remove?.();
    if (w.__STX_BACK__) delete w.__STX_BACK__;
  };
}
