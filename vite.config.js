import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@tracker/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@tracker/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
    },
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
    // The status API is a Hosting rewrite in production; send local calls to the live site.
    proxy: {
      '/api': { target: 'https://bms-task-mgt.web.app', changeOrigin: true },
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
  },
})
