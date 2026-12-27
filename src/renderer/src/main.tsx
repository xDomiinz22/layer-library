import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initTheme } from './lib/theme'
import '@fontsource-variable/hanken-grotesk/wght.css'
import './styles.css'

function boot(): void {
  initTheme()
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}

if (import.meta.env.DEV && !(window as { api?: unknown }).api) {
  import('./lib/devApi').then((m) => {
    m.installDevApi()
    boot()
  })
} else {
  boot()
}
