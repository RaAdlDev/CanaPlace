import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import Button from '../common/Button'
import ConfirmDialog from '../common/ConfirmDialog'
import Field from '../common/Field'
import { ErrorState, Spinner } from '../common/States'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { admin, categorias } from '../../services/api'
import { parseApiError } from '../../utils/errors'

/** Las etiquetas (categorías del mercado) las crean y administran solo los admins. */
export default function TagsAdmin() {
  const toast = useToast()
  const lista = useAsync((s) => categorias({}, s), [])
  const [nuevo, setNuevo] = useState({ nombre: '', icono: '' })
  const [errorNuevo, setErrorNuevo] = useState('')
  const [creando, setCreando] = useState(false)
  const [edicion, setEdicion] = useState(null) // { id, nombre, icono }
  const [errorEdicion, setErrorEdicion] = useState('')
  const [porBorrar, setPorBorrar] = useState(null)
  const [trabajando, setTrabajando] = useState(false)

  // Extracción segura asegurando que siempre sea un arreglo
  const categoriasSeguras = Array.isArray(lista?.data) ? lista.data : []

  async function crear(e) {
    e.preventDefault()
    if (nuevo.nombre.trim().length < 2) return setErrorNuevo('El nombre debe tener al menos 2 caracteres')
    setCreando(true)
    setErrorNuevo('')
    try {
      await admin.crearTag({ nombre: nuevo.nombre.trim(), icono: nuevo.icono.trim() || null })
      toast.success('Categoría creada')
      setNuevo({ nombre: '', icono: '' })
      lista.recargar()
    } catch (err) {
      setErrorNuevo(parseApiError(err).message)
    } finally {
      setCreando(false)
    }
  }

  async function guardar() {
    if (edicion.nombre.trim().length < 2) return setErrorEdicion('El nombre debe tener al menos 2 caracteres')
    setTrabajando(true)
    setErrorEdicion('')
    try {
      await admin.actualizarTag(edicion.id, { nombre: edicion.nombre.trim(), icono: edicion.icono.trim() || null })
      toast.success('Categoría actualizada')
      setEdicion(null)
      lista.recargar()
    } catch (err) {
      setErrorEdicion(parseApiError(err).message)
    } finally {
      setTrabajando(false)
    }
  }

  async function borrar() {
    setTrabajando(true)
    try {
      await admin.eliminarTag(porBorrar.id)
      toast.success('Categoría eliminada')
      setPorBorrar(null)
      lista.recargar()
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <section aria-labelledby="titulo-tags-admin">
      <h2 id="titulo-tags-admin">Categorías (etiquetas)</h2>
      <form className="form-tag" onSubmit={crear} noValidate>
        <Field label="Nombre de la categoría" error={errorNuevo}>
          {(p) => <input {...p} value={nuevo.nombre} maxLength={40} onChange={(e) => { setNuevo((s) => ({ ...s, nombre: e.target.value })); setErrorNuevo('') }} placeholder="Ej. Barbería" />}
        </Field>
        <Field label="Icono (emoji)">
          {(p) => <input {...p} value={nuevo.icono} maxLength={8} onChange={(e) => setNuevo((s) => ({ ...s, icono: e.target.value }))} placeholder="💈" />}
        </Field>
        <Button type="submit" loading={creando}><Plus size={16} aria-hidden="true" /> Crear categoría</Button>
      </form>

      {lista.loading && !lista.data && <Spinner />}
      {lista.error && <ErrorState error={lista.error} onRetry={lista.recargar} />}
      {lista.data && (
        <ul className="lista-tags" aria-label="Categorías existentes">
          {categoriasSeguras.map((t) => (
            <li key={t.id} data-testid="tag-admin">
              {edicion?.id === t.id ? (
                <div className="tag-edicion">
                  <input aria-label="Nombre" value={edicion.nombre} maxLength={40} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} />
                  <input aria-label="Icono" className="entrada-icono" value={edicion.icono} maxLength={8} onChange={(e) => setEdicion({ ...edicion, icono: e.target.value })} />
                  <Button size="sm" onClick={guardar} loading={trabajando} aria-label="Guardar categoría"><Check size={16} aria-hidden="true" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => { setEdicion(null); setErrorEdicion('') }} aria-label="Cancelar edición"><X size={16} aria-hidden="true" /></Button>
                  {errorEdicion && <small className="error-campo" role="alert">{errorEdicion}</small>}
                </div>
              ) : (
                <>
                  <span className="tag-nombre"><span aria-hidden="true">{t.icono || '🏷️'}</span> {t.nombre}</span>
                  <span className="texto-suave">{t.total_negocios} {t.total_negocios === 1 ? 'negocio' : 'negocios'}</span>
                  <span className="acciones-fila">
                    <Button size="sm" variant="ghost" onClick={() => setEdicion({ id: t.id, nombre: t.nombre, icono: t.icono || '' })} aria-label={`Editar ${t.nombre}`}><Pencil size={16} aria-hidden="true" /></Button>
                    <Button size="sm" variant="ghost" className="texto-peligro" onClick={() => setPorBorrar(t)} aria-label={`Eliminar ${t.nombre}`}><Trash2 size={16} aria-hidden="true" /></Button>
                  </span>
                </>
              )}
            </li>
          ))}
          {categoriasSeguras.length === 0 && <li className="texto-suave">Aún no hay categorías. Crea la primera arriba.</li>}
        </ul>
      )}

      {porBorrar && (
        <ConfirmDialog
          titulo="Eliminar categoría"
          mensaje={`"${porBorrar.nombre}" se quitará de ${porBorrar.total_negocios} ${porBorrar.total_negocios === 1 ? 'negocio' : 'negocios'}. Los negocios no se eliminan.`}
          confirmar="Eliminar"
          peligro
          cargando={trabajando}
          onConfirm={borrar}
          onCancel={() => setPorBorrar(null)}
        />
      )}
    </section>
  )
}