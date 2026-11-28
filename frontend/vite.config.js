import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// In development, requests to /api are proxied to the FastAPI backend, so the
// browser sees a single origin (no CORS setup needed locally).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_BACKEND || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
