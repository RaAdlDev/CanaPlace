import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { MAX_PRECIOS, MAX_TAGS } from '../../utils/constants'
import { parseApiError } from '../../utils/errors'
import { telefonoValido } from '../../utils/format'
import Button from '../common/Button'
import Field from '../common/Field'
import TagChip from '../common/TagChip'

const LIMITES = { nombre_negocio: [2, 120], descripcion: [10, 2000], direccion: [3, 255], municipio: [2, 100], estado: [2, 100] }
const ETIQUETAS = { nombre_negocio: 'El nombre', descripcion: 'La descripción', direccion: 'La dirección', municipio: 'El municipio', estado: 'El estado' }

/** Valida con las mismas reglas del backend y devuelve { campo: mensaje }. */
export function validarNegocio(v) {
  const e = {}
  for (const [campo, [min, max]] of Object.entries(LIMITES)) {
    const t = (v[campo] ?? '').trim()
    if (t.length < min) e[campo] = `${ETIQUETAS[campo]} debe tener al menos ${min} caracteres`
    else if (t.length > max) e[campo] = `${ETIQUETAS[campo]} puede tener máximo ${max} caracteres`
  }
  const tel = (v.telefono ?? '').trim()
  const wa = (v.whatsapp ?? '').trim()
  if (!tel && !wa) e.contacto = 'Indica al menos un medio de contacto: teléfono o WhatsApp'
  if (tel && !telefonoValido(tel)) e.telefono = 'Teléfono inválido: usa de 8 a 15 dígitos (puede iniciar con +)'
  if (wa && !telefonoValido(wa)) e.whatsapp = 'WhatsApp inválido: usa de 8 a 15 dígitos (puede iniciar con +)'
  if ((v.tag_ids ?? []).length < 1) e.tag_ids = 'Elige al menos una categoría'
  
  const preciosSeguros = Array.isArray(v.precios) ? v.precios : []
  preciosSeguros.forEach((p, i) => {
    const vacio = !p.descripcion.trim() && p.monto === ''
    if (vacio) return
    if (!p.descripcion.trim()) e[`precios.${i}.descripcion`] = 'Describe el producto o servicio'
    const monto = Number(p.monto)
    if (p.monto === '' || Number.isNaN(monto) || monto < 0) e[`precios.${i}.monto`] = 'Escribe un monto válido'
    else if (!/^\d+(\.\d{1,2})?$/.test(String(p.monto).trim())) e[`precios.${i}.monto`] = 'Máximo 2 decimales'
    else if (monto > 99999999.99) e[`precios.${i}.monto`] = 'El monto es demasiado grande'
  })
  return e
}

function valoresIniciales(n, siguienteClave) {
  const tagsIniciales = Array.isArray(n?.tags) ? n.tags.map((t) => t.id) : (Array.isArray(n?.tag_ids) ? n.tag_ids : [])
  const preciosIniciales = Array.isArray(n?.precios) ? n.precios : []

  return {
    nombre_negocio: n?.nombre_negocio ?? '',
    descripcion: n?.descripcion ?? '',
    direccion: n?.direccion ?? '',
    municipio: n?.municipio ?? '',
    estado: n?.estado ?? '',
    telefono: n?.telefono ?? '',
    whatsapp: n?.whatsapp ?? '',
    tag_ids: tagsIniciales,
    precios: preciosIniciales.map((p) => ({ 
      clave: siguienteClave(), 
      descripcion: p.descripcion ?? '', 
      monto: p.monto !== undefined && p.monto !== null ? String(p.monto) : '', 
      es_principal: Boolean(p.es_principal) 
    })),
  }
}

/**
 * Formulario de negocio (crear / editar). `onSubmit(payload)` debe devolver una promesa;
 * si el servidor rechaza datos, sus errores se muestran en el campo correspondiente.
 */
