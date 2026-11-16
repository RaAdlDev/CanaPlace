import { useId, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import BusinessCard from '../business/BusinessCard'

/** Carrusel horizontal (scroll-snap): se desliza con el dedo en móvil y con flechas en escritorio. */
export default function FeaturedRow({ titulo, descripcion, negocios }) {
  const pista = useRef(null)
  const idTitulo = useId()
  const mover = (dir) => pista.current?.scrollBy({ left: dir * pista.current.clientWidth * 0.85, behavior: 'smooth' })

  return (
    <section className="seccion-interna" aria-labelledby={idTitulo}>
      <div className="fila-titulo">
        <div>
          <h2 id={idTitulo}>{titulo}</h2>
          {descripcion && <p className="texto-suave">{descripcion}</p>}
        </div>
        <div className="carrusel-flechas">
          <button type="button" className="icon-btn borde" onClick={() => mover(-1)} aria-label={`${titulo}: anterior`}><ChevronLeft size={20} /></button>
          <button type="button" className="icon-btn borde" onClick={() => mover(1)} aria-label={`${titulo}: siguiente`}><ChevronRight size={20} /></button>
        </div>
      </div>
      <div className="carrusel" ref={pista} tabIndex={0} aria-label={titulo}>
        {negocios.map((n) => (
          <div className="carrusel-item" key={n.id}><BusinessCard negocio={n} /></div>
        ))}
      </div>
    </section>
  )
}
