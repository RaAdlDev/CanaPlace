import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { EmptyState, Spinner } from '../common/States'
import { ShieldAlert } from 'lucide-react'

/** Exige sesión (y opcionalmente un rol: 'admin' = admin o super_admin, 'super_admin'). */
export default function ProtectedRoute({ rol, children }) {
  const { user, cargando, esAdmin, esSuperAdmin } = useAuth()
  const location = useLocation()

  if (cargando) return <div className="contenedor seccion"><Spinner /></div>
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />

  const permitido = !rol || (rol === 'admin' && esAdmin) || (rol === 'super_admin' && esSuperAdmin)
  if (!permitido) {
    return (
      <div className="contenedor seccion">
        <EmptyState titulo="No tienes permisos para ver esta sección" icono={ShieldAlert}>
          Esta área es solo para {rol === 'super_admin' ? 'el super administrador' : 'administradores'}.
        </EmptyState>
      </div>
    )
  }
  return children
}
