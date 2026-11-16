import { MessageCircle, Phone } from 'lucide-react'
import { enlaceTelefono, enlaceWhatsapp } from '../../utils/format'

/** Botones de contacto rápido: llamada y WhatsApp (solo los medios que el negocio registró). */
export default function ContactButtons({ telefono, whatsapp, nombre, grande = false }) {
  if (!telefono && !whatsapp) return null
  const tam = grande ? '' : 'btn-sm'
  return (
    <div className="contacto-botones">
      {telefono && (
        <a className={`btn btn-secondary ${tam}`} href={enlaceTelefono(telefono)} aria-label={`Llamar a ${nombre}`}>
          <Phone size={16} aria-hidden="true" /> Llamar
        </a>
      )}
      {whatsapp && (
        <a
          className={`btn btn-whatsapp ${tam}`}
          href={enlaceWhatsapp(whatsapp, `Hola, vi tu negocio ${nombre} en CanaPlace.`)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Escribir por WhatsApp a ${nombre}`}
        >
          <MessageCircle size={16} aria-hidden="true" /> WhatsApp
        </a>
      )}
    </div>
  )
}
