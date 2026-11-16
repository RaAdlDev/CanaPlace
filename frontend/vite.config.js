import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo y en `vite preview`, /api y /media se envían al backend (evita CORS).
// En producción (Docker) esa misma tarea la hace nginx (ver nginx.conf).
const backend = process.env.VITE_PROXY_TARGET || 'http://localhost:8000'
const proxy = { '/api': backend, '/media': backend }

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173, proxy },
  preview: { host: true, port: 4173, proxy },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
    css: false,
    include: ['src/**/*.test.{js,jsx}'],
  },
})
