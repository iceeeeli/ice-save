import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // 部署到 GitHub Pages 子路径时由 CI / 脚本注入，如 VITE_BASE=/ice-save/
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: { host: true, port: 5180 },
})
