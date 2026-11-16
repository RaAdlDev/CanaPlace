import { useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { negocios, urlMedia } from '../../services/api' // <-- Importamos urlMedia desde los servicios de la API
import { MAX_IMAGEN_MB, MAX_IMAGENES, TIPOS_IMAGEN } from '../../utils/constants'
import { parseApiError } from '../../utils/errors'
import ConfirmDialog from '../common/ConfirmDialog'

/** Sube y elimina las fotos del negocio. El servidor las redimensiona (máx. 1200 px) y comprime a WebP. */
export default function ImageManager({ negocioId, imagenes = [], onChanged }) {
  const toast = useToast()
  const entrada = useRef(null)
  const [progreso, setProgreso] = useState(null)
  const [error, setError] = useState('')
  const [porBorrar, setPorBorrar] = useState(null)
  const [borrando, setBorrando] = useState(false)

  // Aseguramos que imagenes siempre sea un arreglo seguro
  const imagenesSeguras = Array.isArray(imagenes) ? imagenes : []
  const libres = MAX_IMAGENES - imagenesSeguras.length

  async function alElegir(e) {
    const archivos = Array.from(e.target.files || [])
    e.target.value = ''
    if (!archivos.length) return
    setError('')
    if (archivos.length > libres) return setError(`Solo puedes agregar ${libres} foto(s) más (máximo ${MAX_IMAGENES}).`)
    const malo = archivos.find((a) => !TIPOS_IMAGEN.includes(a.type))
    if (malo) return setError(`"${malo.name}" no es JPEG, PNG ni WebP.`)
    const grande = archivos.find((a) => a.size > MAX_IMAGEN_MB * 1024 * 1024)
    if (grande) return setError(`"${grande.name}" pesa más de ${MAX_IMAGEN_MB} MB.`)

    setProgreso(0)
    try {
      await negocios.subirImagenes(negocioId, archivos, setProgreso)
      toast.success(archivos.length === 1 ? 'Foto agregada' : `${archivos.length} fotos agregadas`)
      onChanged?.()
    } catch (err) {
      setError(parseApiError(err).message)
    } finally {
      setProgreso(null)
    }
  }

  async function borrar() {
    setBorrando(true)
    try {
      await negocios.eliminarImagen(negocioId, porBorrar.id)
      toast.success('Foto eliminada')
      setPorBorrar(null)
      onChanged?.()
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setBorrando(false)
    }
  }

  return (
    <div className="gestor-imagenes">
      <p className="texto-suave">{imagenesSeguras.length} de {MAX_IMAGENES} fotos · JPEG, PNG o WebP de hasta {MAX_IMAGEN_MB} MB. Se optimizan automáticamente.</p>
      <ul className="imagenes-lista">
        {imagenesSeguras.map((im, i) => (
          <li key={im.id}>
            {/* Aplicamos urlMedia para que apunte correctamente al backend */}
            <img src={urlMedia(im.miniatura_url)} alt={`Foto ${i + 1} de tu negocio`} />
            <button type="button" className="icon-btn peligro" onClick={() => setPorBorrar(im)} aria-label={`Eliminar foto ${i + 1}`}><Trash2 size={16} /></button>
          </li>
        ))}
        {libres > 0 && (
          <li>
            <button type="button" className="imagen-agregar" onClick={() => entrada.current?.click()} disabled={progreso !== null}>
              <ImagePlus size={26} aria-hidden="true" />
              <span>{progreso !== null ? `Subiendo… ${progreso}%` : 'Agregar fotos'}</span>
            </button>
          </li>
        )}
      </ul>
      <input ref={entrada} type="file" accept={TIPOS_IMAGEN.join(',')} multiple hidden onChange={alElegir} data-testid="entrada-fotos" aria-label="Seleccionar fotos" />
      {progreso !== null && <progress value={progreso} max="100" aria-label="Progreso de subida" />}
      {error && <p className="error-campo" role="alert">{error}</p>}
      {porBorrar && <ConfirmDialog titulo="Eliminar foto" mensaje="La foto se eliminará de tu negocio de forma permanente." confirmar="Eliminar" peligro cargando={borrando} onConfirm={borrar} onCancel={() => setPorBorrar(null)} />}
    </div>
  )
}