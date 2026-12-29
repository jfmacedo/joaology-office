import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const HOST = '127.0.0.1';

export default defineConfig({
  plugins: [react()],
  server: {
    host: HOST,
    port: 5173,
    strictPort: true,
    // Must match HOST and PORT in apps/backend/src/config.ts.
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  // Three.js makes the separately loaded 3D chunk about 1,050 kB.
  build: { chunkSizeWarningLimit: 1100 },
  preview: { host: HOST, port: 4173, strictPort: true },
});
