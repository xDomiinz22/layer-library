import type { ThemeMode } from '@shared/types'

const KEY = 'theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

export function readTheme(): ThemeMode {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

function paint(mode: ThemeMode): void {
  const dark = mode === 'dark' || (mode === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export function applyTheme(mode: ThemeMode): void {
  localStorage.setItem(KEY, mode)
  paint(mode)
  void window.api.setTheme(mode)
}

/** Aplica el tema guardado antes del primer render y sigue los cambios del sistema. */
export function initTheme(): void {
  applyTheme(readTheme())
  media.addEventListener('change', () => paint(readTheme()))
}
