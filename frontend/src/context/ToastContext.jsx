import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Info, XCircle } from 'lucide-react'

const ToastContext = createContext(null)
const ICONOS = { success: CheckCircle2, error: XCircle, info: Info }

export function ToastProvider({ children }) {
  const [avisos, setAvisos] = useState([])
  const siguiente = useRef(1)

  const quitar = useCallback((id) => setAvisos((a) => a.filter((x) => x.id !== id)), [])
  const mostrar = useCallback(
    (tipo, mensaje) => {
      const id = siguiente.current++
      setAvisos((a) => [...a.slice(-3), { id, tipo, mensaje }])
      setTimeout(() => quitar(id), tipo === 'error' ? 6000 : 4000)
    },
    [quitar],
  )

  const toast = useMemo(
    () => ({
      success: (m) => mostrar('success', m),
      error: (m) => mostrar('error', m),
      info: (m) => mostrar('info', m),
    }),
    [mostrar],
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {avisos.map((a) => {
          const Icono = ICONOS[a.tipo]
          return (
            <div key={a.id} className={`toast toast-${a.tipo}`} onClick={() => quitar(a.id)}>
              <Icono size={18} aria-hidden="true" />
              <span>{a.mensaje}</span>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
