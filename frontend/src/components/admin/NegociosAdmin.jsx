import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Eye, Pencil, ShieldOff, Trash2 } from 'lucide-react'
import BusinessForm from '../business/BusinessForm'
import Button from '../common/Button'
import ConfirmDialog from '../common/ConfirmDialog'
import Modal from '../common/Modal'
import Pagination from '../common/Pagination'
import { Calificacion } from '../common/Stars'
import { EmptyState, ErrorState, Spinner } from '../common/States'
import VerifiedBadge from '../common/VerifiedBadge'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { useDebounce } from '../../hooks/useDebounce'
import { admin, categorias, negocios } from '../../services/api'
import { parseApiError } from '../../utils/errors'
import DataTable from './DataTable'

/** Moderación de negocios: buscar, editar, eliminar y otorgar/quitar la insignia verificada. */
export default function NegociosAdmin() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [verificado, setVerificado] = useState('')
  const [page, setPage] = useState(1)
  const [edicion, setEdicion] = useState(null) // detalle del negocio que se edita
  const [porBorrar, setPorBorrar] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const qRetrasado = useDebounce(q.trim(), 350)

  const lista = useAsync((s) => admin.negocios({ q: qRetrasado, verificado, page, limit: 10 }, s), [qRetrasado, verificado, page])
  const tags = useAsync((s) => categorias({}, s), [])

  // Listas seguras con respaldo a arreglo vacío
  const itemsNegocios = Array.isArray(lista?.data?.items) ? lista.data.items : []
  const tagsSeguros = Array.isArray(tags?.data) ? tags.data : []

  async function ejecutar(accion, mensaje) {
    setTrabajando(true)
    try {
      await accion()
      toast.success(mensaje)
      lista.recargar()
      return true
    } catch (err) {
      toast.error(parseApiError(err).message)
      return false
    } finally {
      setTrabajando(false)
    }
  }

  async function abrirEdicion(fila) {
    try {
      setEdicion(await negocios.detalle(fila.id))
    } catch (err) {
      toast.error(parseApiError(err).message)
    }
  }

  const columnas = [
    {
      titulo: 'Negocio',
      render: (n) => (
        <div>
          <Link to={`/negocio/${n.id}`} className="enlace"><strong>{n.nombre_negocio}</strong></Link>
          <div className="texto-suave celda-secundaria">{n.propietario_nombre} · {n.propietario_email}</div>
        </div>
      ),
    },
    { titulo: 'Zona', render: (n) => n.zona },
    { titulo: 'Calificación', render: (n) => <Calificacion promedio={n.promedio_estrellas} total={n.total_resenas} /> },
    { titulo: 'Insignia', render: (n) => (n.verificado ? <VerifiedBadge /> : <span className="texto-suave">Sin verificar</span>) },
    {
      titulo: 'Acciones',
      className: 'celda-acciones',
      render: (n) => (
        <div className="acciones-fila">
          <Link to={`/negocio/${n.id}`} className="btn btn-ghost btn-sm" aria-label={`Ver ${n.nombre_negocio}`}><Eye size={16} aria-hidden="true" /> Ver</Link>
          <Button variant="ghost" size="sm" onClick={() => abrirEdicion(n)} aria-label={`Editar ${n.nombre_negocio}`}><Pencil size={16} aria-hidden="true" /> Editar</Button>
          <Button
            variant={n.verificado ? 'secondary' : 'primary'}
            size="sm"
            disabled={trabajando}
            onClick={() => ejecutar(() => admin.verificar(n.id, !n.verificado), n.verificado ? 'Insignia retirada' : 'Insignia otorgada')}
            aria-label={`${n.verificado ? 'Quitar' : 'Otorgar'} insignia a ${n.nombre_negocio}`}
          >
            {n.verificado ? <ShieldOff size={16} aria-hidden="true" /> : <BadgeCheck size={16} aria-hidden="true" />}
            {n.verificado ? 'Quitar insignia' : 'Otorgar insignia'}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setPorBorrar(n)} aria-label={`Eliminar ${n.nombre_negocio}`}><Trash2 size={16} aria-hidden="true" /> Eliminar</Button>
        </div>
      ),
    },
  ]

  return (
    <section aria-labelledby="titulo-negocios-admin">
      <h2 id="titulo-negocios-admin">Negocios publicados</h2>
      <div className="barra-herramientas">
        <div className="campo">
          <label htmlFor="admin-q">Buscar</label>
          <input id="admin-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Nombre, servicio, zona…" />
        </div>
        <div className="campo">
          <label htmlFor="admin-verif">Insignia</label>
          <select id="admin-verif" value={verificado} onChange={(e) => { setVerificado(e.target.value); setPage(1) }}>
            <option value="">Todos</option>
            <option value="true">Verificados</option>
            <option value="false">Sin verificar</option>
          </select>
        </div>
      </div>

      {lista.loading && !lista.data && <Spinner />}
      {lista.error && <ErrorState error={lista.error} onRetry={lista.recargar} />}
      {lista.data && itemsNegocios.length === 0 && <EmptyState titulo="No hay negocios con esos filtros" />}
      {lista.data && itemsNegocios.length > 0 && (
        <>
          <p className="texto-suave" data-testid="total-negocios-admin">{lista.data.total ?? itemsNegocios.length} {(lista.data.total ?? itemsNegocios.length) === 1 ? 'negocio' : 'negocios'}</p>
          <DataTable columnas={columnas} filas={itemsNegocios} etiqueta="Negocios" />
          <Pagination page={lista?.data?.page ?? 1} pages={lista?.data?.pages ?? 1} onChange={setPage} />
        </>
      )}

      {edicion && (
        <Modal titulo={`Editar: ${edicion.nombre_negocio}`} onClose={() => setEdicion(null)} tamano="lg">
          <BusinessForm
            negocio={edicion}
            tags={tagsSeguros}
            textoEnviar="Guardar cambios"
            onCancelar={() => setEdicion(null)}
            onSubmit={async (payload) => {
              await admin.editarNegocio(edicion.id, payload)
              toast.success('Negocio actualizado')
              setEdicion(null)
              lista.recargar()
            }}
          />
        </Modal>
      )}
      {porBorrar && (
        <ConfirmDialog
          titulo="Eliminar negocio"
          mensaje={`Se eliminará "${porBorrar.nombre_negocio}" con sus fotos y reseñas. Su dueño podrá publicar otro negocio.`}
          confirmar="Eliminar"
          peligro
          cargando={trabajando}
          onCancel={() => setPorBorrar(null)}
          onConfirm={async () => {
            if (await ejecutar(() => admin.eliminarNegocio(porBorrar.id), 'Negocio eliminado')) setPorBorrar(null)
          }}
        />
      )}
    </section>
  )
}