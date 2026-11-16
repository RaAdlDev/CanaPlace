import { ChevronLeft, ChevronRight } from 'lucide-react'

export default function Pagination({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null
  return (
    <nav className="paginacion" aria-label="Paginación">
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronLeft size={16} aria-hidden="true" /> Anterior
      </button>
      <span className="paginacion-info" aria-live="polite">
        Página <strong>{page}</strong> de {pages}
      </span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(page + 1)} disabled={page >= pages}>
        Siguiente <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  )
}
