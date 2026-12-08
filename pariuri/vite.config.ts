import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = Number(process.env.PORT || 3000);

export default defineConfig({
  root: 'src/web',
  plugins: [react()],
  build: { outDir: '../../dist/web', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: { '/api': `http://localhost:${apiPort}` },
  },
  test: { root: '.', include: ['tests/**/*.test.ts'] },
} as any);
