import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App'
import './index.css'

// PWA：只在浏览器里手动注册 sw.js（APK 内资源本地化，注册 SW 反而报错，跳过）。
// 不 import 'virtual:pwa-register'（依赖 workbox-window，CI 缺依赖会构建失败）。
if (
  import.meta.env.VITE_DISABLE_PWA !== '1' &&
  !Capacitor.isNativePlatform() &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {/* 注册失败不影响主流程 */})
  })
}

const container = document.getElementById('root')
if (!container) throw new Error('#root 不存在')

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
