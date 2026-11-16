import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, QrCode, Trash2 } from 'lucide-react'
import BusinessForm from '../components/business/BusinessForm'
import ImageManager from '../components/business/ImageManager'
import QrModal from '../components/business/QrModal'
import Button from '../components/common/Button'
import ConfirmDialog from '../components/common/ConfirmDialog'
import { Calificacion } from '../components/common/Stars'
import { ErrorState, Spinner } from '../components/common/States'
import VerifiedBadge from '../components/common/VerifiedBadge'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useAsync } from '../hooks/useAsync'
import { useTitle } from '../hooks/useTitle'
import { categorias, negocios } from '../services/api'
import { parseApiError } from '../utils/errors'

/** "Mi negocio": cada usuario gestiona su única publicación (crear, editar fotos y datos, QR, eliminar). */
export default function DashboardView() {
  useTitle('Mi negocio')
  const { user, refrescarUsuario } = useAuth()
  const toast = useToast()
  const [verQr, setVerQr] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [borrando, setBorrando] = useState(false)

  const tieneNegocio = user.negocio_id != null
  const tags = useAsync((s) => categorias({}, s), [])
  const negocio = useAsync((s) => (tieneNegocio ? negocios.mio(s) : Promise.resolve(null)), [user.negocio_id])

  if ((negocio.loading && negocio.data === undefined) || (tags.loading && !tags.data)) return <div className="contenedor seccion"><Spinner /></div>
  if (negocio.error || tags.error) return <div className="contenedor seccion"><ErrorState error={negocio.error || tags.error} onRetry={() => { negocio.recargar(); tags.recargar() }} /></div>

  async function crear(payload) {
    await negocios.crear(payload)
    await refrescarUsuario()
    toast.success('¡Tu negocio ya está publicado! Ahora agrega fotos de tus trabajos.')
  }

  async function guardar(payload) {
    await negocios.actualizar(negocio.data.id, payload)
    toast.success('Cambios guardados')
    negocio.recargar()
  }

  async function eliminar() {
    setBorrando(true)
    try {
      await negocios.eliminar(negocio.data.id)
      await refrescarUsuario()
      toast.success('Tu negocio fue eliminado')
      setConfirmar(false)
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setBorrando(false)
    }
  }

  // ---------------------------------------------------------------- aún no publica
  if (!negocio.data) {
    return (
      <div className="contenedor seccion dashboard">
        <h1 className="titulo-pagina">Publica tu negocio gratis</h1>
        <p className="texto-suave subtitulo-pagina">Hola, {user.nombre}. Completa los datos y tu negocio aparecerá en el directorio al instante. Después podrás agregar fotos.</p>
        <div className="panel"><BusinessForm tags={tags.data ?? []} onSubmit={crear} textoEnviar="Publicar mi negocio" /></div>
      </div>
    )
  }

  // ---------------------------------------------------------------- ya tiene negocio
  const n = negocio.data
  return (
    <div className="contenedor seccion dashboard">
      <h1 className="titulo-pagina">Mi negocio</h1>

      <section className="panel resumen-negocio" aria-label="Resumen de mi negocio">
        <div>
          <h2>{n.nombre_negocio}</h2>
          <p className="estado-verificacion">
            {n.verificado ? <VerifiedBadge /> : <span className="texto-suave" data-testid="pendiente-verificacion">Aún sin verificar: un administrador puede otorgarte la Insignia Local Verificada.</span>}
          </p>
          <Calificacion promedio={n.promedio_estrellas} total={n.total_resenas} />
        </div>
        <div className="acciones-resumen">
          <Link to={`/negocio/${n.id}`} className="btn btn-secondary"><Eye size={16} aria-hidden="true" /> Ver mi página pública</Link>
          <Button variant="secondary" onClick={() => setVerQr(true)}><QrCode size={16} aria-hidden="true" /> Código QR</Button>
        </div>
      </section>

      <section className="panel" aria-labelledby="titulo-fotos">
        <h2 id="titulo-fotos">Fotos de tus trabajos</h2>
        <ImageManager negocioId={n.id} imagenes={n.imagenes} onChanged={negocio.recargar} />
      </section>

      <section className="panel" aria-labelledby="titulo-datos">
        <h2 id="titulo-datos">Información del negocio</h2>
        <BusinessForm key={n.fecha_actualizacion} negocio={n} tags={tags.data ?? []} onSubmit={guardar} textoEnviar="Guardar cambios" />
      </section>

      <section className="panel zona-peligro" aria-labelledby="titulo-peligro">
        <h2 id="titulo-peligro">Eliminar mi negocio</h2>
        <p className="texto-suave">Se borrarán tu publicación, sus fotos y sus reseñas. Esta acción no se puede deshacer.</p>
        <Button variant="danger" onClick={() => setConfirmar(true)}><Trash2 size={16} aria-hidden="true" /> Eliminar mi negocio</Button>
      </section>

      {verQr && <QrModal negocio={n} onClose={() => setVerQr(false)} />}
      {confirmar && <ConfirmDialog titulo="Eliminar mi negocio" mensaje="¿Seguro que quieres eliminarlo? Se perderán sus fotos y reseñas." confirmar="Sí, eliminar" peligro cargando={borrando} onConfirm={eliminar} onCancel={() => setConfirmar(false)} />}
    </div>
  )
}
