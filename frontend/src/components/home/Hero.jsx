import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function Hero() {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const { user } = useAuth()

  const buscar = (e) => {
    e.preventDefault()
    navigate(q.trim() ? `/explorar?q=${encodeURIComponent(q.trim())}` : '/explorar')
  }

  return (
    <section className="hero">
      <div className="contenedor hero-inner">
        <h1>El directorio digital gratuito para emprendedores. Encuentra al profesional que necesitas.</h1>
        <p className="hero-sub">Encuentra mecánicos, comida, barberías, decoradores y más, cerca de ti y sin intermediarios.</p>
        <form className="hero-buscador" onSubmit={buscar} role="search">
          <label htmlFor="hero-q" className="solo-lector">¿Qué estás buscando?</label>
          <Search size={20} aria-hidden="true" />
          <input id="hero-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca un negocio, platillo o servicio" autoComplete="off" />
          <button type="submit" className="btn btn-primary">Buscar</button>
        </form>
        <div className="hero-cta">
          <Link to={user ? '/mi-negocio' : '/registro'} state={{ from: '/mi-negocio' }} className="btn btn-accent btn-lg">
            Publica tu negocio gratis
          </Link>
          <Link to="/explorar" className="btn btn-ghost-claro btn-lg">Explorar negocios</Link>
        </div>
      </div>
    </section>
  )
}
