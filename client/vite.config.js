import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// dev server proxies /api to the Express backend on port 4000
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
})
