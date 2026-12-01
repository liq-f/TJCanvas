import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';

/**
 * 版本号只有一个来源：android/app/build.gradle。
 * 这里读出来注入前端，避免「gradle 里升了版本、界面还写着旧号」。
 */
function appVersion() {
  let code = 1;
  let name = '0.0.0';
  try {
    const g = fs.readFileSync('android/app/build.gradle', 'utf8');
    const c = g.match(/versionCode\s+(\d+)/);
    const n = g.match(/versionName\s+"([^"]+)"/);
    if (c) code = Number(c[1]);
    if (n) name = n[1];
  } catch {
    /* 没有 Android 工程时退回默认值 */
  }
  return { code, name };
}

const v = appVersion();

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION_CODE__: JSON.stringify(v.code),
    __APP_VERSION_NAME__: JSON.stringify(v.name),
  },
  server: {
    port: 5301,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5300',
        changeOrigin: true,
      },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
