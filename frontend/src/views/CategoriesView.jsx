import { Link } from 'react-router-dom'
import { Tag } from 'lucide-react'
import { EmptyState, ErrorState, Spinner } from '../components/common/States'
import { useAsync } from '../hooks/useAsync'
import { useTitle } from '../hooks/useTitle'
import { categorias } from '../services/api'

/** Cuadrícula de categorías. Al elegir una, se abre Explorar con esa etiqueta preseleccionada. */
export default function CategoriesView() {
  useTitle('Categorías')
  const { data, error, loading, recargar } = useAsync((s) => categorias({}, s), [])

  // Lista segura de categorías con respaldo a arreglo vacío
  const categoriasSeguras = Array.isArray(data) ? data : []

  return (
    <div className="contenedor seccion">
      <h1 className="titulo-pagina">Categorías</h1>
      <p className="texto-suave subtitulo-pagina">Navega por sectores y encuentra al emprendedor que necesitas.</p>
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={recargar} />}
      {data && categoriasSeguras.length === 0 && <EmptyState titulo="Aún no hay categorías" icono={Tag}>Un administrador debe crearlas desde el panel.</EmptyState>}
      {categoriasSeguras.length > 0 && (
        <ul className="rejilla-categorias">
          {categoriasSeguras.map((c) => (
            <li key={c.id}>
              <Link to={`/explorar?tag=${c.id}`} className="categoria-tarjeta" data-testid="categoria">
                <span className="categoria-icono" aria-hidden="true">{c.icono || '🏷️'}</span>
                <strong>{c.nombre}</strong>
                <span className="texto-suave">
                  {c.total_negocios === 0 ? 'Aún sin negocios' : `${c.total_negocios} ${c.total_negocios === 1 ? 'emprendedor activo' : 'emprendedores activos'}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}