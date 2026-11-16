import { formatoMoneda } from '../../utils/format'

export default function PriceList({ precios }) {
  // Extracción segura asegurando que siempre sea un arreglo
  const preciosSeguros = Array.isArray(precios) ? precios : []

  if (preciosSeguros.length === 0) {
    return <p className="texto-suave">Este negocio no publicó precios. Contáctalo para pedir una cotización.</p>
  }

  return (
    <ul className="lista-precios">
      {preciosSeguros.map((p) => (
        <li key={p.id}>
          <span>{p.descripcion}{p.es_principal && <em className="etiqueta-principal">Principal</em>}</span>
          <strong>{formatoMoneda(p.monto)}</strong>
        </li>
      ))}
    </ul>
  )
}