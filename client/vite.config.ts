import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funciona en servidor local (/) y en GitHub Pages (/trading-app/).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ['lightweight-charts'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
