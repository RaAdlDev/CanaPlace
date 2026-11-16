import { Star } from 'lucide-react'

/** Muestra una calificación con estrellas (soporta decimales: 4.5 pinta media estrella). */
export function Stars({ valor = 0, tamano = 16 }) {
  return (
    <span className="estrellas" role="img" aria-label={`${valor} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const relleno = Math.max(0, Math.min(1, valor - (n - 1)))
        return (
          <span key={n} className="estrella" style={{ width: tamano, height: tamano }}>
            <Star size={tamano} className="estrella-vacia" aria-hidden="true" />
            <span className="estrella-llena" style={{ width: `${relleno * 100}%` }}>
              <Star size={tamano} aria-hidden="true" />
            </span>
          </span>
        )
      })}
    </span>
  )
}

/** Selector de 1 a 5 estrellas (accesible con teclado, como un grupo de radios). */
export function StarsInput({ valor, onChange, nombre = 'Calificación' }) {
  return (
    <div className="estrellas-input" role="radiogroup" aria-label={nombre}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={valor === n}
          aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
          className={n <= valor ? 'activa' : ''}
          onClick={() => onChange(n)}
        >
          <Star size={30} />
        </button>
      ))}
    </div>
  )
}

/** ⭐ 4.8 / 5 (12) — resumen compacto para tarjetas. */
export function Calificacion({ promedio, total }) {
  if (!total) return <span className="calificacion sin-calificar">Sin reseñas aún</span>
  return (
    <span className="calificacion" aria-label={`Calificación ${promedio} de 5, ${total} reseñas`}>
      <Star size={16} className="icono-estrella" aria-hidden="true" />
      <strong>{promedio.toFixed(1)}</strong>
      <span className="texto-suave"> / 5 ({total})</span>
    </span>
  )
}
