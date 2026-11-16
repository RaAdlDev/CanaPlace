import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import Button from '../common/Button'
import ConfirmDialog from '../common/ConfirmDialog'
import Pagination from '../common/Pagination'
import { EmptyState, ErrorState, Spinner } from '../common/States'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { useDebounce } from '../../hooks/useDebounce'
import { admin, superAdmin } from '../../services/api'
import { parseApiError } from '../../utils/errors'
import { formatoFecha } from '../../utils/format'
import DataTable from './DataTable'

const ROLES = { usuario: 'Usuario', admin: 'Administrador', super_admin: 'Super admin' }

/** Mismas reglas que el backend: nadie borra al super admin ni a sí mismo; solo el super admin borra admins. */
export function puedeEliminar(actor, objetivo) {
  if (!actor || !objetivo) return false
  if (objetivo.id === actor.id || objetivo.rol === 'super_admin') return false
  if (objetivo.rol === 'admin') return actor.rol === 'super_admin'
  return true
}

export default function UsuariosAdmin() {
  const { user: yo, esSuperAdmin } = useAuth()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [rol, setRol] = useState('')
  const [page, setPage] = useState(1)
  const [porBorrar, setPorBorrar] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const qRetrasado = useDebounce(q.trim(), 350)

  const lista = useAsync((s) => admin.usuarios({ q: qRetrasado, rol, page, limit: 10 }, s), [qRetrasado, rol, page])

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

  // Lista segura de usuarios
  const itemsUsuarios = Array.isArray(lista?.data?.items) ? lista.data.items : []

  const columnas = [
    {
      titulo: 'Usuario',
      render: (u) => (
        <div>
          <strong>{u.nombre}</strong>{u.id === yo?.id && <em className="etiqueta-principal">Tú</em>}
          <div className="texto-suave celda-secundaria">{u.email}</div>
        </div>
      ),
    },
    {
      titulo: 'Rol',
      render: (u) =>
        esSuperAdmin && u.rol !== 'super_admin' ? (
          <select
            aria-label={`Rol de ${u.nombre}`}
            value={u.rol}
            disabled={trabajando}
            onChange={(e) => ejecutar(() => superAdmin.cambiarRol(u.id, e.target.value), `${u.nombre} ahora es ${ROLES[e.target.value].toLowerCase()}`)}
          >
            <option value="usuario">Usuario</option>
            <option value="admin">Administrador</option>
          </select>
        ) : (
          <span className={`rol rol-${u.rol}`}>{ROLES[u.rol] ?? u.rol}</span>
        ),
    },
    { titulo: 'Negocio', render: (u) => (u.negocio_id ? <Link className="enlace" to={`/negocio/${u.negocio_id}`}>Ver negocio</Link> : <span className="texto-suave">—</span>) },
    { titulo: 'Última actividad', render: (u) => (u.ultima_actividad ? formatoFecha(`${u.ultima_actividad}T00:00:00`) : '—') },
    {
      titulo: 'Acciones',
      className: 'celda-acciones',
      render: (u) =>
        puedeEliminar(yo, u) ? (
          <Button variant="danger" size="sm" onClick={() => setPorBorrar(u)} aria-label={`Eliminar a ${u.nombre}`}><Trash2 size={16} aria-hidden="true" /> Eliminar</Button>
        ) : (
          <span className="texto-suave">—</span>
        ),
    },
  ]

  return (
    <section aria-labelledby="titulo-usuarios-admin">
      <h2 id="titulo-usuarios-admin">Usuarios registrados</h2>
      <div className="barra-herramientas">
        <div className="campo">
          <label htmlFor="usr-q">Buscar</label>
          <input id="usr-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Nombre o correo" />
        </div>
        <div className="campo">
          <label htmlFor="usr-rol">Rol</label>
          <select id="usr-rol" value={rol} onChange={(e) => { setRol(e.target.value); setPage(1) }}>
            <option value="">Todos</option>
            <option value="usuario">Usuarios</option>
            <option value="admin">Administradores</option>
            <option value="super_admin">Super admin</option>
          </select>
        </div>
      </div>

      {lista.loading && !lista.data && <Spinner />}
      {lista.error && <ErrorState error={lista.error} onRetry={lista.recargar} />}
      {lista.data && itemsUsuarios.length === 0 && <EmptyState titulo="No hay usuarios con esos filtros" />}
      {lista.data && itemsUsuarios.length > 0 && (
        <>
          <p className="texto-suave" data-testid="total-usuarios-admin">{lista.data.total ?? itemsUsuarios.length} {(lista.data.total ?? itemsUsuarios.length) === 1 ? 'usuario' : 'usuarios'}</p>
          <DataTable columnas={columnas} filas={itemsUsuarios} etiqueta="Usuarios" />
          <Pagination page={lista?.data?.page ?? 1} pages={lista?.data?.pages ?? 1} onChange={setPage} />
        </>
      )}

      {porBorrar && (
        <ConfirmDialog
          titulo="Eliminar usuario"
          mensaje={`Se eliminará la cuenta de ${porBorrar.nombre}${porBorrar.negocio_id ? ', su negocio' : ''} y sus reseñas. Esta acción no se puede deshacer.`}
          confirmar="Eliminar"
          peligro
          cargando={trabajando}
          onCancel={() => setPorBorrar(null)}
          onConfirm={async () => {
            if (await ejecutar(() => admin.eliminarUsuario(porBorrar.id), 'Usuario eliminado')) setPorBorrar(null)
          }}
        />
      )}
    </section>
  )
}