import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite 配置：使用 React 插件，开发服务器监听本地
export default defineConfig({
  plugins: [react()],
  // 部署在域名子路径下（如 https://lexilearn.cloud/lx_vibe/），
  // 资源路径改为相对子路径，避免绝对路径导致 404
  base: '/lx_vibe/',
  server: {
    host: true,
    port: 5173,
  },
})
