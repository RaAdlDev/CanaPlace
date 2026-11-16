import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ExternalLink, MapPin, Pencil, QrCode, Trash2 } from 'lucide-react'
import ContactButtons from '../components/business/ContactButtons'
import Gallery from '../components/business/Gallery'
import PriceList from '../components/business/PriceList'
import QrModal from '../components/business/QrModal'
import RelatedBusinesses from '../components/business/RelatedBusinesses'
import ReviewSection from '../components/business/ReviewSection'
import Button from '../components/common/Button'
import ConfirmDialog from '../components/common/ConfirmDialog'
import { Stars } from '../components/common/Stars'
import { ErrorState, Spinner } from '../components/common/States'
import TagChip from '../components/common/TagChip'
import VerifiedBadge from '../components/common/VerifiedBadge'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useAsync } from '../hooks/useAsync'
import { useTitle } from '../hooks/useTitle'
import { negocios } from '../services/api'
import { parseApiError } from '../utils/errors'
import { formatoTelefono, pluralResenas } from '../utils/format'

export default function BusinessDetailView() {
  const { id } = useParams()
  const { user, refrescarUsuario } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [verQr, setVerQr] = useState(false)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const [borrando, setBorrando] = useState(false)

  const { data: n, error, loading, recargar } = useAsync((s) => negocios.detalle(id, s), [id])
  useTitle(n?.nombre_negocio)

  if (loading && !n) return <div className="contenedor seccion"><Spinner /></div>
  if (error) return <div className="contenedor seccion"><ErrorState error={error} onRetry={recargar} /></div>
  if (!n) return null

  // Listas y propiedades seguras
  const tagsSeguros = Array.isArray(n.tags) ? n.tags : []
  const imagenesSeguras = Array.isArray(n.imagenes) ? n.imagenes : []
  const preciosSeguros = Array.isArray(n.precios) ? n.precios : []

  // Editar / eliminar: solo visibles para el propietario (el backend también lo exige).
  const esDueno = user?.id === n.propietario_id
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${n.direccion ?? ''}, ${n.municipio ?? ''}, ${n.estado ?? ''}`)}`

  async function eliminar() {
    setBorrando(true)
    try {
      await negocios.eliminar(n.id)
      await refrescarUsuario()
      toast.success('Tu negocio fue eliminado')
      navigate('/mi-negocio', { replace: true })
    } catch (err) {
      toast.error(parseApiError(err).message)
      setBorrando(false)
      setConfirmarBorrado(false)
    }
  }

  return (
    <div className="contenedor seccion">
      <div className="detalle-grid">
        <div className="detalle-galeria"><Gallery imagenes={imagenesSeguras} nombre={n.nombre_negocio} /></div>

        <header className="detalle-cabecera">
          <div className="detalle-titulo">
            <h1>{n.nombre_negocio}</h1>
            {n.verificado && <VerifiedBadge />}
          </div>
          {tagsSeguros.length > 0 && <div className="pildoras">{tagsSeguros.map((t) => <TagChip key={t.id} tag={t} />)}</div>}
          <div className="detalle-calificacion">
            <Stars valor={n.promedio_estrellas ?? 0} tamano={20} />
            <span>
              {n.total_resenas ? <><strong>{(n.promedio_estrellas ?? 0).toFixed(1)}</strong> / 5 · {pluralResenas(n.total_resenas)}</> : 'Sin reseñas aún'}
            </span>
          </div>
        </header>

        <aside className="detalle-contacto" aria-label="Contacto y ubicación">
          <div className="tarjeta-lateral">
            <h2>Contacto y ubicación</h2>
            <p className="direccion">
              <MapPin size={18} aria-hidden="true" />
              <span>{n.direccion}<br />{n.municipio}, {n.estado}</span>
            </p>
            <a className="enlace enlace-mapa" href={mapa} target="_blank" rel="noopener noreferrer">
              Ver en el mapa <ExternalLink size={14} aria-hidden="true" />
            </a>
            <dl className="datos-contacto">
              {n.telefono && (<><dt>Teléfono</dt><dd>{formatoTelefono(n.telefono)}</dd></>)}
              {n.whatsapp && (<><dt>WhatsApp</dt><dd>{formatoTelefono(n.whatsapp)}</dd></>)}
            </dl>
            <ContactButtons telefono={n.telefono} whatsapp={n.whatsapp} nombre={n.nombre_negocio} grande />
            <Button variant="secondary" className="btn-bloque" onClick={() => setVerQr(true)}>
              <QrCode size={18} aria-hidden="true" /> Ver / Descargar código QR imprimible
            </Button>
            {esDueno && (
              <div className="herramientas-dueno" data-testid="herramientas-dueno">
                <Link to="/mi-negocio" className="btn btn-primary"><Pencil size={16} aria-hidden="true" /> Editar</Link>
                <Button variant="danger" onClick={() => setConfirmarBorrado(true)}><Trash2 size={16} aria-hidden="true" /> Eliminar</Button>
              </div>
            )}
          </div>
        </aside>

        <section className="detalle-info" aria-label="Información del negocio">
          <h2>Acerca de este negocio</h2>
          <p className="descripcion">{n.descripcion}</p>
          <h2>Precios</h2>
          <PriceList precios={preciosSeguros} />
        </section>

        <div className="detalle-resenas"><ReviewSection negocio={n} onChanged={recargar} /></div>
      </div>

      <RelatedBusinesses id={n.id} />

      {verQr && <QrModal negocio={n} onClose={() => setVerQr(false)} />}
      {confirmarBorrado && (
        <ConfirmDialog titulo="Eliminar mi negocio" mensaje="Se eliminarán tu negocio, sus fotos y sus reseñas de forma permanente. Después podrás publicar uno nuevo." confirmar="Sí, eliminar" peligro cargando={borrando} onConfirm={eliminar} onCancel={() => setConfirmarBorrado(false)} />
      )}
    </div>
  )
}