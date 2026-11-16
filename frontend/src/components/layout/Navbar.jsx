import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { BarChart3, LayoutDashboard, LogOut, MapPin, Menu, ShieldCheck, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function Navbar() {
  const { user, esAdmin, esSuperAdmin, logout } = useAuth()
  const [abierto, setAbierto] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    setAbierto(false)
  }, [pathname])

  const enlace = ({ isActive }) => `nav-link ${isActive ? 'activo' : ''}`
  const enlaces = (
    <>
      <NavLink to="/" end className={enlace}>Inicio</NavLink>
      <NavLink to="/explorar" className={enlace}>Explorar</NavLink>
      <NavLink to="/categorias" className={enlace}>Categorías</NavLink>
      {user && (
        <NavLink to="/mi-negocio" className={enlace}>
          <LayoutDashboard size={16} aria-hidden="true" /> Mi negocio
        </NavLink>
      )}
      {esAdmin && (
        <NavLink to="/admin/negocios" className={enlace}>
          <ShieldCheck size={16} aria-hidden="true" /> Administración
        </NavLink>
      )}
      {esSuperAdmin && (
        <NavLink to="/admin/metricas" className={enlace}>
          <BarChart3 size={16} aria-hidden="true" /> Métricas
        </NavLink>
      )}
    </>
  )

  const acciones = user ? (
    <>
      <span className="nav-usuario" title={user.email}>{user.nombre}</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
        <LogOut size={16} aria-hidden="true" /> Salir
      </button>
    </>
  ) : (
    <>
      <Link to="/login" className="btn btn-ghost btn-sm">Ingresar</Link>
      <Link to="/registro" state={{ from: '/mi-negocio' }} className="btn btn-primary btn-sm">Publica tu negocio gratis</Link>
    </>
  )

  return (
    <header className="navbar">
      <div className="contenedor navbar-inner">
        <Link to="/" className="marca" aria-label="CanaPlace, ir al inicio">
          <span className="marca-logo"><MapPin size={20} aria-hidden="true" /></span>
          CanaPlace
        </Link>
        <nav className="nav-links" aria-label="Principal">{enlaces}</nav>
        <div className="nav-acciones">{acciones}</div>
        <button type="button" className="icon-btn nav-toggle" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} aria-controls="menu-movil" aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}>
          {abierto ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      {abierto && (
        <div id="menu-movil" className="nav-panel">
          <nav className="contenedor" aria-label="Menú móvil">{enlaces}</nav>
          <div className="contenedor nav-panel-acciones">{acciones}</div>
        </div>
      )}
    </header>
  )
}
