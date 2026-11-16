// Traduce los errores de la API (FastAPI/Pydantic) a mensajes en español.
const PLANTILLAS = {
  missing: () => 'Este campo es obligatorio',
  string_too_short: (c) => `Debe tener al menos ${c.min_length} caracteres`,
  string_too_long: (c) => `Debe tener como máximo ${c.max_length} caracteres`,
  too_short: (c) => `Debe tener al menos ${c.min_length} elemento(s)`,
  too_long: (c) => `Puede tener como máximo ${c.max_length} elemento(s)`,
  greater_than_equal: (c) => `Debe ser mayor o igual a ${c.ge}`,
  less_than_equal: (c) => `Debe ser menor o igual a ${c.le}`,
  decimal_max_places: (c) => `Máximo ${c.decimal_places} decimales`,
  decimal_parsing: () => 'Escribe un número válido',
  int_parsing: () => 'Escribe un número entero válido',
  bool_parsing: () => 'Valor inválido',
}

function traducir(e) {
  if (e.type === 'value_error') {
    const msg = String(e.msg || '').replace(/^Value error, /, '')
    return /email/i.test(msg) ? 'Escribe un correo electrónico válido' : msg
  }
  const plantilla = PLANTILLAS[e.type]
  return plantilla ? plantilla(e.ctx || {}) : e.msg || 'Valor inválido'
}

/**
 * Normaliza cualquier error de axios a { status, message, fields }.
 *  - fields: mensajes por campo, p. ej. { "nombre_negocio": "...", "precios.0.monto": "..." }
 */
export function parseApiError(err) {
  if (!err?.response) {
    return { status: 0, message: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', fields: {} }
  }
  const { status, data } = err.response
  const detail = data?.detail

  if (status === 413) {
    return { status, message: 'Los archivos son demasiado grandes. Reduce su tamaño o sube menos imágenes a la vez.', fields: {} }
  }
  if (Array.isArray(detail)) {
    const fields = {}
    const generales = []
    for (const e of detail) {
      const ruta = (e.loc || []).filter((p) => p !== 'body' && p !== 'query' && p !== 'path')
      const msg = traducir(e)
      if (ruta.length) fields[ruta.join('.')] ??= msg
      else generales.push(msg)
    }
    const primero = generales[0] || Object.values(fields)[0] || 'Revisa los datos ingresados'
    return { status, message: primero, fields }
  }
  if (typeof detail === 'string') return { status, message: detail, fields: {} }
  if (status >= 500) return { status, message: 'Ocurrió un error inesperado en el servidor. Inténtalo más tarde.', fields: {} }
  return { status, message: 'No se pudo completar la acción', fields: {} }
}
