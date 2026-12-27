/** true si hay un diálogo o menú abierto: los atajos globales no deben actuar. */
export function overlayOpen(): boolean {
  return document.querySelector('dialog[open], .menu') != null
}

/** true si la tecla va dirigida a un campo de texto o a un desplegable. */
export function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null
  if (!t?.closest) return false
  if (t instanceof HTMLInputElement && (t.type === 'checkbox' || t.type === 'radio')) return false
  return t.closest('input, textarea, select') != null
}
