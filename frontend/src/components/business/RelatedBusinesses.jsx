import { negocios } from '../../services/api'
import { useAsync } from '../../hooks/useAsync'
import { BusinessGrid } from './BusinessCard'

/** Recomendaciones: negocios con etiquetas en común. No muestra nada si no hay. */
export default function RelatedBusinesses({ id }) {
  const { data } = useAsync((signal) => negocios.relacionados(id, 4, signal), [id])
  if (!data?.length) return null
  return (
    <section className="seccion-interna" aria-labelledby="titulo-relacionados">
      <h2 id="titulo-relacionados">Negocios similares</h2>
      <BusinessGrid negocios={data} />
    </section>
  )
}
