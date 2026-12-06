import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * 相对 base：GitHub Pages 子路径 /<repo>/ 与本地 file:// 均可直接打开。
 * 无 alias、无模板残留——drop-in 内部全为相对路径。
 */
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist' },
  server: { host: true },
});
