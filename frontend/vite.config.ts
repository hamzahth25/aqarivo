import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Must match FRONTEND_ORIGIN in backend/.env. Fail instead of moving to
    // another port, because the backend would then refuse to save changes.
    port: 5173,
    strictPort: true,
    proxy: { '/api': process.env.AQARIVO_API_ORIGIN || 'http://localhost:5000' },
  },
})
