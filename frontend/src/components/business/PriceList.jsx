import { formatoMoneda } from '../../utils/format'

export default function PriceList({ precios }) {
  if (!precios.length) {
    return <p className="texto-suave">Este negocio no publicó precios. Contáctalo para pedir una cotización.</p>
  }
  return (
    <ul className="lista-precios">
      {precios.map((p) => (
        <li key={p.id}>
          <span>{p.descripcion}{p.es_principal && <em className="etiqueta-principal">Principal</em>}</span>
          <strong>{formatoMoneda(p.monto)}</strong>
        </li>
      ))}
    </ul>
  )
}
