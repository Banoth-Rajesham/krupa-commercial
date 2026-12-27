import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'node:url'
import { contentPolicy } from './vite-security.js'

export default defineConfig({
  plugins: [react(), contentPolicy()],
  build: {
    // rates.html is the technicians' page. It is separate, so phones do not load the whole billing app.
    rolldownOptions: { input: ['index.html', 'rates.html'] },
  },
  worker: { format: 'es' },
  resolve: {
    alias: {
      "@": path.resolve(fileURLToPath(new URL('.', import.meta.url)), 'src'),
    },
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:5000',
    },
  },
})
