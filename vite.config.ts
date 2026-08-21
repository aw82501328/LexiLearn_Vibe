import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite 配置：使用 React 插件，开发服务器监听本地
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
})
