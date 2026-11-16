import { Link } from 'react-router-dom'
import { MapPin, Store } from 'lucide-react'
import { formatoMoneda } from '../../utils/format'
import { Calificacion } from '../common/Stars'
import TagChip from '../common/TagChip'
import VerifiedBadge from '../common/VerifiedBadge'
import ContactButtons from './ContactButtons'
import { urlMedia } from '../../services/api' // <-- Importamos urlMedia

/** Tarjeta de negocio: miniatura, insignia, etiquetas, dirección corta, contacto, estrellas y precio. */
export default function BusinessCard({ negocio: n }) {
  if (!n) return null

  const destino = `/negocio/${n.id}`
  const tagsSeguros = Array.isArray(n.tags) ? n.tags : []

  return (
    <article className="tarjeta" data-testid="tarjeta-negocio">
      <Link to={destino} className="tarjeta-imagen" tabIndex={-1} aria-hidden="true">
        {n.miniatura_url ? (
          /* Aplicamos urlMedia a la miniatura del negocio para que apunte al backend en Railway */
          <img src={urlMedia(n.miniatura_url)} alt="" loading="lazy" width="400" height="267" />
        ) : (
          <div className="imagen-vacia"><Store size={36} /></div>
        )}
      </Link>
      <div className="tarjeta-cuerpo">
        <h3 className="tarjeta-titulo">
          <Link to={destino}>{n.nombre_negocio ?? 'Negocio'}</Link>
          {n.verificado && <VerifiedBadge compacta />}
        </h3>
        {tagsSeguros.length > 0 && (
          <div className="pildoras">
            {tagsSeguros.map((t) => <TagChip key={t.id} tag={t} />)}
          </div>
        )}
        <p className="tarjeta-zona">
          <MapPin size={14} aria-hidden="true" />
          <span>{n.direccion}, {n.zona}</span>
        </p>
        <div className="tarjeta-meta">
          <Calificacion promedio={n.promedio_estrellas} total={n.total_resenas} />
          {n.precio ? (
            <span className="precio" title={n.precio.descripcion}>
              <strong>{formatoMoneda(n.precio.monto)}</strong>
              <small>{n.precio.descripcion}</small>
            </span>
          ) : (
            <span className="precio texto-suave"><small>Precio a consultar</small></span>
          )}
        </div>
        <ContactButtons telefono={n.telefono} whatsapp={n.whatsapp} nombre={n.nombre_negocio} />
      </div>
    </article>
  )
}

export function BusinessCardSkeleton() {
  return (
    <div className="tarjeta tarjeta-esqueleto" aria-hidden="true">
      <div className="tarjeta-imagen esqueleto" />
      <div className="tarjeta-cuerpo">
        <div className="esqueleto linea" style={{ width: '70%' }} />
        <div className="esqueleto linea" style={{ width: '40%' }} />
        <div className="esqueleto linea" style={{ width: '90%' }} />
        <div className="esqueleto linea" style={{ width: '55%' }} />
      </div>
    </div>
  )
}

export function BusinessGrid({ negocios }) {
  const negociosSeguros = Array.isArray(negocios) ? negocios : []

  if (negociosSeguros.length === 0) return null

  return (
    <div className="rejilla-tarjetas">
      {negociosSeguros.map((n) => <BusinessCard key={n.id} negocio={n} />)}
    </div>
  )
}