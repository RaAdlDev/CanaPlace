/**
 * Tabla responsive: en pantallas anchas es una tabla; en móvil cada fila se vuelve una tarjeta
 * (cada celda muestra su título gracias a data-label).
 */
export default function DataTable({ columnas, filas, clave = 'id', etiqueta }) {
  return (
    <div className="tabla-envoltorio">
      <table className="tabla" aria-label={etiqueta}>
        <thead>
          <tr>{columnas.map((c) => <th key={c.titulo} scope="col">{c.titulo}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f[clave]} data-testid="fila">
              {columnas.map((c) => <td key={c.titulo} data-label={c.titulo} className={c.className}>{c.render(f)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
