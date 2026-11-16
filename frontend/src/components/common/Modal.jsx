import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/** Diálogo accesible: Esc y clic fuera cierran, el foco se atrapa dentro y se restaura al cerrar. */
export default function Modal({ titulo, onClose, children, tamano = 'md', className = '' }) {
  const idTitulo = useId()
  const caja = useRef(null)

  useEffect(() => {
    const previo = document.activeElement
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Foco inicial seguro
    const elementoInicial = caja.current?.querySelector('[data-autofocus], input, select, textarea, button:not(.modal-cerrar)')
    if (elementoInicial) {
      elementoInicial.focus()
    } else {
      caja.current?.focus()
    }

    const alTeclear = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      }
      if (e.key !== 'Tab') return
      
      // Búsqueda segura de elementos enfocables
      const enfocables = caja.current?.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
      if (!enfocables || enfocables.length === 0) return

      const primero = enfocables[0]
      const ultimo = enfocables[enfocables.length - 1]

      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault()
        primero.focus()
      }
    }

    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = scroll
      previo?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={caja} className={`modal modal-${tamano} ${className}`} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1}>
        <header className="modal-cabecera">
          <h2 id={idTitulo}>{titulo}</h2>
          <button type="button" className="icon-btn modal-cerrar" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </header>
        <div className="modal-cuerpo">{children}</div>
      </div>
    </div>,
    document.body,
  )
}