import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, Vite corre aparte del backend; proxyeamos /api y /ws
// hacia Fastify (puerto 3000) para trabajar con un solo origen.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/ws': { target: 'ws://localhost:3000', ws: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
