import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`          -> dist/          (served by FastAPI, uses /api)
// `npm run build:offline`  -> dist-offline/  (one self-contained HTML, in-browser model + local storage)
export default defineConfig(({ mode }) => ({
  plugins: mode === 'offline' ? [react(), viteSingleFile()] : [react()],
  define: { __OFFLINE__: JSON.stringify(mode === 'offline') },
  build: { outDir: mode === 'offline' ? 'dist-offline' : 'dist', chunkSizeWarningLimit: 2000 },
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
}))
