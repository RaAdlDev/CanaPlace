import { NavLink, Navigate, Outlet } from 'react-router-dom'
import { BarChart3, Store, Tags, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTitle } from '../hooks/useTitle'

/** Panel de administración con barra lateral (en móvil se convierte en pestañas horizontales). */
export default function AdminView() {
  useTitle('Administración')
  const { esSuperAdmin } = useAuth()
  const enlace = ({ isActive }) => `lateral-enlace ${isActive ? 'activo' : ''}`
  return (
    <div className="contenedor seccion">
      <h1 className="titulo-pagina">Panel de administración</h1>
      <div className="admin-layout">
        <nav className="admin-lateral" aria-label="Secciones de administración">
          <NavLink to="/admin/negocios" className={enlace}><Store size={18} aria-hidden="true" /> Negocios</NavLink>
          <NavLink to="/admin/usuarios" className={enlace}><Users size={18} aria-hidden="true" /> Usuarios</NavLink>
          <NavLink to="/admin/etiquetas" className={enlace}><Tags size={18} aria-hidden="true" /> Categorías</NavLink>
          {esSuperAdmin && <NavLink to="/admin/metricas" className={enlace}><BarChart3 size={18} aria-hidden="true" /> Métricas</NavLink>}
        </nav>
        <div className="admin-contenido"><Outlet /></div>
      </div>
    </div>
  )
}

export const AdminIndex = () => <Navigate to="/admin/negocios" replace />
