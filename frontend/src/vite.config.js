import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { cwd } from 'node:process'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
        proxy: {
            '/api/groups': {
                target: loadEnv(mode, cwd(), 'GROUP_SERVICE_URL').GROUP_SERVICE_URL || 'http://localhost:3002',
                changeOrigin: true,
                rewrite: path => path.replace(/^\/api\/groups(?=[/?]|$)/, '/groups')
            },
            '/peer-request': { target: 'http://localhost:3005', changeOrigin: true },
            '/session/': {
                target: 'http://localhost:3005',
                changeOrigin: true,
                rewrite: path => path.replace(/^\/session\//, '/sessions/')
            },
            '^/sessions/\\d+/completed(?:\\?|$)': {
                target: 'http://localhost:3005',
                changeOrigin: true,
                rewrite: path => path.replace(/^\/sessions\//, '/session/')
            },
            '^/sessions/\\d+/(arrived|on-the-way|accept|messages|leaveit)(?:\\?|$)': {
                target: 'http://localhost:3005',
                changeOrigin: true
            },
            '/auth': {
                target: 'http://localhost:3001',
                changeOrigin: true
            }
        }
    }
}))
