import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    strictPort: true,
    proxy: {
      '/auth': {
        target: 'http://localhost:3001',
        changeOrigin: true
      },
      '/api/study': {
        target: 'http://localhost:3005',
        changeOrigin: true,
        rewrite: path => path.replace('/api/study', '')
      },
      '/api/groups': {
        target: 'http://localhost:3002',
        changeOrigin: true,
        rewrite: path => path.replace('/api', '')
      }
    }
  }
})
