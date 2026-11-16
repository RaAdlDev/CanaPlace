import { Loader2 } from 'lucide-react'

/** Botón con estados de carga. variant: primary | secondary | ghost | danger */
export default function Button({ variant = 'primary', size, loading = false, disabled, className = '', children, type = 'button', ...rest }) {
  const clases = ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', className].filter(Boolean).join(' ')
  return (
    <button type={type} className={clases} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <Loader2 size={16} className="spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
