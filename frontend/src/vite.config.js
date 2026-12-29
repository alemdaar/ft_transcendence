import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    strictPort: true,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        ws: true
      },
      '/auth': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyRes', (response, request) => {
            const path = request.url?.split('?')[0]
            if (request.method !== 'GET' || path !== '/auth/42/callback' || response.statusCode !== 409) return

            response.statusCode = 303
            response.statusMessage = 'See Other'
            response.headers.location = '/login?authError=account-exists'
          })
        }
      },
      '/api/study': {
        target: 'http://localhost:3005',
        changeOrigin: true,
        rewrite: path => path.replace('/api/study', '')
      },
      '/api/friends': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: path => path.replace('/api', '')
      },
      '/api/users': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: path => path.replace('/api', '')
      },
      '/api/groups': {
        target: 'http://localhost:3002',
        changeOrigin: true,
        rewrite: path => path.replace('/api', '')
      }
    }
  }
})