export default function BusinessForm({ negocio = null, tags = [], onSubmit, textoEnviar = 'Guardar', onCancelar }) {
  const contador = useRef(0)
  const siguienteClave = () => ++contador.current
  const [v, setV] = useState(() => valoresIniciales(negocio, siguienteClave))
  const [errores, setErrores] = useState({})
  const [banner, setBanner] = useState('')
  const [enviando, setEnviando] = useState(false)
  const formulario = useRef(null)

  // Listas seguras
  const tagsSeguros = Array.isArray(tags) ? tags : []
  const preciosSeguros = Array.isArray(v.precios) ? v.precios : []
  const tagIdsSeguros = Array.isArray(v.tag_ids) ? v.tag_ids : []

  const cambiar = (campo) => (e) => {
    const valor = e.target.value
    setV((s) => ({ ...s, [campo]: valor }))
    setErrores((x) => ({ ...x, [campo]: undefined, ...(campo === 'telefono' || campo === 'whatsapp' ? { contacto: undefined } : {}) }))
  }

  const alternarTag = (id) => {
    setV((s) => {
      const currentTagIds = Array.isArray(s.tag_ids) ? s.tag_ids : []
      const activo = currentTagIds.includes(id)
      if (!activo && currentTagIds.length >= MAX_TAGS) return s
      return { ...s, tag_ids: activo ? currentTagIds.filter((t) => t !== id) : [...currentTagIds, id] }
    })
    setErrores((x) => ({ ...x, tag_ids: undefined }))
  }

  const cambiarPrecio = (i, campo, valor) => {
    setV((s) => ({
      ...s,
      precios: preciosSeguros.map((p, n) => {
        if (campo === 'es_principal') return { ...p, es_principal: n === i ? valor : false }
        return n === i ? { ...p, [campo]: valor } : p
      }),
    }))
    setErrores((x) => ({ ...x, [`precios.${i}.${campo}`]: undefined }))
  }

  const agregarPrecio = () => setV((s) => (preciosSeguros.length >= MAX_PRECIOS ? s : { ...s, precios: [...preciosSeguros, { clave: siguienteClave(), descripcion: '', monto: '', es_principal: false }] }))
  const quitarPrecio = (i) => setV((s) => ({ ...s, precios: preciosSeguros.filter((_, n) => n !== i) }))

  const enfocarPrimerError = () => requestAnimationFrame(() => formulario.current?.querySelector('[aria-invalid="true"], .con-error input, .con-error button')?.focus())

  async function enviar(e) {
    e.preventDefault()
    setBanner('')
    const locales = validarNegocio(v)
    if (Object.keys(locales).length) {
      setErrores(locales)
      setBanner('Revisa los campos marcados en rojo.')
      return enfocarPrimerError()
    }
    const payload = {
      nombre_negocio: v.nombre_negocio.trim(),
      descripcion: v.descripcion.trim(),
      direccion: v.direccion.trim(),
      municipio: v.municipio.trim(),
      estado: v.estado.trim(),
      telefono: v.telefono.trim() || null,
      whatsapp: v.whatsapp.trim() || null,
      tag_ids: tagIdsSeguros,
      precios: preciosSeguros
        .filter((p) => p.descripcion.trim() || p.monto !== '')
        .map((p) => ({ descripcion: p.descripcion.trim(), monto: Number(p.monto).toFixed(2), es_principal: p.es_principal })),
    }
    setEnviando(true)
    try {
      await onSubmit(payload)
    } catch (err) {
      const parsed = parseApiError(err)
      const fields = parsed?.fields || {}
      setErrores(fields)
      setBanner(Object.keys(fields).length ? 'Revisa los campos marcados en rojo.' : parsed.message)
      enfocarPrimerError()
    } finally {
      setEnviando(false)
    }
  }

  const texto = (campo, label, extra = {}) => (
    <Field label={label} error={errores[campo]} hint={extra.hint}>
      {(p) => <input {...p} type={extra.type || 'text'} value={v[campo] ?? ''} onChange={cambiar(campo)} maxLength={LIMITES[campo]?.[1] ?? 20} autoComplete={extra.autoComplete || 'off'} inputMode={extra.inputMode} placeholder={extra.placeholder} />}
    </Field>
  )

  return (
    <form ref={formulario} className="formulario" onSubmit={enviar} noValidate>
      {banner && <div className="banner-error" role="alert">{banner}</div>}

      <fieldset>
        <legend>Datos del negocio</legend>
        {texto('nombre_negocio', 'Nombre del negocio *', { placeholder: 'Ej. Decoradora Atelier' })}
        <Field label="Descripción *" error={errores.descripcion} hint={`${(v.descripcion ?? '').length}/2000 · Cuenta qué ofreces y qué te hace especial`}>
          {(p) => <textarea {...p} rows={4} maxLength={2000} value={v.descripcion ?? ''} onChange={cambiar('descripcion')} />}
        </Field>
      </fieldset>

      <fieldset>
        <legend>Ubicación</legend>
        {texto('direccion', 'Dirección *', { placeholder: 'Calle, número y colonia', autoComplete: 'street-address' })}
        <div className="fila-2">
          {texto('municipio', 'Municipio *', { placeholder: 'Ej. Canatlan' })}
          {texto('estado', 'Estado *', { placeholder: 'Ej. Durango' })}
        </div>
        <small className="texto-suave">Los clientes te encuentran por municipio y estado: escríbelos igual que ellos los buscarían.</small>
      </fieldset>

      <fieldset className={errores.contacto ? 'con-error' : ''}>
        <legend>Contacto</legend>
        <div className="fila-2">
          {texto('telefono', 'Teléfono', { type: 'tel', inputMode: 'tel', placeholder: '433 123 4567', autoComplete: 'tel' })}
          {texto('whatsapp', 'WhatsApp', { type: 'tel', inputMode: 'tel', placeholder: '433 123 4567' })}
        </div>
        {errores.contacto ? <small className="error-campo" role="alert">{errores.contacto}</small> : <small className="texto-suave">Indica al menos uno. Los números de 10 dígitos se toman como de México (+52).</small>}
      </fieldset>

      <fieldset className={errores.tag_ids ? 'con-error' : ''}>
        <legend>Categorías * <span className="texto-suave">({tagIdsSeguros.length}/{MAX_TAGS})</span></legend>
        {tagsSeguros.length === 0 && <p className="texto-suave">Aún no hay categorías disponibles. Pide a un administrador que las cree.</p>}
        <div className="chips">
          {tagsSeguros.map((t) => {
            const activo = tagIdsSeguros.includes(t.id)
            return <TagChip key={t.id} tag={t} seleccionada={activo} deshabilitada={!activo && tagIdsSeguros.length >= MAX_TAGS} onClick={() => alternarTag(t.id)} />
          })}
        </div>
        {errores.tag_ids ? <small className="error-campo" role="alert">{errores.tag_ids}</small> : <small className="texto-suave">Elige hasta {MAX_TAGS}.</small>}
      </fieldset>

      <fieldset>
        <legend>Precios <span className="texto-suave">(opcional)</span></legend>
        <p className="texto-suave">Marca como principal el precio que verán primero en las tarjetas. Si no marcas ninguno, se muestra el más bajo.</p>
        {preciosSeguros.map((p, i) => (
          <div className="fila-precio" key={p.clave}>
            <Field label="Producto o servicio" error={errores[`precios.${i}.descripcion`]}>
              {(props) => <input {...props} value={p.descripcion ?? ''} maxLength={120} onChange={(e) => cambiarPrecio(i, 'descripcion', e.target.value)} placeholder="Ej. Afinación mayor" />}
            </Field>
            <Field label="Precio (MXN)" error={errores[`precios.${i}.monto`]}>
              {(props) => <input {...props} value={p.monto ?? ''} inputMode="decimal" onChange={(e) => cambiarPrecio(i, 'monto', e.target.value)} placeholder="850.00" />}
            </Field>
            <label className="check">
              <input type="checkbox" checked={Boolean(p.es_principal)} onChange={(e) => cambiarPrecio(i, 'es_principal', e.target.checked)} /> Principal
            </label>
            <button type="button" className="icon-btn peligro" onClick={() => quitarPrecio(i)} aria-label={`Quitar precio ${i + 1}`}><Trash2 size={18} /></button>
          </div>
        ))}
        <Button variant="secondary" size="sm" onClick={agregarPrecio} disabled={preciosSeguros.length >= MAX_PRECIOS}>
          <Plus size={16} aria-hidden="true" /> Agregar precio
        </Button>
      </fieldset>

      <div className="acciones-form">
        <Button type="submit" loading={enviando}>{textoEnviar}</Button>
        {onCancelar && <Button variant="ghost" onClick={onCancelar}>Cancelar</Button>}
      </div>
    </form>
  )
}