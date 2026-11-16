import { useId } from 'react'

/** Campo de formulario con etiqueta, ayuda y error accesibles. `children` recibe las props de accesibilidad. */
export default function Field({ label, error, hint, children, className = '' }) {
  const id = useId()
  const props = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  }
  return (
    <div className={`campo ${error ? 'con-error' : ''} ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children(props)}
      {hint && !error && (
        <small id={`${id}-hint`} className="texto-suave">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className="error-campo" role="alert">
          {error}
        </small>
      )}
    </div>
  )
}
