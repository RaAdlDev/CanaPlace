import Button from './Button'
import Modal from './Modal'

export default function ConfirmDialog({ titulo, mensaje, confirmar = 'Confirmar', peligro = false, cargando = false, onConfirm, onCancel }) {
  return (
    <Modal titulo={titulo} onClose={onCancel} tamano="sm">
      <p className="texto-suave">{mensaje}</p>
      <div className="acciones-modal">
        <Button variant="secondary" onClick={onCancel} data-autofocus>
          Cancelar
        </Button>
        <Button variant={peligro ? 'danger' : 'primary'} onClick={onConfirm} loading={cargando}>
          {confirmar}
        </Button>
      </div>
    </Modal>
  )
}
