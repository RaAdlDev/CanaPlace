import { AlertTriangle, Loader2, SearchX } from 'lucide-react'
import { parseApiError } from '../../utils/errors'
import Button from './Button'

export function Spinner({ texto = 'Cargando…' }) {
  return (
    <div className="estado estado-cargando" role="status">
      <Loader2 className="spin" size={28} aria-hidden="true" />
      <span>{texto}</span>
    </div>
  )
}

export function EmptyState({ titulo, children, icono: Icono = SearchX }) {
  return (
    <div className="estado">
      <Icono size={40} aria-hidden="true" />
      <h3>{titulo}</h3>
      {children && <p className="texto-suave">{children}</p>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  const { message, status } = parseApiError(error)
  return (
    <div className="estado estado-error" role="alert">
      <AlertTriangle size={40} aria-hidden="true" />
      <h3>{status === 404 ? 'No encontrado' : 'No pudimos cargar la información'}</h3>
      <p className="texto-suave">{message}</p>
      {onRetry && status !== 404 && (
        <Button variant="secondary" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  )
}
