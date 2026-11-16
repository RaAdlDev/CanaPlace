const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

export const formatoMoneda = (n) => moneda.format(Number(n))

export const soloDigitos = (t) => (t || '').replace(/\D/g, '')

/** tel:+524331234567 */
export function enlaceTelefono(t) {
  if (!t) return null
  return `tel:${t.startsWith('+') ? '+' : ''}${soloDigitos(t)}`
}

/** https://wa.me/524331234567 (los números de 10 dígitos se asumen de México, +52). */
export function enlaceWhatsapp(t, mensaje) {
  if (!t) return null
  let digitos = soloDigitos(t)
  if (digitos.length === 10) digitos = `52${digitos}`
  return `https://wa.me/${digitos}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`
}

/** 4331234567 -> 433 123 4567 ; otros formatos se muestran tal cual. */
export function formatoTelefono(t) {
  if (!t) return ''
  const d = soloDigitos(t)
  if (!t.startsWith('+') && d.length === 10) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`
  if (t.startsWith('+52') && d.length === 12) return `+52 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`
  return t
}

export function formatoFecha(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatoFechaCorta(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })
}

export const pluralNegocios = (n) => `${n} ${n === 1 ? 'negocio' : 'negocios'}`
export const pluralResenas = (n) => `${n} ${n === 1 ? 'reseña' : 'reseñas'}`

/** Misma regla que el backend: entre 8 y 15 dígitos, con + opcional al inicio. */
export function telefonoValido(t) {
  const limpio = (t || '').trim().replace(/[\s\-().]/g, '')
  return /^\+?\d{8,15}$/.test(limpio)
}
