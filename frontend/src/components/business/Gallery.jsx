import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import { urlMedia } from '../services/api' // <-- Importamos el helper de media

/** Galería de trabajos: imagen principal con flechas, deslizar en móvil, teclado y miniaturas. */
export default function Gallery({ imagenes = [], nombre = 'Negocio' }) {
  const [i, setI] = useState(0)
  const inicioToque = useRef(null)

  // Aseguramos que imagenes siempre sea un arreglo seguro
  const imagenesSeguras = Array.isArray(imagenes) ? imagenes : []
  const total = imagenesSeguras.length

  useEffect(() => {
    setI(0)
  }, [total])

  if (!total) {
    return (
      <div className="galeria-vacia" role="img" aria-label="Este negocio aún no tiene fotos">
        <ImageOff size={40} aria-hidden="true" />
        <span>Aún no hay fotos de sus trabajos</span>
      </div>
    )
  }

  const ir = (n) => setI((n + total) % total)

  return (
    <div className="galeria" aria-roledescription="carrusel" aria-label={`Fotos de ${nombre}`}>
      <div
        className="galeria-principal"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') ir(i - 1)
          if (e.key === 'ArrowRight') ir(i + 1)
        }}
        onTouchStart={(e) => (inicioToque.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - (inicioToque.current ?? 0)
          if (Math.abs(dx) > 40) ir(dx < 0 ? i + 1 : i - 1)
        }}
      >
        {/* Usamos urlMedia para transformar la ruta relativa en absoluta hacia el backend */}
        <img src={urlMedia(imagenesSeguras[i]?.url)} alt={`${nombre}: foto ${i + 1} de ${total}`} data-testid="galeria-imagen" />
        {total > 1 && (
          <>
            <button type="button" className="galeria-flecha izq" onClick={() => ir(i - 1)} aria-label="Foto anterior"><ChevronLeft size={22} /></button>
            <button type="button" className="galeria-flecha der" onClick={() => ir(i + 1)} aria-label="Foto siguiente"><ChevronRight size={22} /></button>
            <span className="galeria-contador">{i + 1} / {total}</span>
          </>
        )}
      </div>
      {total > 1 && (
        <div className="galeria-miniaturas">
          {imagenesSeguras.map((im, n) => (
            <button key={im.id ?? n} type="button" className={n === i ? 'activa' : ''} onClick={() => setI(n)} aria-label={`Ver foto ${n + 1}`} aria-current={n === i}>
              {/* Aplicamos urlMedia también a la miniatura */}
              <img src={urlMedia(im.miniatura_url)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}