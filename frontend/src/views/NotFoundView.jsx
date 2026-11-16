import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/common/States'
import { useTitle } from '../hooks/useTitle'

export default function NotFoundView() {
  useTitle('Página no encontrada')
  return (
    <div className="contenedor seccion">
      <EmptyState titulo="Esta página no existe" icono={Compass}>
        Revisa la dirección o <Link to="/">vuelve al inicio</Link>.
      </EmptyState>
    </div>
  )
}
