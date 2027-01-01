import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const HOST = '127.0.0.1';
/** Another port is only for tests beside a running office. */
const BACKEND = process.env.OFFICE_BACKEND ?? 'http://127.0.0.1:3001';

export default defineConfig({
  plugins: [react()],
  server: {
    host: HOST,
    port: 5173,
    strictPort: true,
    // Must match HOST and PORT in apps/backend/src/config.ts.
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true, ws: true },
    },
  },
  // Three.js makes the separately loaded 3D chunk about 1,100 kB.
  build: { chunkSizeWarningLimit: 1150 },
  preview: { host: HOST, port: 4173, strictPort: true },
});
