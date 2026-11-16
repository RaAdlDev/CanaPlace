import { Download, Printer } from 'lucide-react'
import { negocios } from '../../services/api'
import Button from '../common/Button'
import Modal from '../common/Modal'

/** Modal con el QR del negocio, optimizado para imprimir (el CSS de impresión oculta todo lo demás). */
export default function QrModal({ negocio, onClose }) {
  return (
    <Modal titulo="Código QR imprimible" onClose={onClose} className="modal-qr">
      <div className="qr-imprimible">
        <p className="qr-marca">CanaPlace</p>
        <h3>{negocio.nombre_negocio}</h3>
        <img src={negocios.qrUrl(negocio.id)} alt={`Código QR del perfil de ${negocio.nombre_negocio}`} width="280" height="280" />
        <p className="qr-leyenda">Escanea para ver nuestro perfil, fotos y precios</p>
      </div>
      <p className="texto-suave no-imprimir">Imprímelo y pégalo en tu puerta, mostrador o vehículo para que tus clientes te encuentren al instante.</p>
      <div className="acciones-modal no-imprimir">
        <a className="btn btn-secondary" href={negocios.qrUrl(negocio.id, true)} download>
          <Download size={16} aria-hidden="true" /> Descargar PNG
        </a>
        <Button onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> Imprimir
        </Button>
      </div>
    </Modal>
  )
}
