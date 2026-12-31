import { defineConfig } from 'vite';
// Isolation lets the on-device AI use every processor core. On GitHub Pages, public/sw.js adds the same headers.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
export default defineConfig({
  base: './',
  server: { headers }, preview: { headers },
  worker: { format: 'es' }, optimizeDeps: { include: ['phonemizer', 'kokoro-js'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 },
});
