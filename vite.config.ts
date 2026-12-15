import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { localProjectsPlugin } from './scripts/localProjectsPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localProjectsPlugin()],
  resolve: {
    alias: {
      // 运行时预览：react-native 系包在浏览器里指向 react-native-web 实现
      'react-native': path.resolve(__dirname, 'node_modules/react-native-web/dist'),
    },
  },
})
