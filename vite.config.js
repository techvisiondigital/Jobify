import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**', '**/*.pdf', '**/*.tmp', '**/.jobify-test-*/**'] },
    proxy: {
      '/api': {
        target: process.env.JOBIFY_DEV_API || 'http://127.0.0.1:5000',
        changeOrigin: true
      },
      '/uploads': {
        target: process.env.JOBIFY_DEV_API || 'http://127.0.0.1:5000',
        changeOrigin: true
      }
    }
  }
})
