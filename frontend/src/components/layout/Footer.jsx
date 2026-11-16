import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="contenedor footer-inner">
        <div>
          <strong>CanaPlace</strong>
          <p className="texto-suave">El directorio digital gratuito para pequeños y medianos emprendedores de la zona. Sin intermediarios ni pagos en línea.</p>
        </div>
        <nav aria-label="Pie de página">
          <Link to="/explorar">Explorar negocios</Link>
          <Link to="/categorias">Categorías</Link>
          <Link to="/registro" state={{ from: '/mi-negocio' }}>Publica tu negocio gratis</Link>
        </nav>
      </div>
    </footer>
  )
}
