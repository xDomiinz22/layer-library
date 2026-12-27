import { useLayoutEffect, useRef, type ReactNode } from 'react'

/**
 * <dialog> nativo en modo modal: el navegador se encarga de atrapar el foco,
 * inutilizar el fondo y devolver el foco a su sitio al cerrar.
 */
export function Modal({
  label,
  className = '',
  onClose,
  children
}: {
  label: string
  className?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-body">{children}</div>
    </dialog>
  )
}
