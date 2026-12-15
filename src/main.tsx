import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initializeProjects } from './store/projectStore'

void initializeProjects().then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)).catch((error: unknown) => {
  console.error('读取本地项目失败', error)
  document.getElementById('root')!.textContent = '无法读取本地项目，请刷新重试或检查浏览器存储权限。原有数据未被覆盖。'
})
