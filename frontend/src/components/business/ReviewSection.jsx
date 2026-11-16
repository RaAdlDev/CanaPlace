import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { resenas } from '../../services/api'
import { parseApiError } from '../../utils/errors'
import { formatoFecha } from '../../utils/format'
import Button from '../common/Button'
import ConfirmDialog from '../common/ConfirmDialog'
import Pagination from '../common/Pagination'
import { Stars, StarsInput } from '../common/Stars'
import { EmptyState, ErrorState, Spinner } from '../common/States'

const LIMITE = 5

function ReviewForm({ inicial, onGuardar, onCancelar }) {
  const [estrellas, setEstrellas] = useState(inicial?.estrellas ?? 0)
  const [comentario, setComentario] = useState(inicial?.comentario ?? '')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    if (!estrellas) return setError('Elige de 1 a 5 estrellas')
    setEnviando(true)
    setError('')
    try {
      await onGuardar({ estrellas, comentario: comentario.trim() || null })
    } catch (err) {
      setError(parseApiError(err).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="form-resena" onSubmit={enviar} noValidate>
      <h3>{inicial ? 'Editar tu reseña' : 'Califica este negocio'}</h3>
      <StarsInput valor={estrellas} onChange={setEstrellas} />
      <div className="campo">
        <label htmlFor="comentario-resena">Comentario (opcional)</label>
        <textarea id="comentario-resena" rows={3} maxLength={1000} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Cuéntanos cómo fue tu experiencia" />
      </div>
      {error && <p className="error-campo" role="alert">{error}</p>}
      <div className="acciones-form">
        <Button type="submit" loading={enviando}>{inicial ? 'Guardar cambios' : 'Publicar reseña'}</Button>
        {onCancelar && <Button variant="ghost" onClick={onCancelar}>Cancelar</Button>}
      </div>
    </form>
  )
}

/** Reseñas: lista paginada, formulario de calificación (0–5 estrellas) y moderación por admins. */
export default function ReviewSection({ negocio, onChanged }) {
  const { user, esAdmin } = useAuth()
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [editando, setEditando] = useState(false)
  const [porBorrar, setPorBorrar] = useState(null)
  const [borrando, setBorrando] = useState(false)

  const esDueno = user?.id === negocio?.propietario_id
  const lista = useAsync((s) => resenas.listar(negocio?.id, { page, limit: LIMITE }, s), [negocio?.id, page])
  const mia = useAsync((s) => (user && !esDueno ? resenas.mia(negocio?.id, s) : Promise.resolve(null)), [negocio?.id, user?.id, esDueno])

  const refrescar = () => {
    lista.recargar()
    mia.recargar()
    onChanged?.()
  }

  async function guardar(datos) {
    if (mia.data) await resenas.editar(mia.data.id, datos)
    else await resenas.crear(negocio.id, datos)
    toast.success(mia.data ? 'Reseña actualizada' : '¡Gracias por tu reseña!')
    setEditando(false)
    setPage(1)
    refrescar()
  }

  async function borrar() {
    setBorrando(true)
    try {
      await resenas.eliminar(porBorrar.id)
      toast.success('Reseña eliminada')
      setPorBorrar(null)
      refrescar()
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setBorrando(false)
    }
  }

  // Extracción segura de elementos con respaldo a arreglo vacío
  const itemsResenas = Array.isArray(lista?.data?.items) ? lista.data.items : []

  let formulario
  if (!user) {
    formulario = <p className="aviso">¿Ya conoces este negocio? <Link to="/login" state={{ from: `/negocio/${negocio?.id}` }}>Inicia sesión</Link> para dejar tu reseña.</p>
  } else if (esDueno) {
    formulario = <p className="aviso">No puedes calificar tu propio negocio.</p>
  } else if (lista.loading && lista.data === undefined) {
    formulario = null
  } else if (!mia.data || editando) {
    formulario = <ReviewForm inicial={editando ? mia.data : null} onGuardar={guardar} onCancelar={editando ? () => setEditando(false) : null} />
  }

  return (
    <section className="seccion-interna" aria-labelledby="titulo-resenas">
      <h2 id="titulo-resenas">Reseñas <span className="texto-suave">({negocio?.total_resenas ?? 0})</span></h2>
      {formulario}

      {lista.loading && lista.data === undefined && <Spinner />}
      {lista.error && <ErrorState error={lista.error} onRetry={lista.recargar} />}
      {lista.data && itemsResenas.length === 0 && <EmptyState titulo="Aún no hay reseñas">Sé la primera persona en calificar este negocio.</EmptyState>}
      
      {itemsResenas.length > 0 && (
        <>
          <ul className="lista-resenas">
            {itemsResenas.map((r) => {
              const propia = r.user_id === user?.id
              return (
                <li key={r.id} className="resena" data-testid="resena">
                  <div className="resena-cabecera">
                    <strong>{r.autor_nombre}{propia && <em className="etiqueta-principal">Tú</em>}</strong>
                    <span className="texto-suave">{formatoFecha(r.fecha_creacion)}</span>
                  </div>
                  <Stars valor={r.estrellas} />
                  {r.comentario && <p>{r.comentario}</p>}
                  {(propia || esAdmin) && (
                    <div className="resena-acciones">
                      {propia && <Button variant="ghost" size="sm" onClick={() => setEditando(true)}><Pencil size={14} aria-hidden="true" /> Editar</Button>}
                      <Button variant="ghost" size="sm" onClick={() => setPorBorrar(r)}><Trash2 size={14} aria-hidden="true" /> {propia ? 'Eliminar' : 'Eliminar (moderación)'}</Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <Pagination page={lista?.data?.page ?? 1} pages={lista?.data?.pages ?? 1} onChange={setPage} />
        </>
      )}

      {porBorrar && (
        <ConfirmDialog titulo="Eliminar reseña" mensaje="Esta acción no se puede deshacer. El promedio del negocio se recalculará." confirmar="Eliminar" peligro cargando={borrando} onConfirm={borrar} onCancel={() => setPorBorrar(null)} />
      )}
    </section>
  )
}