import { Link } from 'react-router-dom'
import { Store } from 'lucide-react'
import { EmptyState, ErrorState, Spinner } from '../components/common/States'
import TagChip from '../components/common/TagChip'
import FeaturedRow from '../components/home/FeaturedRow'
import Hero from '../components/home/Hero'
import TrustBanner from '../components/home/TrustBanner'
import { useAsync } from '../hooks/useAsync'
import { useTitle } from '../hooks/useTitle'
import { categorias, inicio } from '../services/api'
import { useAuth } from '../context/AuthContext'

export default function InicioView() {
  useTitle('')
  const { user } = useAuth()
  const datos = useAsync((s) => inicio(s), [])
  const cats = useAsync((s) => categorias({ solo_con_negocios: true }, s), [])

  // Listas y propiedades seguras con respaldos en arreglos vacíos
  const categoriasSeguras = Array.isArray(cats?.data) ? cats.data : []
  const destacadosSeguros = Array.isArray(datos?.data?.destacados) ? datos.data.destacados : []
  const mejorCalificadosSeguros = Array.isArray(datos?.data?.mejor_calificados) ? datos.data.mejor_calificados : []
  const ultimosVerificadosSeguros = Array.isArray(datos?.data?.ultimos_verificados) ? datos.data.ultimos_verificados : []

  const vacio = datos.data && destacadosSeguros.length === 0 && mejorCalificadosSeguros.length === 0 && ultimosVerificadosSeguros.length === 0

  return (
    <>
      <Hero />
      <TrustBanner />
      <div className="contenedor seccion">
        {categoriasSeguras.length > 0 && (
          <section className="seccion-interna" aria-labelledby="titulo-cats">
            <div className="fila-titulo">
              <h2 id="titulo-cats">Explora por categoría</h2>
              <Link to="/categorias" className="enlace">Ver todas</Link>
            </div>
            <div className="chips">
              {categoriasSeguras.slice(0, 8).map((c) => (
                <Link key={c.id} to={`/explorar?tag=${c.id}`} className="chip">
                  {c.icono && <span aria-hidden="true">{c.icono}</span>}{c.nombre}<span className="chip-conteo">{c.total_negocios}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {datos.loading && !datos.data && <Spinner />}
        {datos.error && <ErrorState error={datos.error} onRetry={datos.recargar} />}
        
        {destacadosSeguros.length > 0 && (
          <FeaturedRow titulo="Destacados locales" descripcion="Negocios con la Insignia Local Verificada." negocios={destacadosSeguros} />
        )}
        {mejorCalificadosSeguros.length > 0 && (
          <FeaturedRow titulo="Mejor calificados" descripcion="Los favoritos de la comunidad (4 a 5 estrellas)." negocios={mejorCalificadosSeguros} />
        )}
        {ultimosVerificadosSeguros.length > 0 && (
          <FeaturedRow titulo="Últimos verificados" descripcion="Los negocios verificados más recientes." negocios={ultimosVerificadosSeguros} />
        )}
        
        {vacio && (
          <EmptyState titulo="Todavía no hay negocios destacados" icono={Store}>
            Aquí aparecerán los negocios verificados y mejor calificados.{' '}
            <Link to={user ? '/mi-negocio' : '/registro'} state={{ from: '/mi-negocio' }}>Publica el tuyo gratis</Link> o <Link to="/explorar">explora todos los negocios</Link>.
          </EmptyState>
        )}
      </div>
    </>
  )
}