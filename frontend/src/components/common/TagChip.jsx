/** Etiqueta como píldora. Con `onClick` funciona como chip seleccionable (selección múltiple). */
export default function TagChip({ tag, seleccionada = false, onClick, deshabilitada = false, conteo }) {
  const contenido = (
    <>
      {tag.icono && <span aria-hidden="true">{tag.icono}</span>}
      {tag.nombre}
      {conteo !== undefined && <span className="chip-conteo">{conteo}</span>}
    </>
  )
  if (!onClick) return <span className="pildora">{contenido}</span>
  return (
    <button type="button" className={`chip ${seleccionada ? 'chip-activo' : ''}`} aria-pressed={seleccionada} onClick={onClick} disabled={deshabilitada}>
      {contenido}
    </button>
  )
}
